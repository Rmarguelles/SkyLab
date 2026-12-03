/**
 * Highlighting the numbers a control changes.
 *
 * While the learner adjusts a control, the explanation is compared with how it
 * read just before they started on that control (at the same parcel height, so
 * the parcel's own climb does not count). Read-outs and the numbers inside
 * sentences that differ are marked, so the learner can see what that control
 * is connected to.
 */
import type { ReactNode } from 'react'

/** A highlighted read-out value. */
export const HOT_VALUE = 'rounded bg-amber-300/20 px-1.5 text-amber-100 ring-1 ring-amber-300/60'
/** The label beside a highlighted read-out. */
export const HOT_LABEL = 'text-amber-100'

// A number, with its unit when one follows (°F, ft, hPa, %…).
const NUMBER = /[−+-]?\d[\d,]*(?:\.\d+)?(?:\s?(?:°F\/1000 ft|°C\/km|°F|°C|hPa|inHg|g\/kg|J\/kg|ft|km|m|%|kt|mph|m\/s|nm)(?![A-Za-z]))?/g

export interface Part {
  text: string
  number: boolean
  /** A number that differs from the earlier text. */
  changed: boolean
}

/**
 * Splits `text` into numbers and words, marking the numbers that differ from
 * `was`. When the wording itself has changed (or the sentence is new, `was` null),
 * every number in it counts as changed, because the control changed the sentence.
 */
export function markChanges(text: string, was: string | null): Part[] {
  const split = (t: string): Array<{ text: string; number: boolean }> => {
    const parts: Array<{ text: string; number: boolean }> = []
    let last = 0
    for (const m of t.matchAll(NUMBER)) {
      if (m.index > last) parts.push({ text: t.slice(last, m.index), number: false })
      parts.push({ text: m[0], number: true })
      last = m.index + m[0].length
    }
    if (last < t.length) parts.push({ text: t.slice(last), number: false })
    return parts
  }
  const now = split(text)
  const before = split(was ?? '')
  const sameShape =
    now.length === before.length && now.every((p, i) => p.number === before[i].number && (p.number || p.text === before[i].text))
  return now.map((p, i) => ({ ...p, changed: p.number && (!sameShape || p.text !== before[i].text) }))
}

/** A sentence with the numbers that differ from `was` highlighted. Without `was`, plain text. */
export function Figures({ text, was }: { text: string; was?: string | null }): ReactNode {
  if (was === undefined || was === text) return text
  return markChanges(text, was).map((p, i) =>
    p.changed ? (
      <mark key={i} className="rounded-sm bg-amber-300/25 px-0.5 font-semibold text-amber-100">{p.text}</mark>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  )
}
