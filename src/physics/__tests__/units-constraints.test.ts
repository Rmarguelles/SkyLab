import { describe, expect, it } from 'vitest'
import { relativeHumidity } from '../moisture'
import {
  cToF, compassPoint, deltaCToF, fToC, ftToM, hPaToInHg, inHgToHPa, ktToMph, ktToMs, mToFt, mphToKt, msToKt,
} from '../units'
import {
  DEFAULT_SCENARIO, LIMITS, sanitizeScenario, setDewPoint, setRelativeHumidity, setTemperature,
} from '../../scenario/constraints'
import { PRESETS } from '../../scenario/presets'

describe('unit conversions', () => {
  it('converts temperature', () => {
    expect(cToF(0)).toBe(32)
    expect(cToF(100)).toBe(212)
    expect(cToF(-40)).toBe(-40)
    expect(fToC(98.6)).toBeCloseTo(37, 10)
    expect(deltaCToF(10)).toBe(18)
    expect(fToC(cToF(23.4))).toBeCloseTo(23.4, 10)
  })
  it('converts length', () => {
    expect(mToFt(1000)).toBeCloseTo(3280.84, 2)
    expect(ftToM(mToFt(1234))).toBeCloseTo(1234, 9)
  })
  it('converts pressure', () => {
    expect(hPaToInHg(1013.25)).toBeCloseTo(29.92, 2)
    expect(inHgToHPa(hPaToInHg(1000))).toBeCloseTo(1000, 9)
  })
  it('converts wind speed', () => {
    expect(ktToMph(10)).toBeCloseTo(11.51, 2)
    expect(ktToMs(10)).toBeCloseTo(5.144, 3)
    expect(msToKt(ktToMs(17))).toBeCloseTo(17, 9)
    expect(mphToKt(ktToMph(17))).toBeCloseTo(17, 9)
  })
  it('names compass points', () => {
    expect(compassPoint(0)).toBe('N')
    expect(compassPoint(135)).toBe('SE')
    expect(compassPoint(360)).toBe('N')
    expect(compassPoint(-90)).toBe('W')
  })
})

describe('temperature / dew point / humidity coupling', () => {
  const s = { ...DEFAULT_SCENARIO, tempC: 30, dewPointC: 20 }
  it('never lets the dew point exceed the temperature', () => {
    const r = setDewPoint(s, 45)
    expect(r.scenario.dewPointC).toBe(30)
    expect(r.saturated).toBe(true)
  })
  it('handles cooling below the dew point as saturation, not an impossible state', () => {
    const r = setTemperature({ ...s, moistureMode: 'dewpoint' }, 15)
    expect(r.saturated).toBe(true)
    expect(r.scenario.tempC).toBe(15)
    expect(r.scenario.dewPointC).toBe(15)
    expect(relativeHumidity(r.scenario.tempC, r.scenario.dewPointC)).toBeCloseTo(100, 8)
  })
  it('holds dew point and changes RH when temperature changes in dew-point mode', () => {
    const r = setTemperature({ ...s, moistureMode: 'dewpoint' }, 25)
    expect(r.scenario.dewPointC).toBe(20)
    expect(relativeHumidity(25, 20)).toBeGreaterThan(relativeHumidity(30, 20))
  })
  it('holds RH and recalculates dew point when temperature changes in RH mode', () => {
    const before = relativeHumidity(s.tempC, s.dewPointC)
    const r = setTemperature({ ...s, moistureMode: 'rh' }, 22)
    expect(relativeHumidity(r.scenario.tempC, r.scenario.dewPointC)).toBeCloseTo(before, 6)
    expect(r.scenario.dewPointC).toBeLessThan(20)
  })
  it('recalculates dew point from relative humidity', () => {
    const r = setRelativeHumidity(s, 50)
    expect(relativeHumidity(r.scenario.tempC, r.scenario.dewPointC)).toBeCloseTo(50, 6)
    expect(setRelativeHumidity(s, 100).scenario.dewPointC).toBeCloseTo(30, 6)
    expect(setRelativeHumidity(s, 250).scenario.dewPointC).toBeCloseTo(30, 6)
  })
  it('clamps temperature to its allowed range', () => {
    expect(setTemperature(s, 500).scenario.tempC).toBeCloseTo(fToC(110), 10)
    expect(setTemperature(s, -500).scenario.tempC).toBeCloseTo(fToC(20), 10)
  })
})

describe('scenario sanitising', () => {
  it('repairs out-of-range and malformed stored data', () => {
    const fixed = sanitizeScenario({
      tempC: 20, dewPointC: 35, pressureHpa: 5000, lapseRate: -3,
      liftMode: 'sideways' as never, tropopauseKm: Number.NaN,
    })
    expect(fixed.dewPointC).toBeLessThanOrEqual(fixed.tempC)
    expect(fixed.pressureHpa).toBe(LIMITS.pressureHpa.max)
    expect(fixed.lapseRate).toBe(0)
    expect(fixed.liftMode).toBe('forced')
    expect(fixed.tropopauseKm).toBe(DEFAULT_SCENARIO.tropopauseKm)
  })
  it('leaves every preset unchanged (presets are within limits)', () => {
    for (const p of PRESETS) expect(sanitizeScenario(p.scenario)).toEqual(p.scenario)
  })
})
