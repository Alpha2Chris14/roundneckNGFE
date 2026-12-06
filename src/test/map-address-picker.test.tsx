import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MapAddressPicker } from '@/components/MapAddressPicker';

const leafletMock = vi.hoisted(() => {
  let clickHandler: ((event: { latlng: { lat: number; lng: number } }) => void) | undefined;
  const map = {
    setView: vi.fn(),
    on: vi.fn((event: string, handler: (event: { latlng: { lat: number; lng: number } }) => void) => {
      if (event === 'click') clickHandler = handler;
    }),
    off: vi.fn(),
    remove: vi.fn(),
    getZoom: vi.fn(() => 11),
  };
  map.setView.mockImplementation(() => map);
  const marker = {
    addTo: vi.fn(),
    setLatLng: vi.fn(),
  };
  marker.addTo.mockImplementation(() => marker);

  return {
    map,
    marker,
    click: (lat: number, lng: number) => clickHandler?.({ latlng: { lat, lng } }),
  };
});

vi.mock('leaflet', () => ({
  default: {
    icon: vi.fn(() => ({})),
    map: vi.fn(() => leafletMock.map),
    marker: vi.fn(() => leafletMock.marker),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
  },
}));

describe('map address picker', () => {
  it('fills address fields and coordinates from a selected OpenStreetMap point', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      lat: '6.4541',
      lon: '3.3947',
      address: {
        house_number: '12',
        road: 'Marina Road',
        city: 'Lagos',
        state: 'Lagos',
        postcode: '100001',
        country_code: 'ng',
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const onChange = vi.fn();

    render(<MapAddressPicker value={{ country: 'NG' }} onChange={onChange} />);
    await act(async () => {
      leafletMock.click(6.4541, 3.3947);
    });

    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({
      country: 'NG',
      latitude: 6.4541,
      longitude: 3.3947,
      line1: '12 Marina Road',
      city: 'Lagos',
      region: 'Lagos',
      postal_code: '100001',
    }));
    expect(String(fetchMock.mock.calls[0][0])).toContain('/reverse?');
  });
});
