import { describe, expect, it } from 'vitest'
import { evaluateGoals, goalContext, LEVELS as BASE_LEVELS, say, type Goal, type Level } from '../../learn/levels'
import { ALL_CLOUD_LEVELS as LEVELS, CLOUD_TRACKS, hudFor } from '../../learn/curriculum'
import { CHALLENGES_PER_LEVEL, challengeStart } from '../../learn/challenges'
import { cloudAt, parcelAt, runModel } from '../model'
import { sanitizeScenario } from '../../scenario/constraints'
import type { Scenario } from '../../scenario/types'

/** Heights the animated parcel passes through on its way up: the goal is checked at each. */
const FRACTIONS = [0, 0.25, 0.5, 0.75, 1]

/** Is the challenge met anywhere along the parcel's climb in this scenario? */
function metDuringClimb(goal: Goal, scenario: Scenario): boolean[] {
  const model = runModel(scenario)
  return FRACTIONS.map((f) => goal.check(goalContext(scenario, f * model.targetTopM, model)))
}

/** The state a challenge starts from, and the state its worked solution leaves behind. */
const startOf = (level: Level, i: number): Scenario => sanitizeScenario(challengeStart(level.start, level.goals, i))
const solvedOf = (level: Level, i: number): Scenario => sanitizeScenario({ ...startOf(level, i), ...level.goals[i].demo })

describe('learning levels', () => {
  it('has unique ids', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length)
  })

  describe.each(LEVELS.map((l) => [l.title, l] as const))('%s', (_title, level) => {
    it(`has exactly ${CHALLENGES_PER_LEVEL} challenges with unique ids`, () => {
      expect(level.goals).toHaveLength(CHALLENGES_PER_LEVEL)
      expect(new Set(level.goals.map((g) => g.id)).size).toBe(CHALLENGES_PER_LEVEL)
    })

    it('starts from a valid scenario, and every fresh situation is valid too', () => {
      expect(sanitizeScenario(level.start)).toEqual(level.start)
      expect(level.goals[0].setup, 'the first challenge starts from the level itself').toBeUndefined()
      level.goals.forEach((goal, i) => {
        if (!goal.setup) return
        const s = { ...level.start, ...goal.setup }
        expect(sanitizeScenario(s), `setup of "${goal.id}"`).toEqual(s)
        // A challenge that changes the situation should be about it, not leave the learner to notice.
        expect(goal.text('metric').length, `text of "${goal.id}"`).toBeGreaterThan(30)
        expect(i).toBeGreaterThan(0)
      })
    })

    it('is not already complete at the start, even after pressing Play', () => {
      const top = runModel(level.start).targetTopM
      const atRest = evaluateGoals(level, level.start, 0)
      const played = evaluateGoals(level, level.start, top)
      expect(atRest.every(Boolean) || played.every(Boolean)).toBe(false)
      // The final goal should always require the learner to do something.
      expect(atRest[atRest.length - 1] && played[played.length - 1]).toBe(false)
    })

    it('has challenges the physics model can actually reach, each from its own starting point', () => {
      level.goals.forEach((goal, i) => {
        if (goal.ask) {
          expect(goal.ask.correct).toBeLessThan(goal.ask.options.length)
          return
        }
        const scenario = solvedOf(level, i)
        const top = runModel(scenario).targetTopM
        expect(goal.check(goalContext(scenario, top)), `challenge "${goal.id}"`).toBe(true)
      })
    })

    it('never hands out a challenge that is already done', () => {
      level.goals.forEach((goal, i) => {
        if (goal.ask || i === 0) return
        if (goal.setup) {
          // A fresh situation must need work at every point of the parcel's climb.
          expect(metDuringClimb(goal, startOf(level, i)).some(Boolean), `"${goal.id}" is met as soon as it starts`).toBe(false)
        } else {
          // Carrying on from the previous answer must still need something done (a change, or at least pressing Play).
          const met = metDuringClimb(goal, solvedOf(level, i - 1))
          expect(met[0] && met[met.length - 1], `"${goal.id}" is already met by the answer to the challenge before it`).toBe(false)
        }
      })
    })

    it('gives help: a hint for every challenge, and a recipe that the solution satisfies', () => {
      for (const goal of level.goals) if (!goal.ask) expect(goal.hints?.length ?? 0, `hint for "${goal.id}"`).toBeGreaterThan(0)
      if (!level.recipe) return
      const satisfied = (s: Scenario) => {
        const ctx = goalContext(s, runModel(s).targetTopM)
        return level.recipe!.every((item) => item.ok(ctx))
      }
      // Some challenge's solution must satisfy every line of the recipe…
      expect(level.goals.some((g, i) => !g.ask && satisfied(solvedOf(level, i))), 'a solution satisfies the whole recipe').toBe(true)
      // …and the level, and every fresh situation that shows the recipe, must leave something to do.
      expect(satisfied(level.start)).toBe(false)
      level.goals.forEach((goal, i) => {
        if (goal.setup && !goal.hideRecipe) expect(satisfied(startOf(level, i)), `recipe already complete for "${goal.id}"`).toBe(false)
      })
    })

    it('only frees controls the level does not already show', () => {
      for (const goal of level.goals) {
        for (const key of goal.controls ?? []) {
          expect(level.controls === 'all' || !level.controls.includes(key), `${goal.id}: ${key}`).toBe(true)
        }
      }
    })

    it('has a quiz with a valid answer', () => {
      expect(level.quiz.correct).toBeGreaterThanOrEqual(0)
      expect(level.quiz.correct).toBeLessThan(level.quiz.options.length)
    })
  })
})

describe('“Where the cloud begins” explains the cloud changing shape', () => {
  const level = LEVELS.find((l) => l.id === 'cloud-base')!
  /** The temperature–dew point gap (°C) at which the pushed-up cloud stops being buoyant and becomes a sheet. */
  const switchGap = (s: Scenario): number => {
    for (let gap = 0; gap <= 20; gap += 0.1) {
      const model = runModel({ ...s, dewPointC: s.tempC - gap })
      if (!cloudAt(model, model.targetTopM).convective) return gap
    }
    return Infinity
  }

  it('has a Why card', () => {
    expect(level.why?.answer.length).toBeGreaterThan(0)
  })

  it('switches at a smaller gap on the cool morning (about 2 °C) than the hot one (about 4 °C), as “Pushed, or floating?” says', () => {
    const hot = switchGap(level.start)
    const cool = switchGap(startOf(level, level.goals.findIndex((g) => g.id === 'gap')))
    expect(hot).toBeGreaterThan(3.5)
    expect(hot).toBeLessThan(5)
    expect(cool).toBeGreaterThan(1.5)
    expect(cool).toBeLessThan(3)
  })

  it('shows a puffy cloud with a small gap and a flat sheet with a big one', () => {
    const at = (dewPointC: number) => {
      const model = runModel({ ...level.start, dewPointC })
      return cloudAt(model, model.targetTopM).type
    }
    expect(['cumulus', 'towering-cumulus']).toContain(at(level.start.tempC - 2))
    expect(at(level.start.tempC - 12)).toBe('stratus')
    expect(at(level.start.tempC - 18)).toBe('altostratus')
  })
})

describe('“Pushed, or floating?” explains when a pushed parcel takes off', () => {
  const level = LEVELS.find((l) => l.id === 'push-or-float')!
  const pushed = (dewPointC: number) => runModel({ ...level.start, dewPointC, liftMode: 'forced', liftHeightKm: 16 })
  /** First height where the pushed parcel is warmer than the air around it (level of free convection), m. */
  const takeOff = (dewPointC: number): number | null => {
    const model = pushed(dewPointC)
    for (let z = model.lclM!; z <= 16000; z += 20) if (parcelAt(model, z).virtualExcessC > 0) return z
    return null
  }

  it('has a Why card, and the simple version in “Where the cloud begins” points to it', () => {
    expect(level.why?.answer.length).toBeGreaterThan(0)
    const simple = LEVELS.find((l) => l.id === 'cloud-base')!.why!
    expect(simple.answer.map((p) => say(p, 'us')).join(' ')).toContain('Pushed, or floating?')
  })

  it('uses this level’s surrounding air: cooling 6.5 °C per km (3.6 °F per 1,000 ft)', () => {
    expect(level.start.lapseRate).toBe(6.5)
    expect(level.start.tempC).toBe(30)
  })

  // Dew point °C → stated cloud base (m), how much colder the parcel is there (°C) and take-off height (m).
  it.each([
    [25, 640, 1.4, 1100],
    [22, 1010, 2.9, 2100],
    [18, 1510, 4.7, 3900],
  ])('dew point %i °C: base %i m, %f °C colder, takes off near %i m', (dp, base, behind, off) => {
    const model = pushed(dp)
    expect(Math.abs(model.lclM! - base)).toBeLessThan(60)
    expect(Math.abs(-parcelAt(model, model.lclM!).virtualExcessC - behind)).toBeLessThan(0.2)
    expect(Math.abs(takeOff(dp)! - off)).toBeLessThan(120)
  })

  it('never takes off with a dew point of 16 °C (61 °F) or drier, however high it is pushed', () => {
    for (const dp of [16, 14, 10]) expect(takeOff(dp)).toBeNull()
  })

  it('cools about 4–5 °C per km (2–3 °F per 1,000 ft) inside the cloud', () => {
    for (const dp of [25, 22, 18]) {
      const model = pushed(dp)
      for (const z of [model.lclM! + 100, takeOff(dp)!]) {
        const rate = parcelAt(model, z).lapseRateCPerKm
        expect(rate).toBeGreaterThan(3.6)
        expect(rate).toBeLessThan(5.6)
      }
    }
  })
})

describe('questions follow the unit setting', () => {
  // Hints and stories may give both units; a question is answered against the on-screen numbers,
  // so in °F · ft mode it must not ask in °C, kilometres or metres.
  const metricOnly = /°C|\bkm\b|kilomet|metre/
  it.each(LEVELS.map((l) => [l.title, l] as const))('%s', (_title, level) => {
    const quiz = level.quiz
    const texts = [say(quiz.question, 'us'), ...quiz.options.map((o) => say(o, 'us')), say(quiz.because, 'us')]
    for (const g of level.goals) {
      if (g.ask) texts.push(g.text('us'), ...g.ask.options.map((o) => say(o, 'us')), say(g.ask.because, 'us'))
    }
    if (level.why) texts.push(say(level.why.question, 'us'), ...level.why.answer.map((p) => say(p, 'us')))
    for (const t of texts) expect(t).not.toMatch(metricOnly)
  })

  it('gives the right in-cloud cooling rate in “The hidden heat”: about 4–5 °C per km (2.2–2.7 °F per 1,000 ft)', () => {
    const level = LEVELS.find((l) => l.id === 'hidden-heat')!
    const model = runModel({ ...level.start, liftHeightKm: 5 })
    const rate = parcelAt(model, 3000).lapseRateCPerKm
    expect(rate).toBeGreaterThanOrEqual(4)
    expect(rate).toBeLessThanOrEqual(5)
  })
})

describe('level 1 stays simple', () => {
  it('keeps the cloud small and capped however much heat is added, in every situation it offers', () => {
    const level = BASE_LEVELS[0]
    for (let i = 0; i < level.goals.length; i++) {
      for (const heat of [0.5, 1, 2, 3, 5]) {
        const model = runModel({ ...startOf(level, i), heatingExcessC: heat })
        expect(model.stability.naturalTopM).toBeLessThan(3200)
      }
    }
  })
})

import { challengeStart as windStart } from '../../learn/challenges'
import { computeWind, evaluateWindGoals, TOGETHER_LEVELS, WIND_LEVELS, type WindLevel, type WindState } from '../../learn/windLevels'

describe('wind and combined levels', () => {
  const all = [...WIND_LEVELS, ...TOGETHER_LEVELS]
  const wStart = (level: WindLevel, i: number): WindState => windStart(level.start, level.goals, i)
  const wSolved = (level: WindLevel, i: number): WindState => ({ ...wStart(level, i), ...level.goals[i].demo })

  it('has ids unique across every track', () => {
    const ids = [...LEVELS.map((l) => l.id), ...all.map((l) => l.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })
  describe.each(all.map((l) => [l.title, l] as const))('%s', (_title, level) => {
    it(`has exactly ${CHALLENGES_PER_LEVEL} challenges with unique ids`, () => {
      expect(level.goals).toHaveLength(CHALLENGES_PER_LEVEL)
      expect(new Set(level.goals.map((g) => g.id)).size).toBe(CHALLENGES_PER_LEVEL)
      expect(level.goals[0].setup).toBeUndefined()
    })
    it('is not already complete at the start', () => {
      const start = evaluateWindGoals(level, level.start)
      expect(start.every(Boolean)).toBe(false)
      expect(start[start.length - 1]).toBe(false)
    })
    it('has challenges the wind model can actually reach, each from its own starting point', () => {
      level.goals.forEach((goal, i) => {
        if (goal.ask) {
          expect(goal.ask.correct).toBeLessThan(goal.ask.options.length)
          return
        }
        expect(evaluateWindGoals(level, wSolved(level, i))[i], `challenge "${goal.id}"`).toBe(true)
      })
    })
    it('never hands out a challenge that is already done', () => {
      level.goals.forEach((goal, i) => {
        if (goal.ask || i === 0) return
        const from = goal.setup ? wStart(level, i) : wSolved(level, i - 1)
        expect(evaluateWindGoals(level, from)[i], `"${goal.id}" is met as soon as it starts`).toBe(false)
      })
    })
    it('offers a hint for every model-checked goal', () => {
      for (const goal of level.goals) if (!goal.ask) expect(goal.hints?.length ?? 0, goal.id).toBeGreaterThan(0)
    })
    it('only exposes controls that exist', () => {
      for (const key of level.controls) expect(key in level.start).toBe(true)
      for (const goal of level.goals) for (const key of Object.keys(goal.setup ?? {})) expect(key in level.start, `${goal.id}: ${key}`).toBe(true)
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
