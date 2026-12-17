// Interface language. The choice is read once at start-up, so text built when
// modules load (levels, presets, curriculum) is already in the right language.
// Switching reloads the page; progress and preferences survive in localStorage.
export type Lang = 'en' | 'es'

const KEY = 'skylab.lang'

function detect(): Lang {
  if (typeof window === 'undefined') return 'en'
  try {
    const h = window.location.hash
    if (h === '#es') return 'es'
    if (h === '#en') return 'en'
  } catch {
    // ignore
  }
  try {
    return window.localStorage.getItem(KEY) === 'es' ? 'es' : 'en'
  } catch {
    return 'en'
  }
}

export const lang: Lang = detect()

/** Pick the English or Spanish text for the current language. */
export const L = (en: string, es: string): string => (lang === 'es' ? es : en)

export function setLang(next: Lang): void {
  if (next === lang) return
  try {
    window.localStorage.setItem(KEY, next)
  } catch {
    // Storage can be unavailable; the hash below still carries the choice.
  }
  try {
    window.location.hash = next
  } catch {
    // ignore
  }
  window.location.reload()
}

if (typeof document !== 'undefined') document.documentElement.lang = lang
