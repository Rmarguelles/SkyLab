import { lang } from '../i18n'
/** Unit conversions. Canonical internal units: °C, hPa, metres, knots. */

export const cToF = (c: number): number => (c * 9) / 5 + 32
export const fToC = (f: number): number => ((f - 32) * 5) / 9
/** Convert a temperature *difference* (not a reading) from °C to °F. */
export const deltaCToF = (dc: number): number => (dc * 9) / 5
export const deltaFToC = (df: number): number => (df * 5) / 9
export const cToK = (c: number): number => c + 273.15
export const kToC = (k: number): number => k - 273.15

export const M_PER_FT = 0.3048
export const mToFt = (m: number): number => m / M_PER_FT
export const ftToM = (ft: number): number => ft * M_PER_FT

export const hPaToInHg = (hPa: number): number => hPa * 0.0295299830714
export const inHgToHPa = (inHg: number): number => inHg / 0.0295299830714

/** 1 knot = 1852 m per hour exactly. */
export const ktToMs = (kt: number): number => (kt * 1852) / 3600
export const msToKt = (ms: number): number => (ms * 3600) / 1852
export const ktToMph = (kt: number): number => kt * 1.150779448
export const mphToKt = (mph: number): number => mph / 1.150779448

export const clamp = (x: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, x))

const COMPASS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
] as const

/** 16-point compass name for a direction in degrees (meteorological "from"). */
export function compassPoint(deg: number): string {
  const d = ((deg % 360) + 360) % 360
  const p = COMPASS[Math.round(d / 22.5) % 16]
  // Spanish writes west as O (oeste).
  return lang === 'es' ? p.replace(/W/g, 'O') : p
}
