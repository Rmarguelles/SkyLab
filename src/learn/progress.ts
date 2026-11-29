/** Which levels the learner has completed, kept in local storage. */
import { LEVELS } from './levels'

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
      const ids = new Set(LEVELS.map((l) => l.id))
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

/** A level is open if it is the first, already completed, or follows a completed one. */
export function isUnlocked(index: number, p: Progress): boolean {
  if (p.unlockAll || index === 0) return true
  return p.completed.includes(LEVELS[index].id) || p.completed.includes(LEVELS[index - 1].id)
}

/** The first level not yet completed (or the last one if all are). */
export function nextLevelIndex(p: Progress): number {
  const i = LEVELS.findIndex((l) => !p.completed.includes(l.id))
  return i < 0 ? LEVELS.length - 1 : i
}
