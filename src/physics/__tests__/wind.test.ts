import { describe, expect, it } from 'vitest'
import {
  coastalBreeze, coldFrontState, frontPositionRelativeToObserver, coriolisParameter, densityCurrentSpeed, evaporativeCoolingC,
  GALVESTON_LATITUDE, lowBearingFromSurfaceWind, pressureWind, stormOutflow, wetBulbC,
} from '../wind'

const base = { dpHpa: 4, distanceKm: 500, lowBearingDeg: 0, latitudeDeg: GALVESTON_LATITUDE, surface: 'sea' as const }

describe('wind from pressure', () => {
  it('has no wind without a pressure difference', () => {
    expect(pressureWind({ ...base, dpHpa: 0 }).surface.speedKt).toBe(0)
  })
  it('strengthens with a bigger pressure difference and with closer isobars', () => {
    const w = pressureWind(base).surface.speedKt
    expect(pressureWind({ ...base, dpHpa: 8 }).surface.speedKt).toBeCloseTo(2 * w, 6)
    expect(pressureWind({ ...base, distanceKm: 250 }).surface.speedKt).toBeCloseTo(2 * w, 6)
  })
  it('matches the geostrophic wind formula', () => {
    // 4 hPa over 500 km at 29.3°N: PGF/f = (400/(1.2·5e5)) / 7.14e-5 ≈ 9.3 m/s ≈ 18 kt
    expect(coriolisParameter(GALVESTON_LATITUDE)).toBeCloseTo(7.14e-5, 6)
    expect(pressureWind(base).aloft.speedKt).toBeGreaterThan(17)
    expect(pressureWind(base).aloft.speedKt).toBeLessThan(19)
  })
  it('blows along the isobars aloft with low pressure on the left', () => {
    expect(pressureWind({ ...base, lowBearingDeg: 0 }).aloft.fromDeg).toBe(270) // low to the north → westerly
    expect(pressureWind({ ...base, lowBearingDeg: 270 }).aloft.fromDeg).toBe(180) // low to the west → southerly
  })
  it('is slower at the surface and angled toward low pressure, more so over land', () => {
    const sea = pressureWind(base)
    const land = pressureWind({ ...base, surface: 'land' })
    expect(sea.surface.speedKt).toBeLessThan(sea.aloft.speedKt)
    expect(land.surface.speedKt).toBeLessThan(sea.surface.speedKt)
    expect(sea.crossingAngleDeg).toBeGreaterThan(10)
    expect(sea.crossingAngleDeg).toBeLessThan(25)
    expect(land.crossingAngleDeg).toBeGreaterThan(sea.crossingAngleDeg)
    // Backed (turned anticlockwise) relative to the wind aloft.
    expect(sea.surface.fromDeg).toBeCloseTo(270 - sea.crossingAngleDeg, 6)
  })
  it('is faster for the same pressure pattern at lower latitude', () => {
    expect(pressureWind({ ...base, latitudeDeg: 15 }).aloft.speedKt).toBeGreaterThan(pressureWind({ ...base, latitudeDeg: 50 }).aloft.speedKt)
  })
  it('inverts with Buys Ballot’s law', () => {
    for (const bearing of [0, 75, 200, 330]) {
      const w = pressureWind({ ...base, lowBearingDeg: bearing })
      expect(lowBearingFromSurfaceWind(w.surface.fromDeg, 'sea', GALVESTON_LATITUDE)).toBeCloseTo(bearing, 6)
    }
  })
})

describe('sea and land breezes', () => {
  const b = { landTempC: 32, seaTempC: 27, gradientOnshoreKt: 0, dewPointC: 22 }
  it('has no breeze without a temperature difference', () => {
    const r = coastalBreeze({ ...b, landTempC: 27 })
    expect(r.thermalKt).toBe(0)
    expect(r.kind).toBe('none')
  })
  it('blows onshore when land is warmer and strengthens with the difference', () => {
    const r = coastalBreeze(b)
    expect(r.kind).toBe('sea-breeze')
    expect(r.thermalKt).toBeGreaterThan(8)
    expect(r.thermalKt).toBeLessThan(16)
    expect(coastalBreeze({ ...b, landTempC: 36 }).thermalKt).toBeGreaterThan(r.thermalKt)
    expect(r.pressureDiffHpa).toBeGreaterThan(0.5)
    expect(r.pressureDiffHpa).toBeLessThan(4)
  })
  it('blows offshore, more weakly, when land is cooler', () => {
    const night = coastalBreeze({ ...b, landTempC: 22 })
    expect(night.kind).toBe('land-breeze')
    expect(night.thermalKt).toBeLessThan(0)
    expect(Math.abs(night.thermalKt)).toBeLessThan(coastalBreeze(b).thermalKt)
  })
  it('is held off by a stronger opposing large-scale wind', () => {
    expect(coastalBreeze({ ...b, gradientOnshoreKt: -25 }).established).toBe(false)
    expect(coastalBreeze({ ...b, gradientOnshoreKt: -3 }).established).toBe(true)
    expect(coastalBreeze({ ...b, gradientOnshoreKt: 5 }).netKt).toBeGreaterThan(coastalBreeze(b).netKt)
  })
  it('makes a cloud line only when the air is moist enough', () => {
    expect(coastalBreeze({ ...b, dewPointC: 26 }).cloudLine).toBe(true)
    expect(coastalBreeze({ ...b, dewPointC: 10 }).cloudLine).toBe(false)
  })
})

describe('thunderstorm outflow', () => {
  it('follows the density-current formula', () => {
    expect(densityCurrentSpeed(0, 1000, 28, 0.7)).toBe(0)
    // 0.7·√(9.80665·1000·8/301.15) ≈ 11.3 m/s
    expect(densityCurrentSpeed(8, 1000, 28, 0.7)).toBeCloseTo(11.3, 1)
  })
  it('moves faster when the outflow is colder and arrives sooner from nearby', () => {
    const weak = stormOutflow({ coldPoolC: 4, distanceKm: 10, minutes: 0 })
    const strong = stormOutflow({ coldPoolC: 12, distanceKm: 10, minutes: 0 })
    expect(strong.speedKt).toBeGreaterThan(weak.speedKt)
    expect(strong.arrivalMin).toBeLessThan(weak.arrivalMin)
    expect(stormOutflow({ coldPoolC: 12, distanceKm: 5, minutes: 0 }).arrivalMin).toBeCloseTo(strong.arrivalMin / 2, 6)
  })
  it('reports arrival once enough time has passed', () => {
    const o = stormOutflow({ coldPoolC: 8, distanceKm: 10, minutes: 0 })
    expect(stormOutflow({ coldPoolC: 8, distanceKm: 10, minutes: o.arrivalMin - 1 }).arrived).toBe(false)
    expect(stormOutflow({ coldPoolC: 8, distanceKm: 10, minutes: o.arrivalMin + 1 }).arrived).toBe(true)
  })
  it('gets its cooling from evaporation, which is larger in drier air', () => {
    expect(wetBulbC(20, 20 - 9.3)).toBeGreaterThan(13) // Stull's worked example: 20 °C, 50 % → 13.7 °C
    expect(wetBulbC(20, 9.3)).toBeLessThan(14.5)
    expect(evaporativeCoolingC(35, 15)).toBeGreaterThan(evaporativeCoolingC(35, 28))
    expect(evaporativeCoolingC(30, 30)).toBeLessThan(0.6)
  })
})

describe('conceptual cold front', () => {
  it('has pressure fall to the front then rise', () => {
    expect(coldFrontState(-6, 2).pressureHpa).toBeGreaterThan(coldFrontState(0, 2).pressureHpa)
    expect(coldFrontState(6, 2).pressureHpa).toBeGreaterThan(coldFrontState(0, 2).pressureHpa)
  })
  it('shifts the wind from southerly to north-westerly and cools and dries the air', () => {
    const before = coldFrontState(-3, 2)
    const after = coldFrontState(3, 2)
    expect(before.wind.fromDeg).toBeGreaterThan(140)
    expect(before.wind.fromDeg).toBeLessThan(220)
    expect(after.wind.fromDeg).toBeGreaterThan(300)
    expect(after.tempC).toBeLessThan(before.tempC)
    expect(after.dewPointC).toBeLessThan(before.dewPointC)
    expect(after.dewPointC).toBeLessThanOrEqual(after.tempC)
  })
  it('is stronger for a stronger front', () => {
    expect(coldFrontState(0.2, 3).wind.speedKt).toBeGreaterThan(coldFrontState(0.2, 1).wind.speedKt)
    expect(coldFrontState(6, 3).tempC).toBeLessThan(coldFrontState(6, 1).tempC)
  })
})

describe('cold-front picture agrees with its read-outs', () => {
  it('puts the observer in the warm air before the front and the cold air after it', () => {
    for (const hours of [-10, -3.1, -0.5, 0.5, 2.6, 9]) {
      const frontHasPassed = frontPositionRelativeToObserver(hours) > 0
      const airHasChanged = coldFrontState(hours, 2).tempC < coldFrontState(-12, 2).tempC
      expect(frontHasPassed).toBe(airHasChanged)
      // North-westerly only once the front is past.
      const w = coldFrontState(hours, 2).wind.fromDeg
      expect(w >= 300 || w <= 30).toBe(frontHasPassed)
    }
  })
})
