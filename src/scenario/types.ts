/** A complete description of one experiment. Canonical units: °C, hPa, km, knots. */
export type MoistureMode = 'dewpoint' | 'rh'
export type LiftMode = 'forced' | 'buoyant'

export interface Scenario {
  /** Surface air temperature, °C. */
  tempC: number
  /** Surface dew point, °C (always ≤ tempC). */
  dewPointC: number
  /** Which moisture variable the user is adjusting; the other is derived. */
  moistureMode: MoistureMode
  /** Sea-level pressure, hPa. */
  pressureHpa: number
  /** Environmental lapse rate in the troposphere, °C/km. */
  lapseRate: number
  /** How high an external force lifts the parcel, km (forced mode). */
  liftHeightKm: number
  /** forced = lifted by something else; buoyant = rises only if lighter than its surroundings. */
  liftMode: LiftMode
  /** Surface wind (user-set, not calculated). */
  windSpeedKt: number
  windDirDeg: number

  // ---- Advanced ----
  /** Extra warmth of the parcel over the surrounding surface air from surface heating, °C. */
  heatingExcessC: number
  inversionEnabled: boolean
  inversionBaseKm: number
  inversionStrengthC: number
  /** Use the same lapse rate below the inversion as above it. */
  lowLevelLapseLinked: boolean
  /** Lapse rate below the inversion base when not linked, °C/km. */
  lowLevelLapse: number
  /** Environmental relative humidity at low (~1 km), middle (~4.5 km) and high (~10 km) levels, %. */
  rhLow: number
  rhMid: number
  rhHigh: number
  tropopauseKm: number
  /** Wind near 10 km (user-set, not calculated). */
  upperWindSpeedKt: number
  upperWindDirDeg: number
}

export interface SavedScenario {
  id: string
  name: string
  savedAt: string
  scenario: Scenario
}
