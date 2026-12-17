import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../i18n'

const WIDTH = 260
const MARGIN = 8

/**
 * A small "?" that reveals an explanation on hover, focus or tap.
 *
 * The bubble is rendered at the top level of the page with fixed positioning,
 * so it can never be clipped by a scrolling panel, and it is nudged to stay
 * inside the window.
 */
export function InfoTip({ text }: { text: string; align?: 'left' | 'right' }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  const place = useCallback(() => {
    const b = button.current
    if (!b) return
    const r = b.getBoundingClientRect()
    const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN)
    const height = bubble.current?.offsetHeight ?? 80
    const left = Math.max(MARGIN, Math.min(window.innerWidth - width - MARGIN, r.left + r.width / 2 - width / 2))
    // Below the button if there is room, otherwise above it.
    const below = r.bottom + 6
    const top = below + height + MARGIN <= window.innerHeight ? below : Math.max(MARGIN, r.top - height - 6)
    setPos({ left, top })
  }, [])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place, text])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span className="inline-flex">
      <button
        ref={button}
        type="button"
        aria-describedby={open ? id : undefined}
        aria-label={L('What is this?', '¿Qué es esto?')}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-slate-400 text-[11px] font-bold leading-none text-slate-200 hover:border-sky-300 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-300"
      >
        ?
      </button>
      {open &&
        createPortal(
          <span
            ref={bubble}
            id={id}
            role="tooltip"
            style={{ position: 'fixed', left: pos?.left ?? 0, top: pos?.top ?? 0, width: Math.min(WIDTH, window.innerWidth - 2 * MARGIN), visibility: pos ? 'visible' : 'hidden' }}
            className="pointer-events-none z-[100] rounded-lg border border-sky-400/60 bg-ink-950 p-3 text-[13px] font-normal normal-case leading-snug tracking-normal text-slate-100 shadow-2xl"
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  )
}
