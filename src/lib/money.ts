import type { Currency } from './types';

/** Format an integer in minor units (e.g. 700000 kobo) as money. */
export function formatMoney(minor: number | null | undefined, code: string, currencies: Currency[] = []): string {
  if (minor === null || minor === undefined) return '';
  const dec = currencies.find((c) => c.code === code)?.decimals ?? 2;
  const major = minor / 10 ** dec;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: code, minimumFractionDigits: dec, maximumFractionDigits: dec }).format(major);
  } catch {
    return `${code} ${major.toFixed(dec)}`;
  }
}

/** Customer types "15500.00"; the API wants minor units. */
export function toMinor(input: string | number, decimals = 2): number {
  return Math.round(Number(input) * 10 ** decimals);
}
export const toMajor = (minor: number, decimals = 2) => (minor / 10 ** decimals).toFixed(decimals);
