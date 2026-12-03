import { useId, useState } from 'react'
import { InfoTip } from './InfoTip'

interface Props {
  label: string
  tip: string
  /** Value in display units. */
  value: number
  min: number
  max: number
  step: number
  unit: string
  onChange: (value: number) => void
  disabled?: boolean
  /** Small note shown under the slider. */
  note?: string
  /** Decimal places shown in the number box. */
  digits?: number
}

/** A linked slider + number box for one parameter. */
export function SliderControl({ label, tip, value, min, max, step, unit, onChange, disabled, note, digits }: Props) {
  const id = useId()
  const places = digits ?? (step < 1 ? Math.max(1, Math.ceil(-Math.log10(step))) : 0)
  const shown = value.toFixed(places)
  // The typed text is kept only while the box has focus; otherwise the box shows the value.
  // (Copying the value into the draft from an effect made every slider step a second update,
  // and quick slider moves then tripped React's infinite-loop guard and stopped the animation.)
  const [draft, setDraft] = useState(shown)
  const [editing, setEditing] = useState(false)

  const commit = (text: string) => {
    const v = Number.parseFloat(text)
    if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)))
  }

  return (
    <div className={disabled ? 'opacity-60' : ''}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] text-slate-200">
          <label htmlFor={id}>{label}</label>
          <InfoTip text={tip} />
        </span>
        <span className="flex items-center gap-1">
          <input
            type="number"
            inputMode="decimal"
            aria-label={`${label} (${unit})`}
            className="w-16 rounded border border-ink-600 bg-ink-900 px-1.5 py-0.5 text-right text-[13px] tabular-nums text-white focus:border-sky-400 focus:outline-none disabled:cursor-not-allowed"
            value={editing ? draft : shown}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onFocus={() => {
              setDraft(shown)
              setEditing(true)
            }}
            onChange={(e) => {
              setDraft(e.target.value)
              commit(e.target.value)
            }}
            onBlur={() => setEditing(false)}
          />
          <span className="w-9 text-xs text-slate-400">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {note && <p className="-mt-0.5 text-[11px] leading-snug text-slate-400">{note}</p>}
    </div>
  )
}
