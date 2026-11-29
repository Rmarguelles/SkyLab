import { describe, expect, it } from 'vitest'
import { buildEnvironment, type EnvironmentParams } from '../atmosphere'
import { DRY_ADIABATIC_LAPSE, KELVIN } from '../constants'
import {
  dewPointFromRelativeHumidity,
  dewPointFromVaporPressure,
  lclBolton,
  lclRuleOfThumbM,
  relativeHumidity,
  saturationMixingRatio,
  saturationVaporPressure,
} from '../moisture'
import {
  findLclM,
  liftProfile,
  moistAdiabaticLapseRate,
  moveParcel,
  sampleLevels,
  surfaceParcel,
} from '../parcel'
import { analyzeStability } from '../stability'
import { cloudAt, runModel } from '../model'
import { DEFAULT_SCENARIO } from '../../scenario/constraints'
import { PRESETS } from '../../scenario/presets'

const baseEnv: EnvironmentParams = {
  surfaceTempC: 30,
  seaLevelPressureHpa: 1013.25,
  lapseRateCPerKm: 6.5,
  tropopauseM: 11000,
  moisture: { surfaceRh: 60, lowRh: 60, midRh: 40, highRh: 30 },
}

describe('saturation vapor pressure (Magnus, Alduchov & Eskridge 1996)', () => {
  it('matches reference values', () => {
    expect(saturationVaporPressure(0)).toBeCloseTo(6.109, 2)
    expect(saturationVaporPressure(20)).toBeCloseTo(23.37, 0)
    expect(saturationVaporPressure(30)).toBeCloseTo(42.43, 0)
  })
  it('increases monotonically with temperature', () => {
    for (let t = -40; t < 50; t += 5) {
      expect(saturationVaporPressure(t + 5)).toBeGreaterThan(saturationVaporPressure(t))
    }
  })
  it('dew point inverts vapor pressure', () => {
    for (const t of [-30, -5, 0, 12.5, 28, 40]) {
      expect(dewPointFromVaporPressure(saturationVaporPressure(t))).toBeCloseTo(t, 8)
    }
  })
  it('stays finite outside its documented range', () => {
    expect(Number.isFinite(saturationVaporPressure(-150))).toBe(true)
    expect(Number.isFinite(saturationVaporPressure(200))).toBe(true)
  })
})

describe('relative humidity', () => {
  it('is 100 % when temperature equals dew point', () => {
    expect(relativeHumidity(18, 18)).toBeCloseTo(100, 10)
  })
  it('rises as temperature approaches the dew point at constant vapor content', () => {
    const dew = 15
    let previous = 0
    for (let t = 35; t >= 15; t -= 2) {
      const rh = relativeHumidity(t, dew)
      expect(rh).toBeGreaterThan(previous)
      previous = rh
    }
  })
  it('round-trips with dew point', () => {
    expect(relativeHumidity(25, dewPointFromRelativeHumidity(25, 55))).toBeCloseTo(55, 8)
  })
})

describe('hydrostatic pressure', () => {
  const env = buildEnvironment(baseEnv)
  it('decreases with altitude everywhere', () => {
    for (let z = 0; z < env.topM; z += 250) {
      expect(env.pressureHpa(z + 250)).toBeLessThan(env.pressureHpa(z))
    }
  })
  it('equals the sea-level pressure at the surface', () => {
    expect(env.pressureHpa(0)).toBeCloseTo(1013.25, 8)
  })
  it('reproduces the International Standard Atmosphere', () => {
    const isa = buildEnvironment({ ...baseEnv, surfaceTempC: 15 })
    expect(isa.pressureHpa(5000)).toBeCloseTo(540.5, 0)
    expect(isa.pressureHpa(11000)).toBeCloseTo(226.3, 0)
    expect(isa.temperatureC(11000)).toBeCloseTo(-56.5, 6)
  })
  it('scales with sea-level pressure and depends on the temperature profile', () => {
    const high = buildEnvironment({ ...baseEnv, seaLevelPressureHpa: 1040 })
    expect(high.pressureHpa(3000) / env.pressureHpa(3000)).toBeCloseTo(1040 / 1013.25, 6)
    // A colder column is denser, so pressure falls faster with height.
    const cold = buildEnvironment({ ...baseEnv, surfaceTempC: 0 })
    expect(cold.pressureHpa(5000)).toBeLessThan(env.pressureHpa(5000))
  })
  it('is continuous across layer boundaries', () => {
    const e = buildEnvironment({ ...baseEnv, inversion: { baseM: 1500, strengthC: 5, thicknessM: 300 } })
    for (const node of e.nodes) {
      expect(e.pressureHpa(node.zM + 0.01)).toBeCloseTo(e.pressureHpa(Math.max(0, node.zM - 0.01)), 1)
    }
  })
})

describe('atmospheric layers', () => {
  it('cools through the troposphere, then stops cooling and warms in the stratosphere', () => {
    const env = buildEnvironment(baseEnv)
    expect(env.temperatureC(5000)).toBeLessThan(env.temperatureC(1000))
    expect(env.temperatureC(13000)).toBeCloseTo(env.temperatureC(11000), 6)
    expect(env.temperatureC(25000)).toBeGreaterThan(env.temperatureC(16000))
  })
  it('respects an adjustable tropopause', () => {
    const low = buildEnvironment({ ...baseEnv, tropopauseM: 9000 })
    const high = buildEnvironment({ ...baseEnv, tropopauseM: 16000 })
    expect(low.temperatureC(12000)).toBeCloseTo(30 - 6.5 * 9, 6)
    expect(high.temperatureC(12000)).toBeCloseTo(30 - 6.5 * 12, 6)
  })
  it('builds an inversion that warms with height', () => {
    const env = buildEnvironment({ ...baseEnv, inversion: { baseM: 2000, strengthC: 4, thicknessM: 300 } })
    expect(env.temperatureC(2300) - env.temperatureC(2000)).toBeCloseTo(4, 6)
    expect(env.lapseRateCPerKm(2100)).toBeLessThan(0)
  })
  it('never cools below the documented floor', () => {
    const env = buildEnvironment({ ...baseEnv, surfaceTempC: -5, lapseRateCPerKm: 10, tropopauseM: 18000 })
    for (let z = 0; z <= env.topM; z += 500) expect(env.temperatureC(z)).toBeGreaterThanOrEqual(-90 - 1e-9)
  })
})

describe('adiabatic processes', () => {
  const env = buildEnvironment(baseEnv)
  it('cools unsaturated rising air at about 9.8 °C per km', () => {
    const start = surfaceParcel({ tempC: 30, dewPointC: 0 }, env)
    const up = moveParcel(start, 1000, env)
    const cooling = start.tempK - up.tempK
    expect(cooling).toBeGreaterThan(9.7)
    expect(cooling).toBeLessThan(9.9)
    expect(DRY_ADIABATIC_LAPSE * 1000).toBeCloseTo(9.77, 1)
  })
  it('warms unsaturated sinking air through compression', () => {
    const start = { zM: 2000, tempK: 10 + KELVIN, totalWater: 0.002 }
    const down = moveParcel(start, 0, env)
    expect(down.tempK).toBeGreaterThan(start.tempK)
    expect(down.tempK - start.tempK).toBeCloseTo(DRY_ADIABATIC_LAPSE * 2000, 6)
  })
  it('is reversible when cloud water is kept, but not after it rains out', () => {
    const start = surfaceParcel({ tempC: 28, dewPointC: 22 }, env)
    const roundTrip = moveParcel(moveParcel(start, 4000, env), 0, env)
    expect(roundTrip.tempK).toBeCloseTo(start.tempK, 1)
    const rained = moveParcel(moveParcel(start, 4000, env, { precipitate: true }), 0, env, { precipitate: true })
    // Latent heat stayed in the air but the water left: it arrives warmer and drier.
    expect(rained.tempK).toBeGreaterThan(start.tempK + 5)
    expect(rained.totalWater).toBeLessThan(start.totalWater)
  })
})

describe('latent heat and the moist adiabat', () => {
  it('gives a moist lapse rate below the dry rate', () => {
    expect(moistAdiabaticLapseRate(300, 1000)).toBeLessThan(DRY_ADIABATIC_LAPSE)
  })
  it('lies in the 4–7 °C/km range for warm, moist conditions', () => {
    const warm = moistAdiabaticLapseRate(25 + KELVIN, 1000) * 1000
    const cool = moistAdiabaticLapseRate(0 + KELVIN, 700) * 1000
    expect(warm).toBeGreaterThan(3.5)
    expect(warm).toBeLessThan(4.5)
    expect(cool).toBeGreaterThan(5)
    expect(cool).toBeLessThan(7)
  })
  it('is not a constant: it approaches the dry rate in very cold air', () => {
    const cold = moistAdiabaticLapseRate(-50 + KELVIN, 300)
    expect(cold).toBeGreaterThan(moistAdiabaticLapseRate(20 + KELVIN, 1000) * 1.8)
    expect(cold).toBeLessThan(DRY_ADIABATIC_LAPSE)
    expect(cold).toBeGreaterThan(DRY_ADIABATIC_LAPSE * 0.9)
  })
  it('slows the cooling of a saturated rising parcel compared with a dry one', () => {
    const env = buildEnvironment(baseEnv)
    const levels = liftProfile({ tempC: 30, dewPointC: 24 }, env)
    const at = sampleLevels(levels, 4000)
    expect(at.saturated).toBe(true)
    expect(at.tempC).toBeGreaterThan(at.dryParcelTempC + 5)
    expect(at.liquidGKg).toBeGreaterThan(0)
  })
})

describe('lifting condensation level', () => {
  const env = buildEnvironment(baseEnv)
  it('is lowered by raising the dew point at constant temperature', () => {
    let previous = Infinity
    for (const dew of [5, 10, 15, 20, 25, 29]) {
      const lcl = findLclM({ tempC: 30, dewPointC: dew }, env)!
      expect(lcl).toBeLessThan(previous)
      expect(lclBolton(30, dew, 1013.25).heightM).toBeLessThan(lclBolton(30, dew - 1, 1013.25).heightM)
      previous = lcl
    }
  })
  it('is at the surface when the air is already saturated', () => {
    expect(findLclM({ tempC: 18, dewPointC: 18 }, env)).toBe(0)
    expect(lclBolton(18, 18, 1013.25).heightM).toBeCloseTo(0, 6)
  })
  it('agrees between the model, Bolton (1980) and the 125 m/°C rule', () => {
    for (const [t, td] of [[30, 22], [25, 10], [12, 8], [35, 15]] as const) {
      const model = findLclM({ tempC: t, dewPointC: td }, env)!
      const bolton = lclBolton(t, td, 1013.25).heightM
      expect(Math.abs(model - bolton)).toBeLessThan(40)
      expect(Math.abs(lclRuleOfThumbM(t, td) - bolton) / bolton).toBeLessThan(0.05)
    }
  })
  it('is where the lifted parcel first reaches 100 % relative humidity', () => {
    const start = { tempC: 30, dewPointC: 20 }
    const lcl = findLclM(start, env)!
    const levels = liftProfile(start, env)
    expect(sampleLevels(levels, lcl - 100).rh).toBeLessThan(100)
    expect(sampleLevels(levels, lcl - 100).rh).toBeGreaterThan(90)
    expect(sampleLevels(levels, lcl + 60).rh).toBeCloseTo(100, 6)
  })
  it('lets the parcel dew point fall with pressure during unsaturated ascent', () => {
    const levels = liftProfile({ tempC: 30, dewPointC: 15 }, env)
    const drop = levels[0].dewPointC - sampleLevels(levels, 1000).dewPointC
    expect(drop).toBeGreaterThan(1.4)
    expect(drop).toBeLessThan(2.2)
  })
  it('conserves the vapor mixing ratio below cloud base', () => {
    const levels = liftProfile({ tempC: 30, dewPointC: 15 }, env)
    expect(sampleLevels(levels, 1000).vaporGKg).toBeCloseTo(levels[0].vaporGKg, 8)
    expect(levels[0].vaporGKg).toBeCloseTo(saturationMixingRatio(15, 1013.25) * 1000, 8)
  })
})

describe('stability and buoyancy', () => {
  const run = (lapse: number) => {
    // The parcel starts as a sample of the surface air, so they share humidity.
    const env = buildEnvironment({
      ...baseEnv,
      lapseRateCPerKm: lapse,
      moisture: { ...baseEnv.moisture, surfaceRh: relativeHumidity(30, 22) },
    })
    const start = { tempC: 30, dewPointC: 22 }
    const levels = liftProfile(start, env)
    return { levels, analysis: analyzeStability(levels, findLclM(start, env)) }
  }
  it('changes parcel buoyancy when the environmental lapse rate changes', () => {
    const stable = run(4)
    const unstable = run(8)
    const zs = 3000
    expect(sampleLevels(stable.levels, zs).buoyancy).toBeLessThan(0)
    expect(sampleLevels(unstable.levels, zs).buoyancy).toBeGreaterThan(0)
    expect(sampleLevels(stable.levels, zs).densityRatio).toBeGreaterThan(1)
    expect(sampleLevels(unstable.levels, zs).densityRatio).toBeLessThan(1)
    expect(unstable.analysis.capeJKg).toBeGreaterThan(stable.analysis.capeJKg)
    expect(stable.analysis.capeJKg).toBe(0)
  })
  it('gives no natural ascent for a parcel that is not buoyant at the surface', () => {
    expect(run(5).analysis.naturalTopM).toBe(0)
  })
  it('lets a strong inversion limit naturally buoyant ascent', () => {
    const common = {
      ...DEFAULT_SCENARIO,
      tempC: 32, dewPointC: 24, lapseRate: 6.5, liftMode: 'buoyant' as const,
      heatingExcessC: 2, lowLevelLapseLinked: false, lowLevelLapse: 9,
      inversionBaseKm: 2.5,
    }
    const open = runModel({ ...common, inversionEnabled: true, inversionStrengthC: 0.5 })
    const capped = runModel({ ...common, inversionEnabled: true, inversionStrengthC: 12 })
    expect(open.stability.naturalTopM).toBeGreaterThan(9000)
    expect(capped.stability.naturalTopM).toBeGreaterThan(2400)
    expect(capped.stability.naturalTopM).toBeLessThan(3000)
    // Forcing the parcel higher does not make it buoyant above the lid.
    expect(sampleLevels(capped.levels, 3200).buoyancy).toBeLessThan(0)
  })
  it('distinguishes forced lifting from natural ascent', () => {
    const forced = runModel({ ...DEFAULT_SCENARIO, lapseRate: 5, liftMode: 'forced', liftHeightKm: 6 })
    expect(forced.targetTopM).toBe(6000)
    expect(forced.stability.naturalTopM).toBe(0)
    expect(runModel({ ...forced.scenario, liftMode: 'buoyant' }).targetTopM).toBe(0)
  })
  it('makes the stratosphere a lid for deep convection', () => {
    const deep = runModel(PRESETS.find((p) => p.id === 'deep-convection')!.scenario)
    expect(deep.stability.naturalTopM).toBeGreaterThan(deep.tropopauseM - 2500)
    expect(deep.stability.naturalTopM).toBeLessThan(deep.tropopauseM + 2500)
  })
})

describe('preset scenarios produce the cloud they describe', () => {
  const cloudFor = (id: string) => {
    const model = runModel(PRESETS.find((p) => p.id === id)!.scenario)
    return cloudAt(model, model.targetTopM)
  }
  it.each([
    ['fair-weather-cumulus', 'cumulus'],
    ['stratocumulus', 'stratocumulus'],
    ['coastal-fog', 'fog'],
    ['towering-cumulus', 'towering-cumulus'],
    ['deep-convection', 'cumulonimbus'],
    ['strong-inversion', 'stratus'],
  ])('%s → %s', (id, type) => {
    expect(cloudFor(id).type).toBe(type)
  })
  it('gives the thunderstorm example an anvil and a sub-freezing top', () => {
    const c = cloudFor('deep-convection')
    expect(c.anvil).toBe(true)
    expect(c.topTempC).toBeLessThan(-40)
  })
  it('shows no cloud until the parcel passes its LCL', () => {
    const model = runModel(DEFAULT_SCENARIO)
    expect(cloudAt(model, model.lclM! - 200).type).toBe('none')
    expect(cloudAt(model, model.lclM! + 500).type).not.toBe('none')
  })
})
