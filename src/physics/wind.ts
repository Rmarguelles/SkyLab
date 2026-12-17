/**
 * Wind physics for the Wind track. Pure functions, no UI.
 *
 * Unlike the cloud model (one vertical column), wind needs differences
 * BETWEEN places. Each scene here supplies exactly the horizontal difference
 * it needs and nothing more. What is derived and what is not:
 *
 *  - Pressure-gradient force, geostrophic wind .......... calculated
 *  - Surface wind with friction (Guldberg–Mohn balance) .. approximation
 *  - Sea/land-breeze and outflow speed (density current) . approximation
 *  - Depth of the breeze circulation, opposing-wind rule . heuristic
 *  - Cold-front sequence ................................. conceptual
 *
 * Sources: Holton & Hakim, "An Introduction to Dynamic Meteorology" (geostrophic
 * balance; Guldberg–Mohn friction); Simpson, "Sea Breeze and Local Winds" and
 * "Gravity Currents" (front speed ≈ k·√(g'·h)); Stull (2011), J. Appl. Meteor.
 * Climatol. 50, 2267–2269 (wet-bulb temperature); AMS Glossary (Buys Ballot's law).
 */
import { G, KELVIN, RD } from './constants'
import { relativeHumidity, lclBolton } from './moisture'
import { clamp, msToKt } from './units'
import { L } from '../i18n'

/** Earth's rotation rate, rad/s. */
export const EARTH_OMEGA = 7.2921e-5
/** Latitude of Galveston, Texas, degrees north. */
export const GALVESTON_LATITUDE = 29.3
/** Linear friction coefficients (1/s) for the Guldberg–Mohn surface balance. */
export const FRICTION = { sea: 2.0e-5, land: 4.5e-5 } as const
export type Surface = keyof typeof FRICTION

const norm360 = (d: number): number => ((d % 360) + 360) % 360

/** Coriolis parameter f = 2Ω·sin(latitude), 1/s. */
export function coriolisParameter(latitudeDeg: number): number {
  return 2 * EARTH_OMEGA * Math.sin((latitudeDeg * Math.PI) / 180)
}

/** Air density from the ideal gas law, kg/m³. */
export function density(pressureHpa: number, tempC: number): number {
  return (pressureHpa * 100) / (RD * (tempC + KELVIN))
}

/** Pressure-gradient acceleration (m/s²) for a pressure difference over a distance. */
export function pressureGradientAcceleration(dpHpa: number, distanceKm: number, rho = 1.2): number {
  return (Math.abs(dpHpa) * 100) / (rho * Math.max(distanceKm, 1) * 1000)
}

export interface PressureWindInput {
  /** Pressure difference between the high and the low, hPa. */
  dpHpa: number
  /** Distance over which that difference occurs, km. */
  distanceKm: number
  /** Compass bearing from the observer toward the LOW, degrees. */
  lowBearingDeg: number
  latitudeDeg: number
  surface: Surface
}

export interface WindVector {
  speedKt: number
  /** Direction the wind blows FROM, degrees (meteorological convention). */
  fromDeg: number
}

export interface PressureWindResult {
  /** Pressure-gradient acceleration, m/s². */
  pgf: number
  /** Wind above the friction layer: parallel to the isobars. */
  aloft: WindVector
  /** Wind at the surface: slower and angled toward low pressure. */
  surface: WindVector
  /** Angle the surface wind crosses the isobars toward low pressure, degrees. */
  crossingAngleDeg: number
  /** Surface speed ÷ speed aloft. */
  speedRatio: number
}

/**
 * Wind from a pressure pattern (Northern Hemisphere).
 *
 * Aloft, the pressure-gradient force is balanced by the Coriolis force
 * (geostrophic balance): V = PGF / f, blowing along the isobars with low
 * pressure on the left.
 *
 * At the surface a drag −k·V is added (Guldberg–Mohn). The steady balance is
 * V = PGF / √(f² + k²), turned toward low pressure by atan(k / f).
 */
export function pressureWind(input: PressureWindInput): PressureWindResult {
  const f = Math.abs(coriolisParameter(input.latitudeDeg))
  const k = FRICTION[input.surface]
  const pgf = pressureGradientAcceleration(input.dpHpa, input.distanceKm)
  const aloftMs = f > 1e-6 ? pgf / f : 0
  const surfaceMs = pgf / Math.sqrt(f * f + k * k)
  const crossing = (Math.atan2(k, f) * 180) / Math.PI
  // Back to the wind, low on the left: the wind blows FROM 90° left of the low's bearing.
  const aloftFrom = norm360(input.lowBearingDeg - 90)
  return {
    pgf,
    aloft: { speedKt: msToKt(aloftMs), fromDeg: aloftFrom },
    surface: { speedKt: msToKt(surfaceMs), fromDeg: norm360(aloftFrom - crossing) },
    crossingAngleDeg: crossing,
    speedRatio: aloftMs > 0 ? surfaceMs / aloftMs : 0,
  }
}

/** Buys Ballot's law: with the surface wind at your back, the bearing of the low. */
export function lowBearingFromSurfaceWind(windFromDeg: number, surface: Surface, latitudeDeg: number): number {
  const crossing = (Math.atan2(FRICTION[surface], Math.abs(coriolisParameter(latitudeDeg))) * 180) / Math.PI
  return norm360(windFromDeg + crossing + 90)
}

/**
 * Speed (m/s) of the leading edge of a shallow layer of denser (cooler) air
 * spreading under lighter air: U = k·√(g·h·ΔT/T). k ≈ 0.5 for a sea breeze
 * and ≈ 0.7 for thunderstorm outflow.
 */
export function densityCurrentSpeed(deltaTC: number, depthM: number, meanTempC: number, k: number): number {
  if (deltaTC <= 0 || depthM <= 0) return 0
  return k * Math.sqrt((G * depthM * deltaTC) / (meanTempC + KELVIN))
}

export interface BreezeInput {
  landTempC: number
  seaTempC: number
  /** Large-scale wind component along the onshore direction, kt (positive = onshore). */
  gradientOnshoreKt: number
  /** Dew point of the air over the land, °C (for the cloud line). */
  dewPointC: number
}

export interface BreezeResult {
  /** Land minus sea temperature, °C. */
  deltaTC: number
  kind: 'sea-breeze' | 'land-breeze' | 'none'
  /** Thermally driven breeze, kt (positive = onshore). */
  thermalKt: number
  /** Thermal breeze plus the large-scale wind, kt (positive = onshore). */
  netKt: number
  /** Does the thermal breeze actually establish itself at the coast? */
  established: boolean
  /** Depth of the circulation, m (heuristic). */
  depthM: number
  /** Surface pressure difference the heating produces, hPa (hydrostatic estimate). */
  pressureDiffHpa: number
  /** Cloud base of the air rising over the warm side, m. */
  cloudBaseM: number
  /** Does the rising branch reach its condensation level? */
  cloudLine: boolean
}

/** Heuristic depth of the thermally driven circulation, m. */
export function breezeDepthM(deltaTC: number): number {
  return deltaTC >= 0 ? clamp(300 + 120 * deltaTC, 300, 1500) : clamp(150 + 50 * -deltaTC, 150, 500)
}

/**
 * Sea and land breezes. The warmer surface heats the air above it; that air
 * expands, pressure at the surface falls slightly on the warm side, and cooler
 * air flows in underneath as a shallow density current.
 */
export function coastalBreeze(input: BreezeInput): BreezeResult {
  const deltaTC = input.landTempC - input.seaTempC
  const mean = (input.landTempC + input.seaTempC) / 2
  const depthM = breezeDepthM(deltaTC)
  const speed = msToKt(densityCurrentSpeed(Math.abs(deltaTC), depthM, mean, 0.5))
  const thermalKt = Math.abs(deltaTC) < 0.5 ? 0 : deltaTC > 0 ? speed : -speed
  const netKt = thermalKt + input.gradientOnshoreKt
  // Heuristic: an opposing large-scale wind stronger than the breeze holds it off the coast.
  const opposed = thermalKt !== 0 && Math.sign(input.gradientOnshoreKt) === -Math.sign(thermalKt)
  const established = thermalKt !== 0 && (!opposed || Math.abs(input.gradientOnshoreKt) < Math.abs(thermalKt))
  const kind = !established ? 'none' : thermalKt > 0 ? 'sea-breeze' : 'land-breeze'
  // Hydrostatic estimate: Δp ≈ ρ·g·H·ΔT/T.
  const pressureDiffHpa = (density(1015, mean) * G * depthM * Math.abs(deltaTC)) / (mean + KELVIN) / 100
  const cloudBaseM = lclBolton(input.landTempC, Math.min(input.dewPointC, input.landTempC), 1015).heightM
  return {
    deltaTC, kind, thermalKt, netKt, established, depthM, pressureDiffHpa, cloudBaseM,
    cloudLine: kind === 'sea-breeze' && depthM >= cloudBaseM,
  }
}

export interface OutflowInput {
  /** How much colder the rain-cooled air is than its surroundings, °C. */
  coldPoolC: number
  /** Distance from the storm to the observer, km. */
  distanceKm: number
  /** Minutes since the downdraft reached the surface. */
  minutes: number
  airTempC?: number
}

export interface OutflowResult {
  /** Speed of the gust front, kt. */
  speedKt: number
  /** Minutes for the gust front to reach the observer. */
  arrivalMin: number
  /** How far the gust front has travelled, km. */
  frontKm: number
  arrived: boolean
}

/** Depth of the cold outflow assumed by the model, m. */
export const OUTFLOW_DEPTH_M = 1000

/** Thunderstorm outflow as a density current spreading from the storm. */
export function stormOutflow(input: OutflowInput): OutflowResult {
  const ms = densityCurrentSpeed(input.coldPoolC, OUTFLOW_DEPTH_M, input.airTempC ?? 28, 0.7)
  const kmPerMin = (ms * 60) / 1000
  const arrivalMin = kmPerMin > 0 ? input.distanceKm / kmPerMin : Infinity
  return {
    speedKt: msToKt(ms),
    arrivalMin,
    frontKm: Math.min(input.distanceKm + 6, kmPerMin * input.minutes),
    arrived: input.minutes >= arrivalMin,
  }
}

/**
 * Wet-bulb temperature (°C) from temperature and relative humidity, Stull (2011).
 * Valid roughly for RH 5–99 % and T −20–50 °C at sea-level pressure.
 * It is the coldest that air can get by evaporating water into it.
 */
export function wetBulbC(tempC: number, dewPointC: number): number {
  const rh = clamp(relativeHumidity(tempC, Math.min(dewPointC, tempC)), 5, 99)
  return (
    tempC * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) +
    Math.atan(tempC + rh) -
    Math.atan(rh - 1.676331) +
    0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) -
    4.686035
  )
}

/** Upper bound on evaporative cooling of rain-filled air: T − Tw, °C. */
export function evaporativeCoolingC(tempC: number, dewPointC: number): number {
  return Math.max(0, tempC - wetBulbC(tempC, dewPointC))
}

export type FrontPhase = 'far-ahead' | 'approaching' | 'frontal-band' | 'just-behind' | 'well-behind'

export interface FrontState {
  phase: FrontPhase
  pressureHpa: number
  wind: WindVector
  tempC: number
  dewPointC: number
  sky: string
}

/**
 * CONCEPTUAL cold-front passage on the Texas coast: the typical ORDER of
 * changes, with illustrative magnitudes scaled by `strength` (1–3). It is not
 * computed from dynamics and is not a forecast of any real front.
 * `hours` is time relative to the front's arrival (negative = before).
 */
export function coldFrontState(hours: number, strength: number): FrontState {
  const s = clamp(strength, 1, 3)
  const t = clamp(hours, -12, 12)
  const pMin = 1014 - 3 * s
  const pressureHpa = t < 0 ? pMin + -t * 0.25 * s : pMin + t * 0.5 * s
  let wind: WindVector
  if (t < 0) {
    const f = (t + 12) / 12 // 0 → 1 approaching
    wind = { fromDeg: 150 + 60 * f, speedKt: 8 + 2 * s + f * (4 + 2 * s) }
  } else {
    const f = t / 12
    const gust = Math.exp(-t / 1.5) * (4 + 3 * s)
    wind = { fromDeg: norm360(315 + 55 * f), speedKt: 10 + 4 * s + gust - f * (3 + s) }
  }
  const cooled = t <= 0 ? 0 : Math.min(1, t / 4)
  const tempC = 25 - 4 * s * cooled
  const dewPointC = 21 - 5 * s * cooled
  let phase: FrontPhase
  let sky: string
  if (t < -8) { phase = 'far-ahead'; sky = L('Thin high cloud spreading in; fair-weather cumulus below', 'Nubes altas y delgadas que se extienden; cúmulos de buen tiempo abajo') }
  else if (t < -1.5) { phase = 'approaching'; sky = L('Cloud thickening and lowering; cumulus growing taller', 'Las nubes se espesan y bajan; los cúmulos crecen más altos') }
  else if (t < 0.5) { phase = 'frontal-band'; sky = L('Dark line of towering cumulus and thunderstorms; heavy showers', 'Línea oscura de cúmulos altísimos y tormentas eléctricas; chubascos fuertes') }
  else if (t < 4) { phase = 'just-behind'; sky = L('Rain ending; broken low cloud racing from the north-west', 'La lluvia termina; nubes bajas fragmentadas que corren desde el noroeste') }
  else { phase = 'well-behind'; sky = L('Clear, dry and sharply visible; a few flat cumulus', 'Despejado, seco y con gran visibilidad; algunos cúmulos planos') }
  return { phase, pressureHpa, wind, tempC, dewPointC, sky }
}

/**
 * Where the front is relative to the observer, in the direction it is moving
 * (positive = it has already passed and is moving away; negative = still
 * approaching). The picture and the read-outs both use this, so the observer
 * is drawn in the cold air exactly when the read-outs say the air has changed.
 */
export function frontPositionRelativeToObserver(hours: number, unitsPerHour = 1): number {
  return hours * unitsPerHour
}
