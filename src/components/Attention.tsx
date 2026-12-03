/**
 * Points the learner at the explanation after they change something.
 *
 * Moving a slider changes the numbers and the story in the "What is happening,
 * and why" box, but a learner watching the slider can miss that. While a
 * control is being changed (and for a moment after), the box glows and shows a
 * "See what changed" tag. If the box is off screen, which it is on phones and
 * narrower windows where it sits below the picture, a floating button offers
 * to scroll to it.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/** How long the highlight stays after the last change, ms. */
const HOLD_MS = 3000

/** `flag()` lights the highlight; it fades HOLD_MS after the last call. Call it from event handlers. */
export function useAttention(): { active: boolean; flag: () => void } {
  const [active, setActive] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const flag = useCallback(() => {
    setActive(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setActive(false), HOLD_MS)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { active, flag }
}

/** Props for the box being pointed at: a glow while active (styled in index.css). */
export const attentionBox = (active: boolean) => ({
  'data-attention': active ? 'on' : 'off',
})

/** A small label beside the box heading. Always rendered, so showing it never moves the text. */
export function AttentionTag({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`shrink-0 rounded-full border border-sky-300/70 bg-sky-400/15 px-2 py-0.5 text-[11px] font-semibold text-sky-100 transition-opacity duration-300 ${active ? 'opacity-100' : 'opacity-0'}`}
    >
      See what changed
    </span>
  )
}

type Place = 'visible' | 'above' | 'below'

/** While active and the box is off screen, a floating button that scrolls to it. */
export function AttentionPointer({ target, active }: { target: RefObject<HTMLElement | null>; active: boolean }) {
  const [place, setPlace] = useState<Place>('visible')
  useEffect(() => {
    const el = target.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    // Counts as visible once its top 100 px or so are on screen.
    const io = new IntersectionObserver(
      ([entry]) => setPlace(entry.isIntersecting ? 'visible' : entry.boundingClientRect.top < 0 ? 'above' : 'below'),
      { rootMargin: '0px 0px -100px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [target])

  if (!active || place === 'visible') return null
  const go = () => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    target.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <button
      type="button"
      onClick={go}
      className="anim-rise fixed left-1/2 z-50 -translate-x-1/2 rounded-full border border-sky-200 bg-sky-500 px-4 py-2 text-[13.5px] font-bold text-ink-950 shadow-lg shadow-black/40 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}
    >
      {place === 'below' ? '↓' : '↑'} See what changed
    </button>
  )
}
