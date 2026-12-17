/** Display formatting for the two supported unit systems. */
import { cToF, compassPoint, deltaCToF, hPaToInHg, ktToMph, ktToMs, mToFt } from '../physics/units'
import { L } from '../i18n'

export type UnitSystem = 'us' | 'metric'
export type WindUnit = 'kt' | 'mph' | 'ms'

export const tempUnit = (u: UnitSystem): string => (u === 'us' ? '°F' : '°C')
export const toDisplayTemp = (c: number, u: UnitSystem): number => (u === 'us' ? cToF(c) : c)

const MINUS = '−'
const signFix = (s: string): string => s.replace('-', MINUS)

export function fmtTemp(c: number, u: UnitSystem, digits = 1): string {
  const v = toDisplayTemp(c, u)
  const rounded = Math.abs(v) < 0.5 * Math.pow(10, -digits) ? 0 : v
  return `${signFix(rounded.toFixed(digits))} ${tempUnit(u)}`
}

/** Format a temperature difference (no 32° offset). */
export function fmtTempDelta(dc: number, u: UnitSystem, digits = 1): string {
  const v = u === 'us' ? deltaCToF(dc) : dc
  return `${signFix(Math.abs(v).toFixed(digits))} ${tempUnit(u)}`
}

export function fmtAlt(m: number, u: UnitSystem): string {
  if (u === 'us') {
    const ft = mToFt(m)
    const rounded = ft >= 1000 ? Math.round(ft / 100) * 100 : Math.round(ft / 10) * 10
    return `${rounded.toLocaleString('en-US')} ft`
  }
  if (Math.abs(m) < 1000) return `${Math.round(m / 10) * 10} m`
  return `${(m / 1000).toFixed(2)} km`
}

export function fmtPressure(hPa: number, u: UnitSystem): string {
  const base = `${hPa.toFixed(hPa < 100 ? 1 : 0)} hPa`
  return u === 'us' ? `${base} (${hPaToInHg(hPa).toFixed(2)} inHg)` : base
}

/** Lapse rate: °C/km or °F per 1000 ft. */
export function fmtLapse(cPerKm: number, u: UnitSystem): string {
  if (u === 'us') return `${signFix((cPerKm * 1.8 * 0.3048).toFixed(1))} °F/1000 ft`
  return `${signFix(cPerKm.toFixed(1))} °C/km`
}

export const windUnitLabel: Record<WindUnit, string> = { kt: 'kt', mph: 'mph', ms: 'm/s' }
export const toDisplayWind = (kt: number, w: WindUnit): number =>
  w === 'kt' ? kt : w === 'mph' ? ktToMph(kt) : ktToMs(kt)

export function fmtWind(kt: number, dirDeg: number, w: WindUnit): string {
  if (kt < 0.5) return L('calm', 'calma')
  return `${compassPoint(dirDeg)} ${Math.round(toDisplayWind(kt, w))} ${windUnitLabel[w]}`
}

export const fmtPercent = (v: number, digits = 0): string => `${v.toFixed(digits)}%`

/** A wind speed given in knots, shown in the chosen unit. */
export function fmtWindSpeed(kt: number, w: WindUnit): string {
  return `${Math.round(toDisplayWind(kt, w))} ${windUnitLabel[w]}`
}
