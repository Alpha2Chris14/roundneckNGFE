import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIconUrl from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import type { MapAddress } from '@/lib/types';

interface NominatimResult {
  lat: string;
  lon: string;
  display_name?: string;
  address?: Record<string, string>;
}

const defaultCenter: L.LatLngExpression = [6.5244, 3.3792];
const markerIcon = L.icon({
  iconUrl: markerIconUrl,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

let lookupQueue = Promise.resolve();
let lastLookupAt = 0;

function requestNominatim(url: string, signal: AbortSignal): Promise<unknown> {
  const request = lookupQueue.then(async () => {
    const delay = Math.max(0, 1000 - (Date.now() - lastLookupAt));
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    if (signal.aborted) {
      throw new DOMException('Lookup cancelled.', 'AbortError');
    }

    lastLookupAt = Date.now();
    const response = await fetch(url, { signal, headers: { 'Accept-Language': 'en' } });
    if (!response.ok) {
      throw new Error('OpenStreetMap could not find that location. Try another search or choose a point on the map.');
    }

    return response.json() as Promise<unknown>;
  });
  lookupQueue = request.then(() => undefined, () => undefined);

  return request;
}

function coordinate(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function nominatimResult(value: unknown): NominatimResult | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const result = value as Record<string, unknown>;
  const latitude = coordinate(result.lat);
  const longitude = coordinate(result.lon);
  if (latitude === null || latitude < -90 || latitude > 90 || longitude === null || longitude < -180 || longitude > 180) {
    return null;
  }

  const address = result.address && typeof result.address === 'object' && !Array.isArray(result.address)
    ? Object.fromEntries(Object.entries(result.address).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : undefined;

  return {
    lat: String(latitude),
    lon: String(longitude),
    display_name: typeof result.display_name === 'string' ? result.display_name : undefined,
    address,
  };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeResult(result: NominatimResult, current: MapAddress): MapAddress {
  const address = result.address ?? {};
  const road = address.road ?? address.pedestrian ?? address.residential ?? address.footway ?? '';
  const line1 = [address.house_number, road].filter(Boolean).join(' ');
  const fallbackLine = text(result.display_name).split(',').slice(0, 2).join(',').trim();

  return {
    line1: line1 || fallbackLine || current.line1 || '',
    city: address.city ?? address.town ?? address.village ?? address.municipality ?? address.county ?? current.city ?? '',
    region: address.state ?? address.state_district ?? address.region ?? current.region ?? '',
    postal_code: address.postcode ?? current.postal_code ?? '',
    country: address.country_code?.toUpperCase() ?? current.country ?? '',
    latitude: coordinate(result.lat),
    longitude: coordinate(result.lon),
  };
}

function mapAddressFrom(value: unknown): MapAddress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const address = value as Record<string, unknown>;
  const latitude = coordinate(address.latitude);
  const longitude = coordinate(address.longitude);

  return {
    line1: text(address.line1),
    city: text(address.city),
    region: text(address.region),
    postal_code: text(address.postal_code),
    country: text(address.country),
    latitude: latitude !== null && latitude >= -90 && latitude <= 90 ? latitude : null,
    longitude: longitude !== null && longitude >= -180 && longitude <= 180 ? longitude : null,
  };
}

export function MapAddressPicker({ value, onChange }: { value: MapAddress; onChange: (value: MapAddress) => void }) {
  const mapElement = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const requestRef = useRef<AbortController | null>(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  valueRef.current = value;
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!mapElement.current) {
      return;
    }

    const existing = mapAddressFrom(valueRef.current);
    const existingLatitude = coordinate(existing.latitude);
    const existingLongitude = coordinate(existing.longitude);
    const center = existingLatitude !== null && existingLongitude !== null
      ? [existingLatitude, existingLongitude] as L.LatLngExpression
      : defaultCenter;
    const instance = L.map(mapElement.current).setView(center, existingLatitude !== null ? 14 : 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(instance);
    map.current = instance;

    if (existingLatitude !== null && existingLongitude !== null) {
      marker.current = L.marker([existingLatitude, existingLongitude], { icon: markerIcon }).addTo(instance);
    }

    const handleClick = (event: L.LeafletMouseEvent) => {
      const latitude = coordinate(event.latlng?.lat);
      const longitude = coordinate(event.latlng?.lng);
      if (latitude === null || longitude === null) {
        return;
      }
      const point = { latitude, longitude };
      const current = mapAddressFrom(valueRef.current);
      onChangeRef.current({ ...current, ...point });
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      setBusy(true);
      setMessage('Looking up the selected address…');
      const params = new URLSearchParams({
        format: 'jsonv2',
        addressdetails: '1',
        zoom: '18',
        lat: String(point.latitude),
        lon: String(point.longitude),
      });

      void requestNominatim(`https://nominatim.openstreetmap.org/reverse?${params}`, controller.signal)
        .then((payload) => {
          if (controller.signal.aborted) {
            return;
          }
          const result = nominatimResult(payload);
          if (!result) {
            setMessage('OpenStreetMap returned an invalid address. You can enter the address manually.');
            return;
          }
          onChangeRef.current({ ...current, ...normalizeResult(result, current) });
          setMessage('Address fields updated from the map.');
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setMessage(error instanceof Error ? error.message : 'Could not look up this address. You can enter it manually.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setBusy(false);
          }
        });
    };

    instance.on('click', handleClick);
    return () => {
      requestRef.current?.abort();
      instance.off('click', handleClick);
      instance.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    const latitude = coordinate(value.latitude);
    const longitude = coordinate(value.longitude);
    if (!map.current || latitude === null || longitude === null) {
      return;
    }

    const point: L.LatLngExpression = [latitude, longitude];
    if (marker.current) {
      marker.current.setLatLng(point);
    } else {
      marker.current = L.marker(point, { icon: markerIcon }).addTo(map.current);
    }
    map.current.setView(point, Math.max(map.current.getZoom(), 14));
  }, [value.latitude, value.longitude]);

  const findLocation = async () => {
    const query = search.trim();
    if (!query) {
      setMessage('Enter a place or address to search.');
      return;
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setMessage('Searching OpenStreetMap…');
    const params = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', limit: '1', q: query });

    try {
      const payload = await requestNominatim(`https://nominatim.openstreetmap.org/search?${params}`, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      const results = Array.isArray(payload)
        ? payload.map(nominatimResult).filter((result): result is NominatimResult => result !== null)
        : [];
      const result = results[0];
      if (!result) {
        setMessage('No matching location found. Try another search or choose a point on the map.');
        return;
      }

      const selected = normalizeResult(result, mapAddressFrom(valueRef.current));
      onChangeRef.current({ ...mapAddressFrom(valueRef.current), ...selected });
      setSearch(result.display_name ?? query);
      setMessage('Address fields updated from the map.');
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : 'Could not search OpenStreetMap.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
      }
    }
  };

  const locationSummary = [value.line1, value.city, value.region, value.postal_code, value.country].filter(Boolean).join(', ');

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className="input min-w-0" aria-label="Search a location" placeholder="Search a street, area, or city" value={search} onChange={(event) => setSearch(event.target.value)} />
        <button type="button" className="btn btn-outline shrink-0" disabled={busy} onClick={() => void findLocation()}>{busy ? 'Searching…' : 'Find location'}</button>
      </div>
      <div className="h-64 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        <div ref={mapElement} className="h-full w-full" role="region" aria-label="OpenStreetMap location picker" />
      </div>
      <p className="text-xs text-slate-600">{locationSummary ? `Selected: ${locationSummary}` : 'Click the map to select a delivery or warehouse location.'}</p>
      <p className="text-[11px] text-slate-500">Map tiles and address lookups use OpenStreetMap services. Selecting or searching a location sends that location to OpenStreetMap. Please use the map attribution shown on the map.</p>
      {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
    </div>
  );
}

export default MapAddressPicker;
