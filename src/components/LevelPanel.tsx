import { useState } from 'react'
import type { Level } from '../learn/levels'
import type { UnitSystem } from '../ui/format'

interface Props {
  level: Level
  index: number
  total: number
  goalsDone: boolean[]
  units: UnitSystem
  hasNext: boolean
  onNext: () => void
  onRestart: () => void
  onOpenLab: () => void
}

/** The mission card for one level: the idea, the goals, and the debrief. */
export function LevelPanel({ level, index, total, goalsDone, units, hasNext, onNext, onRestart, onOpenLab }: Props) {
  const [answer, setAnswer] = useState<number | null>(null)
  const complete = level.goals.every((_, i) => goalsDone[i])
  const nextGoal = level.goals.findIndex((_, i) => !goalsDone[i])
  const quiz = level.quiz

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Level {index + 1} of {total}</span>
          <button type="button" onClick={onRestart} className="rounded border border-ink-600 px-2 py-0.5 text-[12px] text-slate-200 hover:bg-ink-700">Restart level</button>
        </div>
        <h2 className="mt-0.5 text-xl font-bold leading-tight text-white">{level.title}</h2>
        <p className="mt-1 text-[14px] font-medium leading-snug text-sky-100">{level.concept}</p>
      </div>

      <div className="space-y-2 text-[13.5px] leading-relaxed text-slate-200">
        {level.intro.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <section aria-live="polite" className="rounded-lg border border-ink-600 bg-ink-900 p-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Your mission</h3>
        <ol className="mt-1.5 space-y-2">
          {level.goals.map((g, i) => {
            const done = goalsDone[i] === true
            const current = i === nextGoal
            return (
              <li key={g.id} className="flex gap-2.5 text-[13.5px] leading-snug">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold ${done ? 'border-emerald-400 bg-emerald-500 text-ink-950' : current ? 'border-sky-300 text-sky-200' : 'border-slate-500 text-slate-400'}`}
                >
                  {done ? '✓' : i + 1}
                </span>
                <span className={done ? 'text-slate-400' : current ? 'font-medium text-white' : 'text-slate-300'}>
                  {g.text(units)}
                  <span className="sr-only">{done ? ' (done)' : ''}</span>
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      {complete && (
        <section className="space-y-3 rounded-lg border border-emerald-400/60 bg-emerald-500/10 p-3">
          <div>
            <h3 className="text-[15px] font-bold text-emerald-200">Level complete</h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-100">{level.debrief}</p>
          </div>
          <div className="rounded-md bg-ink-900/70 p-2.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-200">In the real sky</h4>
            <p className="mt-0.5 text-[13px] leading-snug text-slate-100">{level.skyTip}</p>
          </div>
          <fieldset>
            <legend className="text-[13.5px] font-semibold text-white">Quick check (optional): {quiz.question}</legend>
            <div className="mt-1.5 space-y-1.5">
              {quiz.options.map((opt, i) => {
                const chosen = answer === i
                const right = i === quiz.correct
                const tone = answer === null ? 'border-ink-600 hover:bg-ink-700' : chosen && right ? 'border-emerald-400 bg-emerald-500/20' : chosen ? 'border-rose-400 bg-rose-500/15' : right ? 'border-emerald-400/60' : 'border-ink-600 opacity-70'
                return (
                  <button
                    key={i} type="button" onClick={() => setAnswer(i)} aria-pressed={chosen}
                    className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[13px] text-slate-100 ${tone}`}
                  >
                    {answer !== null && right ? '✓ ' : chosen ? '✗ ' : ''}{opt}
                  </button>
                )
              })}
            </div>
            {answer !== null && (
              <p className="mt-1.5 text-[13px] leading-snug text-slate-100">
                <span className="font-semibold">{answer === quiz.correct ? 'Right. ' : 'Not quite. '}</span>
                {quiz.because}
              </p>
            )}
          </fieldset>
          {hasNext ? (
            <button type="button" onClick={onNext} className="w-full rounded-md bg-emerald-500 px-3 py-2 text-[14px] font-bold text-ink-950 hover:bg-emerald-400">
              Next level →
            </button>
          ) : (
            <button type="button" onClick={onOpenLab} className="w-full rounded-md bg-emerald-500 px-3 py-2 text-[14px] font-bold text-ink-950 hover:bg-emerald-400">
              You finished every level — open the Free Lab →
            </button>
          )}
        </section>
      )}
    </div>
  )
}
