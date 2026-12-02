/**
 * Challenges: every level is a sequence of CHALLENGES_PER_LEVEL challenges,
 * taken one at a time and in order. A challenge may bring a fresh situation
 * (`setup`) — a new air mass, a different day, a broken recipe — which is laid
 * over the level's starting state when the learner presses "Start". Until then
 * it is not checked, so nothing the learner did in the previous challenge can
 * complete it by accident. Challenges without a setup carry on from wherever
 * the learner left the controls.
 *
 * These helpers are shared by the cloud levels, the wind levels and the tests.
 */

export const CHALLENGES_PER_LEVEL = 5

export interface ChallengeLike {
  /** A fresh situation applied over the level's starting state. */
  setup?: object
  /** A question challenge, answered by choosing rather than checked by the model. */
  ask?: unknown
}

/** The challenge being worked on: the first one not done yet, or -1 once all are done. */
export function currentChallenge(done: boolean[], count: number): number {
  for (let i = 0; i < count; i++) if (!done[i]) return i
  return -1
}

/** Does this challenge still need its fresh situation to be set up before it can be attempted? */
export function awaitingSetup(goals: ChallengeLike[], index: number, started: number): boolean {
  return index >= 0 && goals[index]?.setup !== undefined && started !== index
}

/** Mark challenge `index` done (it stays done). */
export function markChallenge(done: boolean[], index: number, count: number): boolean[] {
  return Array.from({ length: count }, (_, i) => i === index || done[i] === true)
}

/**
 * The state challenge `index` starts from: the level's start, overlaid with the
 * setup of the latest challenge at or before it that has one.
 */
export function challengeStart<S extends object>(start: S, goals: Array<{ setup?: Partial<S> }>, index: number): S {
  for (let i = index; i >= 0; i--) {
    const setup = goals[i]?.setup
    if (setup) return { ...start, ...setup }
  }
  return start
}
