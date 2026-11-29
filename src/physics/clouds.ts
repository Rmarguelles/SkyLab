/**
 * Cloud diagnosis: turns model output (condensation level, cloud-top height,
 * buoyancy, temperatures, capping layers) into a named cloud form.
 *
 * STATUS: illustrative classification. The cloud base and top heights are
 * calculated by the physics engine; the *name* given to the result uses the
 * documented threshold rules below, which are teaching heuristics loosely
 * following WMO International Cloud Atlas height bands — they are not a
 * physical law.
 */
import type { Environment } from './atmosphere'
import type { ParcelLevel } from './parcel'
import { sampleLevels } from './parcel'

export type CloudType =
  | 'none'
  | 'fog'
  | 'stratus'
  | 'stratocumulus'
  | 'cumulus'
  | 'towering-cumulus'
  | 'cumulonimbus'
  | 'altostratus'
  | 'cirrostratus'
  | 'nimbostratus'

export interface CloudDiagnosis {
  type: CloudType
  name: string
  baseM: number
  topM: number
  depthM: number
  /** Is the cloud layer, on average, buoyant (convective) rather than forced? */
  convective: boolean
  /** Mean amount by which the parcel is warmer (virtual temperature) than its surroundings through the cloud, °C. */
  meanExcessC: number
  /** Is the cloud top held down by the temperature inversion? */
  cappedByInversion: boolean
  /** Is the top spreading out beneath the tropopause (anvil)? */
  anvil: boolean
  /** Environment temperature at cloud top, °C. */
  topTempC: number
  /** One-sentence reason for the classification. */
  reason: string
}

export const CLOUD_NAMES: Record<CloudType, string> = {
  none: 'No cloud',
  fog: 'Fog',
  stratus: 'Stratus',
  stratocumulus: 'Stratocumulus',
  cumulus: 'Cumulus',
  'towering-cumulus': 'Towering cumulus',
  cumulonimbus: 'Cumulonimbus',
  altostratus: 'Altostratus-like layer',
  cirrostratus: 'Cirrostratus-like layer',
  nimbostratus: 'Nimbostratus-like deep layer',
}

/** Thresholds used by the heuristic classifier (metres / °C). */
export const CLOUD_RULES = {
  fogBaseM: 60,
  shallowCumulusDepthM: 1500,
  stratocumulusMaxDepthM: 1200,
  stratocumulusMinEnvRh: 75,
  cumulonimbusMinDepthM: 5000,
  cumulonimbusTopTempC: -20,
  lowCloudBaseMaxM: 2000,
  midCloudBaseMaxM: 7000,
  deepLayerDepthM: 2500,
  anvilBelowTropopauseM: 1500,
} as const

export interface CloudInputs {
  levels: ParcelLevel[]
  env: Environment
  /** Model LCL, m (null = parcel never saturates). */
  lclM: number | null
  /** Highest level the parcel currently occupies, m. */
  parcelTopM: number
  tropopauseM: number
}

export function diagnoseCloud(input: CloudInputs): CloudDiagnosis {
  const { levels, env, lclM, parcelTopM, tropopauseM } = input
  const none = (reason: string): CloudDiagnosis => ({
    type: 'none',
    name: CLOUD_NAMES.none,
    baseM: lclM ?? 0,
    topM: lclM ?? 0,
    depthM: 0,
    convective: false,
    meanExcessC: 0,
    cappedByInversion: false,
    anvil: false,
    topTempC: env.temperatureC(parcelTopM),
    reason,
  })
  if (lclM === null) return none('The parcel never reaches saturation in this atmosphere.')

  const baseM = lclM
  const topM = parcelTopM
  const depthM = topM - baseM
  const surfaceSaturated = baseM < CLOUD_RULES.fogBaseM

  if (depthM <= 0 && !surfaceSaturated) {
    return none('The parcel is still below its lifting condensation level.')
  }

  // Mean buoyancy through the cloud layer decides convective vs layered.
  let sum = 0
  let sumExcess = 0
  let count = 0
  const step = Math.max(40, depthM / 40)
  for (let z = baseM; z <= topM + 1e-6; z += step) {
    const at = sampleLevels(levels, z)
    sum += at.buoyancy
    sumExcess += at.virtualExcessC
    count++
  }
  const meanBuoyancy = count > 0 ? sum / count : sampleLevels(levels, baseM).buoyancy
  const convective = depthM > 0 && meanBuoyancy > 0
  const meanExcessC = count > 0 ? sumExcess / count : sampleLevels(levels, baseM).virtualExcessC

  const inv = env.inversion
  const cappedByInversion =
    inv !== null && topM >= inv.baseM - 150 && topM <= inv.baseM + inv.thicknessM + 300
  const topTempC = env.temperatureC(topM)
  const make = (type: CloudType, reason: string, anvil = false): CloudDiagnosis => ({
    type,
    name: CLOUD_NAMES[type],
    baseM,
    topM: Math.max(topM, baseM),
    depthM: Math.max(depthM, 0),
    convective,
    meanExcessC,
    cappedByInversion,
    anvil,
    topTempC,
    reason,
  })

  if (surfaceSaturated && depthM < 400 && !convective) {
    return make('fog', 'The air is saturated at the surface, so the cloud sits on the ground.')
  }

  if (convective) {
    // A capped cloud only spreads into a layer if the air around it is moist
    // enough that the detrained cloud does not simply evaporate.
    const envRhAtTop = env.relativeHumidity(Math.min(topM, inv ? inv.baseM : topM))
    if (
      cappedByInversion &&
      depthM <= CLOUD_RULES.stratocumulusMaxDepthM &&
      envRhAtTop >= CLOUD_RULES.stratocumulusMinEnvRh
    ) {
      return make(
        'stratocumulus',
        'Shallow buoyant cloud is trapped beneath the inversion in moist air and spreads into a lumpy layer.',
      )
    }
    if (depthM < CLOUD_RULES.shallowCumulusDepthM) {
      return make('cumulus', 'A shallow, buoyant cloud with a flat base at the condensation level.')
    }
    if (
      depthM >= CLOUD_RULES.cumulonimbusMinDepthM &&
      topTempC <= CLOUD_RULES.cumulonimbusTopTempC
    ) {
      const anvil = topM >= tropopauseM - CLOUD_RULES.anvilBelowTropopauseM
      return make(
        'cumulonimbus',
        anvil
          ? 'Deep buoyant cloud reaching the stable air near the tropopause, where it spreads into an anvil.'
          : 'Deep buoyant cloud whose top is far colder than freezing, where ice can form.',
        anvil,
      )
    }
    return make('towering-cumulus', 'Buoyancy continues well above the cloud base, building a tall tower.')
  }

  // Not buoyant: the cloud exists only because the air is being lifted.
  if (baseM >= CLOUD_RULES.midCloudBaseMaxM) {
    return make('cirrostratus', 'Stable air lifted to saturation at high, very cold levels forms a thin layer.')
  }
  if (baseM >= CLOUD_RULES.lowCloudBaseMaxM) {
    return make('altostratus', 'Stable air lifted to saturation at middle levels forms a layer.')
  }
  if (depthM >= CLOUD_RULES.deepLayerDepthM) {
    return make('nimbostratus', 'Stable air forced upward through a deep layer forms thick layered cloud.')
  }
  return make('stratus', 'Stable air lifted to saturation spreads out as a flat, featureless layer.')
}
