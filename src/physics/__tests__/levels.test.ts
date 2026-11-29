import { describe, expect, it } from 'vitest'
import { evaluateGoals, LEVELS } from '../../learn/levels'
import { runModel } from '../model'
import { sanitizeScenario } from '../../scenario/constraints'

describe('learning levels', () => {
  it('has unique ids', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length)
  })

  describe.each(LEVELS.map((l) => [l.title, l] as const))('%s', (_title, level) => {
    it('starts from a valid scenario', () => {
      expect(sanitizeScenario(level.start)).toEqual(level.start)
    })

    it('is not already complete at the start, even after pressing Play', () => {
      const top = runModel(level.start).targetTopM
      const atRest = evaluateGoals(level, level.start, 0)
      const played = evaluateGoals(level, level.start, top)
      expect(atRest.every(Boolean) || played.every(Boolean)).toBe(false)
      // The final goal should always require the learner to do something.
      expect(atRest[atRest.length - 1] && played[played.length - 1]).toBe(false)
    })

    it('has goals the physics model can actually reach', () => {
      level.goals.forEach((goal, i) => {
        const scenario = sanitizeScenario({ ...level.start, ...goal.demo })
        const top = runModel(scenario).targetTopM
        expect(evaluateGoals(level, scenario, top)[i], `goal "${goal.id}"`).toBe(true)
      })
    })

    it('has a quiz with a valid answer', () => {
      expect(level.quiz.correct).toBeGreaterThanOrEqual(0)
      expect(level.quiz.correct).toBeLessThan(level.quiz.options.length)
    })
  })
})

describe('level 1 stays simple', () => {
  it('keeps the cloud small and capped however much heat is added', () => {
    const level = LEVELS[0]
    for (const heat of [0.5, 1, 2, 3, 5]) {
      const model = runModel({ ...level.start, heatingExcessC: heat })
      expect(model.stability.naturalTopM).toBeLessThan(3200)
    }
  })
})

import { computeWind, evaluateWindGoals, TOGETHER_LEVELS, WIND_LEVELS } from '../../learn/windLevels'

describe('wind and combined levels', () => {
  const all = [...WIND_LEVELS, ...TOGETHER_LEVELS]
  it('has ids unique across every track', () => {
    const ids = [...LEVELS.map((l) => l.id), ...all.map((l) => l.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })
  describe.each(all.map((l) => [l.title, l] as const))('%s', (_title, level) => {
    it('is not already complete at the start', () => {
      const start = evaluateWindGoals(level, level.start)
      expect(start.every(Boolean)).toBe(false)
      expect(start[start.length - 1]).toBe(false)
    })
    it('has goals the wind model can actually reach', () => {
      level.goals.forEach((goal, i) => {
        if (goal.ask) {
          expect(goal.ask.correct).toBeLessThan(goal.ask.options.length)
          return
        }
        expect(evaluateWindGoals(level, { ...level.start, ...goal.demo })[i], `goal "${goal.id}"`).toBe(true)
      })
    })
    it('only exposes controls that exist', () => {
      for (const key of level.controls) expect(key in level.start).toBe(true)
      expect(computeWind(level.start, level.scene).state).toBe(level.start)
    })
  })
})
