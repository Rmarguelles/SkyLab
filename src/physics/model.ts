/**
 * The top-level model: turns a Scenario into everything the UI displays.
 * Pure function — no DOM, no React — so it can be unit-tested and replaced.
 */
import { buildEnvironment, type Environment } from './atmosphere'
import { diagnoseCloud, type CloudDiagnosis } from './clouds'
import {
  lclBolton,
  lclRuleOfThumbM,
  relativeHumidity,
  type LclEstimate,
} from './moisture'
import { findLclM, liftProfile, sampleLevels, type ParcelLevel } from './parcel'
import { analyzeStability, type StabilityAnalysis } from './stability'
import { INVERSION_THICKNESS_KM } from '../scenario/constraints'
import type { Scenario } from '../scenario/types'

export interface ModelResult {
  scenario: Scenario
  env: Environment
  /** Parcel + environment state every 20 m from the surface to the model top. */
  levels: ParcelLevel[]
  /** Surface air relative humidity, %. */
  surfaceRh: number
  /** Parcel starting temperature (surface air + heating excess), °C. */
  parcelStartTempC: number
  /** LCL found by the model itself (bisection on the lifted parcel), m. */
  lclM: number | null
  /** Bolton (1980) analytic LCL for comparison. */
  lclBolton: LclEstimate
  /** 125 m/°C rule of thumb for comparison, m. */
  lclRuleM: number
  /** Lowest height where the environment is at 0 °C, m (null if surface is below freezing). */
  freezingLevelM: number | null
  tropopauseM: number
  stability: StabilityAnalysis
  /** Height the parcel travels to in the current lift mode, m. */
  targetTopM: number
}

export function runModel(scenario: Scenario): ModelResult {
  const surfaceRh = relativeHumidity(scenario.tempC, scenario.dewPointC)
  const env = buildEnvironment({
    surfaceTempC: scenario.tempC,
    seaLevelPressureHpa: scenario.pressureHpa,
    lapseRateCPerKm: scenario.lapseRate,
    lowLevelLapseCPerKm: scenario.lowLevelLapseLinked ? scenario.lapseRate : scenario.lowLevelLapse,
    tropopauseM: scenario.tropopauseKm * 1000,
    inversion: scenario.inversionEnabled
      ? {
          baseM: scenario.inversionBaseKm * 1000,
          strengthC: scenario.inversionStrengthC,
          thicknessM: INVERSION_THICKNESS_KM * 1000,
        }
      : null,
    moisture: {
      surfaceRh,
      lowRh: scenario.rhLow,
      midRh: scenario.rhMid,
      highRh: scenario.rhHigh,
    },
  })

  // Surface heating warms the parcel without adding water vapor.
  const parcelStartTempC = scenario.tempC + scenario.heatingExcessC
  const start = { tempC: parcelStartTempC, dewPointC: scenario.dewPointC }
  const levels = liftProfile(start, env)
  const lclM = findLclM(start, env)
  const stability = analyzeStability(levels, lclM)

  let freezingLevelM: number | null = null
  if (scenario.tempC > 0) {
    for (let i = 1; i < levels.length; i++) {
      if (levels[i].envTempC <= 0) {
        const a = levels[i - 1]
        const b = levels[i]
        freezingLevelM = a.zM + ((b.zM - a.zM) * a.envTempC) / (a.envTempC - b.envTempC)
        break
      }
    }
  }

  const targetTopM =
    scenario.liftMode === 'forced' ? scenario.liftHeightKm * 1000 : stability.naturalTopM

  return {
    scenario,
    env,
    levels,
    surfaceRh,
    parcelStartTempC,
    lclM,
    lclBolton: lclBolton(parcelStartTempC, scenario.dewPointC, scenario.pressureHpa),
    lclRuleM: lclRuleOfThumbM(parcelStartTempC, scenario.dewPointC),
    freezingLevelM,
    tropopauseM: scenario.tropopauseKm * 1000,
    stability,
    targetTopM,
  }
}

/** Parcel and environment state at an arbitrary height. */
export function parcelAt(model: ModelResult, zM: number): ParcelLevel {
  return sampleLevels(model.levels, zM)
}

/** Cloud produced by a parcel that currently reaches `parcelTopM`. */
export function cloudAt(model: ModelResult, parcelTopM: number): CloudDiagnosis {
  return diagnoseCloud({
    levels: model.levels,
    env: model.env,
    lclM: model.lclM,
    parcelTopM,
    tropopauseM: model.tropopauseM,
  })
}
