/**
 * Input limits and the rules that keep temperature, dew point and relative
 * humidity mutually consistent. They are ONE physical relationship, not three
 * independent sliders: RH = es(Td) / es(T).
 */
import {
  dewPointFromRelativeHumidity,
  relativeHumidity,
} from '../physics/moisture'
import { clamp, fToC } from '../physics/units'
import type { Scenario } from './types'

export const LIMITS = {
  tempC: { min: fToC(20), max: fToC(110) },
  dewPointC: { min: fToC(-10) },
  rh: { min: 1, max: 100 },
  pressureHpa: { min: 970, max: 1045 },
  lapseRate: { min: 0, max: 10 },
  liftHeightKm: { min: 0, max: 16 },
  windSpeedKt: { min: 0, max: 40 },
  windDirDeg: { min: 0, max: 360 },
  heatingExcessC: { min: 0, max: 5 },
  inversionBaseKm: { min: 0, max: 8 },
  inversionStrengthC: { min: 0.5, max: 12 },
  envRh: { min: 5, max: 100 },
  tropopauseKm: { min: 8, max: 18 },
  upperWindSpeedKt: { min: 0, max: 150 },
} as const

/** Thickness of the inversion layer, km (fixed in this version). */
export const INVERSION_THICKNESS_KM = 0.3

export const DEFAULT_SCENARIO: Scenario = {
  tempC: 30,
  dewPointC: 22,
  moistureMode: 'dewpoint',
  pressureHpa: 1015,
  lapseRate: 6.5,
  liftHeightKm: 3,
  liftMode: 'forced',
  windSpeedKt: 10,
  windDirDeg: 135,
  heatingExcessC: 0,
  inversionEnabled: false,
  inversionBaseKm: 2,
  inversionStrengthC: 4,
  lowLevelLapseLinked: true,
  lowLevelLapse: 8.5,
  rhLow: 70,
  rhMid: 45,
  rhHigh: 30,
  tropopauseKm: 15,
  upperWindSpeedKt: 50,
  upperWindDirDeg: 260,
}

export interface MoistureUpdate {
  scenario: Scenario
  /** True when the requested state was impossible and had to be corrected. */
  saturated: boolean
}

/**
 * Change the surface temperature.
 * - Dew-point mode: the amount of water vapor (dew point) is held, so RH
 *   changes. If the air is cooled below its dew point the excess vapor must
 *   condense (dew/fog); the air is left exactly saturated, so the dew point
 *   follows the temperature down.
 * - RH mode: relative humidity is held and the dew point is recalculated.
 */
export function setTemperature(s: Scenario, tempC: number): MoistureUpdate {
  const t = clamp(tempC, LIMITS.tempC.min, LIMITS.tempC.max)
  if (s.moistureMode === 'rh') {
    const rh = relativeHumidity(s.tempC, s.dewPointC)
    return { scenario: { ...s, tempC: t, dewPointC: dewPointFromRelativeHumidity(t, rh) }, saturated: false }
  }
  const saturated = t < s.dewPointC
  return { scenario: { ...s, tempC: t, dewPointC: Math.min(s.dewPointC, t) }, saturated }
}

/** Change the dew point; it can never exceed the air temperature. */
export function setDewPoint(s: Scenario, dewPointC: number): MoistureUpdate {
  const saturated = dewPointC >= s.tempC
  const td = clamp(dewPointC, Math.min(LIMITS.dewPointC.min, s.tempC), s.tempC)
  return { scenario: { ...s, dewPointC: td }, saturated }
}

/** Change relative humidity; the dew point is recalculated from it. */
export function setRelativeHumidity(s: Scenario, rhPercent: number): MoistureUpdate {
  const rh = clamp(rhPercent, LIMITS.rh.min, LIMITS.rh.max)
  const td = Math.min(s.tempC, dewPointFromRelativeHumidity(s.tempC, rh))
  return { scenario: { ...s, dewPointC: td }, saturated: rh >= 100 }
}

const num = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback

/** Coerce arbitrary (e.g. stored) data into a valid, physically consistent scenario. */
export function sanitizeScenario(input: Partial<Scenario> | null | undefined): Scenario {
  const d = DEFAULT_SCENARIO
  const i = input ?? {}
  const tempC = num(i.tempC, d.tempC, LIMITS.tempC.min, LIMITS.tempC.max)
  return {
    tempC,
    dewPointC: num(i.dewPointC, Math.min(d.dewPointC, tempC), -80, tempC),
    moistureMode: i.moistureMode === 'rh' ? 'rh' : 'dewpoint',
    pressureHpa: num(i.pressureHpa, d.pressureHpa, LIMITS.pressureHpa.min, LIMITS.pressureHpa.max),
    lapseRate: num(i.lapseRate, d.lapseRate, LIMITS.lapseRate.min, LIMITS.lapseRate.max),
    liftHeightKm: num(i.liftHeightKm, d.liftHeightKm, LIMITS.liftHeightKm.min, LIMITS.liftHeightKm.max),
    liftMode: i.liftMode === 'buoyant' ? 'buoyant' : 'forced',
    windSpeedKt: num(i.windSpeedKt, d.windSpeedKt, LIMITS.windSpeedKt.min, LIMITS.windSpeedKt.max),
    windDirDeg: num(i.windDirDeg, d.windDirDeg, 0, 360),
    heatingExcessC: num(i.heatingExcessC, d.heatingExcessC, LIMITS.heatingExcessC.min, LIMITS.heatingExcessC.max),
    inversionEnabled: i.inversionEnabled === true,
    inversionBaseKm: num(i.inversionBaseKm, d.inversionBaseKm, LIMITS.inversionBaseKm.min, LIMITS.inversionBaseKm.max),
    inversionStrengthC: num(i.inversionStrengthC, d.inversionStrengthC, LIMITS.inversionStrengthC.min, LIMITS.inversionStrengthC.max),
    lowLevelLapseLinked: i.lowLevelLapseLinked !== false,
    lowLevelLapse: num(i.lowLevelLapse, d.lowLevelLapse, LIMITS.lapseRate.min, LIMITS.lapseRate.max),
    rhLow: num(i.rhLow, d.rhLow, LIMITS.envRh.min, LIMITS.envRh.max),
    rhMid: num(i.rhMid, d.rhMid, LIMITS.envRh.min, LIMITS.envRh.max),
    rhHigh: num(i.rhHigh, d.rhHigh, LIMITS.envRh.min, LIMITS.envRh.max),
    tropopauseKm: num(i.tropopauseKm, d.tropopauseKm, LIMITS.tropopauseKm.min, LIMITS.tropopauseKm.max),
    upperWindSpeedKt: num(i.upperWindSpeedKt, d.upperWindSpeedKt, LIMITS.upperWindSpeedKt.min, LIMITS.upperWindSpeedKt.max),
    upperWindDirDeg: num(i.upperWindDirDeg, d.upperWindDirDeg, 0, 360),
  }
}
