/** Which levels the learner has completed, kept in local storage. */
import { ALL_CLOUD_LEVELS } from './curriculum'
import { TOGETHER_LEVELS, WIND_LEVELS } from './windLevels'

const KEY = 'skylab.progress.v1'

export interface Progress {
  completed: string[]
  /** Set when the learner chooses to open every level without completing them. */
  unlockAll: boolean
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>
      const ids = new Set([...ALL_CLOUD_LEVELS, ...WIND_LEVELS, ...TOGETHER_LEVELS].map((l) => l.id))
      return {
        completed: Array.isArray(p.completed) ? p.completed.filter((id) => typeof id === 'string' && ids.has(id)) : [],
        unlockAll: p.unlockAll === true,
      }
    }
  } catch {
    // fall through to a fresh start
  }
  return { completed: [], unlockAll: false }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Progress is a convenience; ignore storage failures.
  }
}

/** A level is open if it is the first of its track, already completed, or follows a completed one. */
export function isUnlocked(index: number, p: Progress, ids: string[]): boolean {
  if (p.unlockAll || index === 0) return true
  return p.completed.includes(ids[index]) || p.completed.includes(ids[index - 1])
}

/** The first level of a track not yet completed (or the last one if all are). */
export function nextLevelIndex(p: Progress, ids: string[]): number {
  const i = ids.findIndex((id) => !p.completed.includes(id))
  return i < 0 ? ids.length - 1 : i
}

export const countDone = (p: Progress, ids: string[]): number => ids.filter((id) => p.completed.includes(id)).length

export function markComplete(p: Progress, id: string): Progress {
  return p.completed.includes(id) ? p : { ...p, completed: [...p.completed, id] }
}
