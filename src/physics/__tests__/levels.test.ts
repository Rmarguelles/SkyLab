import { describe, expect, it } from 'vitest'
import { evaluateGoals, goalContext, LEVELS as BASE_LEVELS } from '../../learn/levels'
import { ALL_CLOUD_LEVELS as LEVELS, CLOUD_TRACKS, hudFor } from '../../learn/curriculum'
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
        if (goal.ask) {
          expect(goal.ask.correct).toBeLessThan(goal.ask.options.length)
          return
        }
        const scenario = sanitizeScenario({ ...level.start, ...goal.demo })
        const top = runModel(scenario).targetTopM
        expect(evaluateGoals(level, scenario, top)[i], `goal "${goal.id}"`).toBe(true)
      })
    })

    it('gives help: a hint for every goal, and a recipe that the solution satisfies', () => {
      for (const goal of level.goals) if (!goal.ask) expect(goal.hints?.length ?? 0, `hint for "${goal.id}"`).toBeGreaterThan(0)
      if (!level.recipe) return
      // Some goal's solution must satisfy every line of the recipe.
      const satisfied = level.goals.some((goal) => {
        const scenario = sanitizeScenario({ ...level.start, ...goal.demo })
        const ctx = goalContext(scenario, runModel(scenario).targetTopM)
        return level.recipe!.every((item) => item.ok(ctx))
      })
      expect(satisfied, 'a solution satisfies the whole recipe').toBe(true)
      // …and the starting state must leave something to do.
      const startCtx = goalContext(level.start, runModel(level.start).targetTopM)
      expect(level.recipe.every((item) => item.ok(startCtx))).toBe(false)
    })

    it('has a quiz with a valid answer', () => {
      expect(level.quiz.correct).toBeGreaterThanOrEqual(0)
      expect(level.quiz.correct).toBeLessThan(level.quiz.options.length)
    })
  })
})

describe('level 1 stays simple', () => {
  it('keeps the cloud small and capped however much heat is added', () => {
    const level = BASE_LEVELS[0]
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
    it('offers a hint for every model-checked goal', () => {
      for (const goal of level.goals) if (!goal.ask) expect(goal.hints?.length ?? 0, goal.id).toBeGreaterThan(0)
    })
    it('only exposes controls that exist', () => {
      for (const key of level.controls) expect(key in level.start).toBe(true)
      expect(computeWind(level.start, level.scene).state).toBe(level.start)
    })
  })
})

describe('curriculum structure', () => {
  it('starts with almost nothing on screen and only ever adds to it', () => {
    expect(hudFor(LEVELS[0].id).size).toBe(0)
    let previous = 0
    for (const level of LEVELS) {
      const size = hudFor(level.id).size
      expect(size).toBeGreaterThanOrEqual(previous)
      previous = size
    }
  })
  it('awards something for every level', () => {
    for (const level of LEVELS) expect(level.unlock, level.id).toBeDefined()
  })
  it('introduces at most a few controls per early level', () => {
    for (const level of CLOUD_TRACKS[0].levels) expect(level.controls === 'all' ? 99 : level.controls.length).toBeLessThanOrEqual(2)
  })
})
