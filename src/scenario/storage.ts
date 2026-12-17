/** Saving and loading user experiments in the browser's local storage. */
import { sanitizeScenario } from './constraints'
import type { SavedScenario, Scenario } from './types'
import { L } from '../i18n'

const KEY = 'skylab.savedScenarios.v1'

export function loadSaved(): SavedScenario[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((x): x is SavedScenario => typeof x === 'object' && x !== null && 'scenario' in x)
      .map((x) => ({
        id: String(x.id),
        name: String(x.name),
        savedAt: String(x.savedAt),
        scenario: sanitizeScenario(x.scenario),
      }))
  } catch {
    return []
  }
}

function persist(list: SavedScenario[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Storage unavailable (private window, quota): saving is silently skipped.
  }
}

export function saveScenario(name: string, scenario: Scenario): SavedScenario[] {
  const entry: SavedScenario = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim() || L('Untitled experiment', 'Experimento sin nombre'),
    savedAt: new Date().toISOString(),
    scenario,
  }
  const list = [entry, ...loadSaved()]
  persist(list)
  return list
}

export function deleteSaved(id: string): SavedScenario[] {
  const list = loadSaved().filter((s) => s.id !== id)
  persist(list)
  return list
}
