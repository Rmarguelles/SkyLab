/**
 * Air-parcel thermodynamics.
 *
 * Unsaturated parcel: cools at the dry adiabatic lapse rate g/cp ≈ 9.8 °C/km
 * while rising and warms at the same rate while sinking (compression).
 *
 * Saturated parcel: condensation releases latent heat, so it cools at the
 * smaller, temperature- and pressure-dependent moist (saturated) adiabatic
 * lapse rate (AMS Glossary, "moist-adiabatic lapse rate"):
 *
 *     Γm = g · (1 + Lv·rs / (Rd·T)) / (cpd + Lv²·rs·ε / (Rd·T²))
 *
 * where rs is the saturation mixing ratio. Γm is ~4 °C/km in very warm, humid
 * air and approaches the dry rate in very cold air that holds little vapor.
 *
 * Parcel-theory assumptions: the parcel's pressure always equals the
 * environment's pressure at the same height, and it does not mix with its
 * surroundings (no entrainment).
 */
import { CPD, DRY_ADIABATIC_LAPSE, EPSILON, G, KELVIN, LV, RD } from './constants'
import type { Environment } from './atmosphere'
import {
  dewPointFromVaporPressure,
  saturationMixingRatio,
  saturationVaporPressure,
  vaporPressureFromMixingRatio,
  virtualTemperatureK,
} from './moisture'

/**
 * Display threshold: a parcel within this many °C (virtual temperature) of its
 * surroundings is described as neutral rather than rising or sinking. Tiny
 * differences are real in the model but too small to be meaningful.
 */
export const NEUTRAL_BAND_C = 0.25

/** Moist adiabatic lapse rate, K/m, at temperature T (K) and pressure p (hPa). */
export function moistAdiabaticLapseRate(tempK: number, pressureHpa: number): number {
  const rs = saturationMixingRatio(tempK - KELVIN, pressureHpa)
  const numerator = 1 + (LV * rs) / (RD * tempK)
  const denominator = CPD + (LV * LV * rs * EPSILON) / (RD * tempK * tempK)
  return (G * numerator) / denominator
}

/** Temperature (°C) after a purely dry-adiabatic move from z0 to z1 (m). */
export function dryAdiabaticTemperatureC(tempC: number, z0M: number, z1M: number): number {
  return tempC - DRY_ADIABATIC_LAPSE * (z1M - z0M)
}

export interface ParcelState {
  zM: number
  tempK: number
  /** Total water (vapor + cloud liquid) per kg of dry air, kg/kg. */
  totalWater: number
}

export interface StepOptions {
  /**
   * false (default): condensed water stays in the parcel as cloud droplets, so
   * the process is reversible — on descent the droplets evaporate again.
   * true: condensate falls out immediately (pseudo-adiabatic); on descent the
   * parcel is then unsaturated and warms at the dry rate.
   */
  precipitate?: boolean
}

function lapseAt(tempK: number, zM: number, totalWater: number, rising: boolean, env: Environment): number {
  const p = env.pressureHpa(zM)
  const rs = saturationMixingRatio(tempK - KELVIN, p)
  // Rising: saturated as soon as vapor reaches saturation.
  // Sinking: stays on the moist adiabat only while liquid is left to evaporate.
  const saturated = rising ? totalWater >= rs : totalWater > rs * (1 + 1e-9)
  return saturated ? moistAdiabaticLapseRate(tempK, p) : DRY_ADIABATIC_LAPSE
}

/** Move a parcel by dz metres (positive = up) with one midpoint (RK2) step. */
export function stepParcel(
  state: ParcelState,
  dzM: number,
  env: Environment,
  options: StepOptions = {},
): ParcelState {
  const rising = dzM >= 0
  const k1 = lapseAt(state.tempK, state.zM, state.totalWater, rising, env)
  const tMid = state.tempK - (k1 * dzM) / 2
  const k2 = lapseAt(tMid, state.zM + dzM / 2, state.totalWater, rising, env)
  const zM = state.zM + dzM
  const tempK = state.tempK - k2 * dzM
  let totalWater = state.totalWater
  if (options.precipitate && rising) {
    totalWater = Math.min(totalWater, saturationMixingRatio(tempK - KELVIN, env.pressureHpa(zM)))
  }
  return { zM, tempK, totalWater }
}

/** Move a parcel from its current height to `targetM` in small steps. */
export function moveParcel(
  state: ParcelState,
  targetM: number,
  env: Environment,
  options: StepOptions = {},
  stepM = 20,
): ParcelState {
  let s = state
  const dir = targetM >= s.zM ? 1 : -1
  while (Math.abs(targetM - s.zM) > 1e-6) {
    const dz = dir * Math.min(stepM, Math.abs(targetM - s.zM))
    s = stepParcel(s, dz, env, options)
  }
  return s
}

export interface ParcelLevel {
  zM: number
  pressureHpa: number
  /** Parcel temperature, °C. */
  tempC: number
  /** Parcel dew point, °C (falls with pressure during unsaturated ascent). */
  dewPointC: number
  /** Parcel relative humidity, % (capped at 100). */
  rh: number
  /** Water vapor mixing ratio, g/kg. */
  vaporGKg: number
  /** Cloud liquid water mixing ratio, g/kg (adiabatic, nothing rained out). */
  liquidGKg: number
  saturated: boolean
  /** Cooling rate the parcel experiences at this level, °C per km. */
  lapseRateCPerKm: number
  /** Environment temperature at the same height, °C. */
  envTempC: number
  envPressureHpa: number
  envRh: number
  /** Parcel density ÷ environment density (< 1 means lighter, buoyant). */
  densityRatio: number
  /** Buoyant acceleration g·(Tv,parcel − Tv,env)/Tv,env, m s⁻². */
  buoyancy: number
  /** Virtual temperature excess of the parcel over the environment, °C. */
  virtualExcessC: number
  /** Temperature of a hypothetical parcel that never condenses, °C. */
  dryParcelTempC: number
}

export function describeLevel(state: ParcelState, env: Environment, startTempC: number): ParcelLevel {
  const { zM, tempK, totalWater } = state
  const p = env.pressureHpa(zM)
  const tempC = tempK - KELVIN
  const rs = saturationMixingRatio(tempC, p)
  const saturated = totalWater >= rs
  const vapor = Math.min(totalWater, rs)
  const e = vaporPressureFromMixingRatio(vapor, p)
  const tvParcel = virtualTemperatureK(tempK, vapor)
  const tvEnv = env.virtualTemperatureK(zM)
  return {
    zM,
    pressureHpa: p,
    tempC,
    dewPointC: Math.min(tempC, dewPointFromVaporPressure(e)),
    rh: Math.min(100, (100 * e) / saturationVaporPressure(tempC)),
    vaporGKg: vapor * 1000,
    liquidGKg: Math.max(0, totalWater - rs) * 1000,
    saturated,
    lapseRateCPerKm:
      (saturated ? moistAdiabaticLapseRate(tempK, p) : DRY_ADIABATIC_LAPSE) * 1000,
    envTempC: env.temperatureC(zM),
    envPressureHpa: p,
    envRh: env.relativeHumidity(zM),
    // Same pressure, so density ratio is the inverse virtual-temperature ratio.
    densityRatio: tvEnv / tvParcel,
    buoyancy: (G * (tvParcel - tvEnv)) / tvEnv,
    virtualExcessC: tvParcel - tvEnv,
    dryParcelTempC: dryAdiabaticTemperatureC(startTempC, 0, zM),
  }
}

export interface ParcelStart {
  tempC: number
  dewPointC: number
}

/** Initial parcel state at the surface from its temperature and dew point. */
export function surfaceParcel(start: ParcelStart, env: Environment): ParcelState {
  const p0 = env.pressureHpa(0)
  const dew = Math.min(start.dewPointC, start.tempC)
  return {
    zM: 0,
    tempK: start.tempC + KELVIN,
    totalWater: saturationMixingRatio(dew, p0),
  }
}

/**
 * Lift a surface parcel through the whole model atmosphere and record its
 * state at evenly spaced levels (reversible ascent: cloud water is retained).
 */
export function liftProfile(
  start: ParcelStart,
  env: Environment,
  topM: number = env.topM,
  stepM = 20,
): ParcelLevel[] {
  let state = surfaceParcel(start, env)
  const levels: ParcelLevel[] = [describeLevel(state, env, start.tempC)]
  const n = Math.round(topM / stepM)
  for (let i = 1; i <= n; i++) {
    state = stepParcel(state, stepM, env)
    levels.push(describeLevel(state, env, start.tempC))
  }
  return levels
}

/**
 * Height (m) at which a dry-adiabatically lifted parcel first saturates in
 * this environment — the model's own LCL, found by bisection. Returns null if
 * the parcel never saturates below `topM`.
 */
export function findLclM(start: ParcelStart, env: Environment, topM: number = env.topM): number | null {
  const r = surfaceParcel(start, env).totalWater
  const deficit = (zM: number): number =>
    saturationMixingRatio(dryAdiabaticTemperatureC(start.tempC, 0, zM), env.pressureHpa(zM)) - r
  if (deficit(0) <= 0) return 0
  // March up to bracket the first crossing, then bisect.
  const stride = 100
  let lo = 0
  let hi = -1
  for (let z = stride; z <= topM; z += stride) {
    if (deficit(z) <= 0) {
      hi = z
      break
    }
    lo = z
  }
  if (hi < 0) return null
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (deficit(mid) <= 0) hi = mid
    else lo = mid
  }
  return (lo + hi) / 2
}

/** Linear interpolation of the level table at an arbitrary height. */
export function sampleLevels(levels: ParcelLevel[], zM: number): ParcelLevel {
  const dz = levels[1].zM - levels[0].zM
  const x = Math.min(Math.max(zM / dz, 0), levels.length - 1)
  const i = Math.min(Math.floor(x), levels.length - 2)
  const f = x - i
  const a = levels[i]
  const b = levels[i + 1]
  const mix = (u: number, v: number): number => u + (v - u) * f
  return {
    zM: mix(a.zM, b.zM),
    pressureHpa: mix(a.pressureHpa, b.pressureHpa),
    tempC: mix(a.tempC, b.tempC),
    dewPointC: mix(a.dewPointC, b.dewPointC),
    rh: mix(a.rh, b.rh),
    vaporGKg: mix(a.vaporGKg, b.vaporGKg),
    liquidGKg: mix(a.liquidGKg, b.liquidGKg),
    saturated: f < 0.5 ? a.saturated : b.saturated,
    lapseRateCPerKm: f < 0.5 ? a.lapseRateCPerKm : b.lapseRateCPerKm,
    envTempC: mix(a.envTempC, b.envTempC),
    envPressureHpa: mix(a.envPressureHpa, b.envPressureHpa),
    envRh: mix(a.envRh, b.envRh),
    densityRatio: mix(a.densityRatio, b.densityRatio),
    buoyancy: mix(a.buoyancy, b.buoyancy),
    virtualExcessC: mix(a.virtualExcessC, b.virtualExcessC),
    dryParcelTempC: mix(a.dryParcelTempC, b.dryParcelTempC),
  }
}
