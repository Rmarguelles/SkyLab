/**
 * The environment: the still air surrounding the parcel.
 *
 * Temperature is a piecewise-linear function of height built from the user's
 * controls (troposphere lapse rate, optional inversion, tropopause, an
 * ISA-like stratosphere). Pressure is NOT specified independently — it is
 * obtained by integrating the hydrostatic equation dp/dz = −ρg with the ideal
 * gas law through that temperature profile, starting from sea-level pressure:
 *
 *   constant lapse γ ≠ 0:   p = p_b · (T / T_b)^(g / (Rd·γ))
 *   isothermal layer:        p = p_b · exp(−g·Δz / (Rd·T))
 *
 * Simplification: the hydrostatic integration uses the actual (not virtual)
 * temperature, i.e. it ignores the small effect of humidity on air density.
 */
import { ENV_TEMP_FLOOR_C, G, KELVIN, MODEL_TOP_M, RD } from './constants'
import {
  dewPointFromVaporPressure,
  mixingRatio,
  saturationVaporPressure,
  virtualTemperatureK,
} from './moisture'
import { clamp } from './units'

export interface InversionParams {
  /** Height of the base of the inversion layer, m. */
  baseM: number
  /** Temperature increase across the layer, °C (> 0). */
  strengthC: number
  /** Depth of the layer, m. */
  thicknessM: number
}

export interface MoistureProfileParams {
  /** Relative humidity (%) of the environment at the surface. */
  surfaceRh: number
  /** RH (%) near 1 km (low levels). */
  lowRh: number
  /** RH (%) near 4.5 km (middle levels). */
  midRh: number
  /** RH (%) near 10 km (high levels). */
  highRh: number
}

export interface EnvironmentParams {
  surfaceTempC: number
  seaLevelPressureHpa: number
  /** Tropospheric environmental lapse rate, °C per km (positive = cooling upward). */
  lapseRateCPerKm: number
  /** Lapse rate below the inversion base, °C per km. Defaults to lapseRateCPerKm. */
  lowLevelLapseCPerKm?: number
  tropopauseM: number
  inversion?: InversionParams | null
  moisture: MoistureProfileParams
}

export interface ProfileNode {
  zM: number
  tempK: number
  pressureHpa: number
  /** Lapse rate (K/m, positive = cooling upward) of the layer ABOVE this node. */
  lapseAbove: number
}

export interface Environment {
  params: EnvironmentParams
  nodes: ProfileNode[]
  /** The inversion actually applied (null if disabled or out of range). */
  inversion: InversionParams | null
  topM: number
  temperatureC(zM: number): number
  pressureHpa(zM: number): number
  relativeHumidity(zM: number): number
  dewPointC(zM: number): number
  mixingRatio(zM: number): number
  virtualTemperatureK(zM: number): number
  /** Local environmental lapse rate, °C per km (negative inside an inversion). */
  lapseRateCPerKm(zM: number): number
}

/** Depth of the isothermal layer above the tropopause, m (ISA: 11–20 km). */
export const STRATOSPHERE_ISOTHERMAL_DEPTH_M = 4000
/** Warming rate higher in the stratosphere, K/m (ISA: +1 °C/km for 20–32 km). */
export const STRATOSPHERE_WARMING = 0.001

function pressureAcrossLayer(pBase: number, tBase: number, lapse: number, dz: number): number {
  if (Math.abs(lapse) < 1e-9) return pBase * Math.exp((-G * dz) / (RD * tBase))
  const tTop = tBase - lapse * dz
  return pBase * Math.pow(tTop / tBase, G / (RD * lapse))
}

export function buildEnvironment(params: EnvironmentParams): Environment {
  const topM = MODEL_TOP_M
  const tropoM = clamp(params.tropopauseM, 1000, topM - 6000)
  const lapse = params.lapseRateCPerKm / 1000
  const lowLapse = (params.lowLevelLapseCPerKm ?? params.lapseRateCPerKm) / 1000

  // Decide whether the requested inversion fits inside the troposphere.
  let inversion: InversionParams | null = null
  const inv = params.inversion
  if (inv && inv.strengthC > 0 && inv.thicknessM > 0) {
    const baseM = Math.max(0, inv.baseM)
    if (baseM + inv.thicknessM < tropoM) inversion = { ...inv, baseM }
  }

  // Layers as [topHeight, lapse] pairs from the ground up.
  const layers: Array<[number, number]> = []
  if (inversion) {
    if (inversion.baseM > 0) layers.push([inversion.baseM, lowLapse])
    layers.push([
      inversion.baseM + inversion.thicknessM,
      -inversion.strengthC / inversion.thicknessM,
    ])
  }
  layers.push([tropoM, lapse])
  layers.push([Math.min(topM, tropoM + STRATOSPHERE_ISOTHERMAL_DEPTH_M), 0])
  layers.push([topM, -STRATOSPHERE_WARMING])

  const floorK = ENV_TEMP_FLOOR_C + KELVIN
  const nodes: ProfileNode[] = []
  let z = 0
  let t = params.surfaceTempC + KELVIN
  let p = params.seaLevelPressureHpa
  for (const [zTop, layerLapse] of layers) {
    if (zTop <= z) continue
    let segLapse = layerLapse
    let tTop = t - segLapse * (zTop - z)
    // Numerical limit: never let the environment cool below the floor. If the
    // layer would cross it, split the layer and continue isothermally.
    if (segLapse > 0 && tTop < floorK) {
      if (t > floorK) {
        const zFloor = z + (t - floorK) / segLapse
        nodes.push({ zM: z, tempK: t, pressureHpa: p, lapseAbove: segLapse })
        p = pressureAcrossLayer(p, t, segLapse, zFloor - z)
        z = zFloor
        t = floorK
      }
      segLapse = 0
      tTop = t
    }
    nodes.push({ zM: z, tempK: t, pressureHpa: p, lapseAbove: segLapse })
    p = pressureAcrossLayer(p, t, segLapse, zTop - z)
    z = zTop
    t = tTop
  }
  nodes.push({ zM: z, tempK: t, pressureHpa: p, lapseAbove: -STRATOSPHERE_WARMING })

  const layerIndex = (zM: number): number => {
    let i = 0
    while (i < nodes.length - 2 && zM >= nodes[i + 1].zM) i++
    return i
  }
  const tempK = (zM: number): number => {
    const n = nodes[layerIndex(zM)]
    return n.tempK - n.lapseAbove * (zM - n.zM)
  }
  const pressureHpa = (zM: number): number => {
    const n = nodes[layerIndex(zM)]
    return pressureAcrossLayer(n.pressureHpa, n.tempK, n.lapseAbove, zM - n.zM)
  }

  // Environmental moisture: RH anchored at four heights, linearly interpolated,
  // then dried out rapidly above the tropopause (the stratosphere is very dry).
  const m = params.moisture
  const anchors: Array<[number, number]> = [
    [0, m.surfaceRh],
    [1000, m.lowRh],
    [4500, m.midRh],
    [10000, m.highRh],
  ]
  const rhTroposphere = (zM: number): number => {
    if (zM <= 0) return anchors[0][1]
    for (let i = 0; i < anchors.length - 1; i++) {
      const [z0, r0] = anchors[i]
      const [z1, r1] = anchors[i + 1]
      if (zM <= z1) return r0 + ((r1 - r0) * (zM - z0)) / (z1 - z0)
    }
    return anchors[anchors.length - 1][1]
  }
  const relativeHumidity = (zM: number): number => {
    let rh: number
    if (zM <= tropoM) rh = rhTroposphere(zM)
    else {
      const f = clamp((zM - tropoM) / 2000, 0, 1)
      rh = rhTroposphere(tropoM) * (1 - f) + 3 * f
    }
    return clamp(rh, 1, 100)
  }
  const vaporPressure = (zM: number): number =>
    (relativeHumidity(zM) / 100) * saturationVaporPressure(tempK(zM) - KELVIN)
  const envMixingRatio = (zM: number): number => mixingRatio(vaporPressure(zM), pressureHpa(zM))

  return {
    params,
    nodes,
    inversion,
    topM,
    temperatureC: (zM) => tempK(zM) - KELVIN,
    pressureHpa,
    relativeHumidity,
    dewPointC: (zM) => dewPointFromVaporPressure(vaporPressure(zM)),
    mixingRatio: envMixingRatio,
    virtualTemperatureK: (zM) => virtualTemperatureK(tempK(zM), envMixingRatio(zM)),
    lapseRateCPerKm: (zM) => nodes[layerIndex(zM)].lapseAbove * 1000,
  }
}
