import { useId } from 'react'

/** A small "?" that reveals an explanation on hover, focus or tap. */
export function InfoTip({ text, align = 'left' }: { text: string; align?: 'left' | 'right' }) {
  const id = useId()
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-describedby={id}
        aria-label="What is this?"
        className="flex h-4 w-4 items-center justify-center rounded-full border border-slate-500 text-[10px] font-semibold leading-none text-slate-300 hover:border-sky-300 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-300"
      >
        ?
      </button>
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none invisible absolute top-full z-30 mt-1.5 w-60 rounded-md border border-ink-600 bg-ink-950 p-2.5 text-xs font-normal normal-case leading-snug tracking-normal text-slate-200 opacity-0 shadow-xl transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${align === 'right' ? 'right-0' : 'left-0'}`}
      >
        {text}
      </span>
    </span>
  )
}
