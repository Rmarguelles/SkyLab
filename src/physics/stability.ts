/**
 * Stability analysis of a lifted parcel (classical "parcel theory").
 *
 * Buoyancy at each level is B = g·(Tv,parcel − Tv,env)/Tv,env. Integrating B
 * over height gives energy per unit mass:
 *   CAPE — the positive area between the level of free convection (LFC) and
 *          the equilibrium level (EL);
 *   CIN  — the negative area a parcel must be pushed through below the LFC.
 *
 * "Natural" (unassisted) ascent is found with an energy budget: a parcel that
 * starts buoyant gains kinetic energy ½w² = ∫B dz and keeps rising until that
 * budget is used up by a negatively buoyant layer. The natural top reported is
 * the last level of neutral buoyancy it reaches; the level where the energy
 * runs out is reported separately as an overshoot upper bound.
 *
 * Undiluted parcel theory badly overestimates how hard an updraft can punch
 * into stable air: mixing with drier surroundings (entrainment), drag,
 * pressure forces and the weight of condensed water all rob it of energy.
 * Observed updraft speeds are typically around half the parcel-theory value
 * w = √(2·CAPE), i.e. only about a quarter of the buoyant energy ends up as
 * kinetic energy. The energy budget therefore credits positive buoyancy with
 * UPDRAFT_ENERGY_EFFICIENCY (an empirical approximation, not a derived
 * quantity) while charging negative buoyancy in full.
 */
import type { ParcelLevel } from './parcel'

export interface StabilityAnalysis {
  /** Is the parcel lighter than its surroundings right at the surface? */
  buoyantAtSurface: boolean
  /** Lowest saturated level above which the parcel is buoyant, m (null if none). */
  lfcM: number | null
  /** Highest level at which the parcel stops being buoyant, m (null if no LFC). */
  elM: number | null
  /** Convective available potential energy, J/kg. */
  capeJKg: number
  /** Convective inhibition (≤ 0), J/kg, between the surface and the LFC. */
  cinJKg: number
  /** Height the parcel settles at when rising with no outside help, m. */
  naturalTopM: number
  /** Height at which the parcel's remaining kinetic energy is exhausted, m. */
  overshootTopM: number
}

/** Fraction of positive buoyant work that becomes kinetic energy (empirical). */
export const UPDRAFT_ENERGY_EFFICIENCY = 0.25

const EPS_B = 1e-5

/** Height of the zero crossing of buoyancy between two adjacent levels. */
function crossing(a: ParcelLevel, b: ParcelLevel): number {
  const d = a.buoyancy - b.buoyancy
  if (Math.abs(d) < 1e-12) return a.zM
  return a.zM + ((b.zM - a.zM) * a.buoyancy) / d
}

export function analyzeStability(levels: ParcelLevel[], lclM: number | null): StabilityAnalysis {
  const n = levels.length
  // A parcel counts as buoyant at the surface if it is lighter there, or if
  // the slightest upward nudge makes it lighter (absolute instability).
  const buoyantAtSurface = levels[0].buoyancy > EPS_B || levels[1].buoyancy > EPS_B

  // --- LFC / EL / CAPE / CIN (independent of whether the LFC is reachable) ---
  let lfcIndex = -1
  if (lclM !== null) {
    for (let i = 0; i < n; i++) {
      if (levels[i].zM >= lclM && levels[i].buoyancy > EPS_B) {
        lfcIndex = i
        break
      }
    }
  }
  let lfcM: number | null = null
  let elM: number | null = null
  let cape = 0
  let cin = 0
  if (lfcIndex >= 0) {
    const prev = lfcIndex > 0 ? levels[lfcIndex - 1] : null
    const lcl = lclM ?? 0
    lfcM = prev && prev.buoyancy <= 0 ? Math.max(crossing(prev, levels[lfcIndex]), lcl) : lcl
    let elIndex = lfcIndex
    for (let i = n - 1; i > lfcIndex; i--) {
      if (levels[i].buoyancy > EPS_B) {
        elIndex = i
        break
      }
    }
    elM = elIndex < n - 1 ? crossing(levels[elIndex], levels[elIndex + 1]) : levels[elIndex].zM
    for (let i = 0; i < elIndex; i++) {
      const a = levels[i]
      const b = levels[i + 1]
      const area = 0.5 * (a.buoyancy + b.buoyancy) * (b.zM - a.zM)
      if (i >= lfcIndex) cape += Math.max(area, 0)
      else cin += Math.min(area, 0)
    }
  }

  // --- Natural ascent by energy budget ---
  let naturalTopM = 0
  let overshootTopM = 0
  if (buoyantAtSurface) {
    let kinetic = 0
    let lastNeutral = 0
    let reachedTop = true
    for (let i = 0; i < n - 1; i++) {
      const a = levels[i]
      const b = levels[i + 1]
      if (a.buoyancy > 0 && b.buoyancy <= 0) lastNeutral = crossing(a, b)
      const work = 0.5 * (a.buoyancy + b.buoyancy) * (b.zM - a.zM)
      kinetic += work > 0 ? work * UPDRAFT_ENERGY_EFFICIENCY : work
      if (kinetic <= 0 && b.buoyancy <= 0) {
        overshootTopM = b.zM
        reachedTop = false
        break
      }
    }
    if (reachedTop) {
      overshootTopM = levels[n - 1].zM
      lastNeutral = levels[n - 1].zM
    }
    naturalTopM = lastNeutral
  }

  return { buoyantAtSurface, lfcM, elM, capeJKg: cape, cinJKg: cin, naturalTopM, overshootTopM }
}
