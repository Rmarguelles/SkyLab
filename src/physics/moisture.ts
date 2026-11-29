/**
 * Moist thermodynamics: saturation vapor pressure, dew point, relative
 * humidity, mixing ratio, virtual temperature and LCL estimates.
 *
 * Saturation vapor pressure uses the Magnus form with the coefficients of
 * Alduchov & Eskridge (1996, J. Appl. Meteor. 35, 601–609):
 *
 *     es(T) = 6.1094 hPa · exp(17.625 T / (T + 243.04)),   T in °C
 *
 * It is accurate to about 0.4 % over liquid water for −40 °C ≤ T ≤ 50 °C.
 * SkyLab uses the liquid-water curve at all temperatures (no separate ice
 * curve), so values colder than −40 °C are extrapolations. Inputs are clamped
 * to [MAGNUS_MIN_C, MAGNUS_MAX_C] purely for numerical safety.
 */
import { CPD, DRY_ADIABATIC_LAPSE, EPSILON, KELVIN, RD } from './constants'
import { clamp } from './units'

const MAGNUS_A = 6.1094
const MAGNUS_B = 17.625
const MAGNUS_C = 243.04

/** Range in which the Magnus fit is documented to be accurate, °C. */
export const MAGNUS_VALID_MIN_C = -40
export const MAGNUS_VALID_MAX_C = 50
/** Hard numerical clamp applied to inputs, °C. */
export const MAGNUS_MIN_C = -100
export const MAGNUS_MAX_C = 60

/** Saturation vapor pressure over liquid water, hPa. */
export function saturationVaporPressure(tempC: number): number {
  const t = clamp(tempC, MAGNUS_MIN_C, MAGNUS_MAX_C)
  return MAGNUS_A * Math.exp((MAGNUS_B * t) / (t + MAGNUS_C))
}

/** Dew point (°C) of air whose water vapor pressure is `e` hPa (inverse Magnus). */
export function dewPointFromVaporPressure(eHpa: number): number {
  const e = Math.max(eHpa, 1e-6)
  const ln = Math.log(e / MAGNUS_A)
  return (MAGNUS_C * ln) / (MAGNUS_B - ln)
}

/**
 * Relative humidity (%) from actual and saturation vapor pressure:
 * RH = 100 · e / es(T), where e = es(Td).
 */
export function relativeHumidity(tempC: number, dewPointC: number): number {
  return (100 * saturationVaporPressure(dewPointC)) / saturationVaporPressure(tempC)
}

/** Dew point (°C) for a given temperature and relative humidity (%). */
export function dewPointFromRelativeHumidity(tempC: number, rhPercent: number): number {
  const rh = clamp(rhPercent, 0.01, 100)
  return dewPointFromVaporPressure((rh / 100) * saturationVaporPressure(tempC))
}

/** Mixing ratio (kg vapor per kg dry air) from vapor pressure and total pressure. */
export function mixingRatio(eHpa: number, pressureHpa: number): number {
  const e = Math.min(eHpa, pressureHpa * 0.5)
  return (EPSILON * e) / (pressureHpa - e)
}

/** Vapor pressure (hPa) of air with mixing ratio `r` at total pressure `p`. */
export function vaporPressureFromMixingRatio(r: number, pressureHpa: number): number {
  return (r * pressureHpa) / (EPSILON + r)
}

/** Saturation mixing ratio (kg/kg) at temperature T (°C) and pressure p (hPa). */
export function saturationMixingRatio(tempC: number, pressureHpa: number): number {
  return mixingRatio(saturationVaporPressure(tempC), pressureHpa)
}

/**
 * Virtual temperature (K): the temperature dry air would need to have the same
 * density as the moist air. Water vapor is lighter than dry air, so Tv ≥ T.
 * Liquid water loading is ignored.
 */
export function virtualTemperatureK(tempK: number, vaporMixingRatio: number): number {
  return (tempK * (1 + vaporMixingRatio / EPSILON)) / (1 + vaporMixingRatio)
}

/** Air density (kg m⁻³) from pressure (hPa) and virtual temperature (K). */
export function airDensity(pressureHpa: number, virtualTempK: number): number {
  return (pressureHpa * 100) / (RD * virtualTempK)
}

export interface LclEstimate {
  /** Height above the parcel's starting level, m. */
  heightM: number
  /** Parcel temperature at the LCL, °C. */
  tempC: number
  /** Pressure at the LCL, hPa. */
  pressureHpa: number
}

/**
 * Lifting condensation level from Bolton (1980), eq. 15:
 *
 *     T_LCL = 1 / ( 1/(Td − 56) + ln(T/Td)/800 ) + 56      (kelvin)
 *
 * The LCL pressure follows from Poisson's equation and the height from the dry
 * adiabatic lapse rate. Approximation, good to ~0.1 K for ordinary conditions.
 */
export function lclBolton(tempC: number, dewPointC: number, pressureHpa: number): LclEstimate {
  const tK = tempC + KELVIN
  const tdK = Math.min(dewPointC, tempC) + KELVIN
  const tLcl = 1 / (1 / (tdK - 56) + Math.log(tK / tdK) / 800) + 56
  const pLcl = pressureHpa * Math.pow(tLcl / tK, CPD / RD)
  return {
    heightM: Math.max(0, (tK - tLcl) / DRY_ADIABATIC_LAPSE),
    tempC: tLcl - KELVIN,
    pressureHpa: pLcl,
  }
}

/**
 * Rule of thumb: cloud base ≈ 125 m per °C of dew-point spread. It works
 * because a lifted parcel cools ~9.8 °C/km while its dew point falls only
 * ~1.8 °C/km, so the two converge at ~8 °C/km. It estimates the condensation
 * level of a lifted *surface* parcel — not the base of every cloud in the sky.
 */
export function lclRuleOfThumbM(tempC: number, dewPointC: number): number {
  return Math.max(0, 125 * (tempC - dewPointC))
}
