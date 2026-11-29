import { useState } from 'react'
import { Confetti } from './Confetti'
import type { Quiz } from '../learn/levels'
import type { UnitSystem, WindUnit } from '../ui/format'

/** What the panel needs from a level, whichever track it belongs to. */
export interface LevelCard {
  id: string
  title: string
  concept: string
  intro: string[]
  goals: Array<{
    id: string
    text: (u: UnitSystem, w: WindUnit) => string
    ask?: { options: string[]; correct: number; because: string }
  }>
  debrief: string
  skyTip: string
  quiz: Quiz
}

interface Props {
  level: LevelCard
  index: number
  total: number
  goalsDone: boolean[]
  units: UnitSystem
  windUnit?: WindUnit
  /** Called when a question goal is answered correctly. */
  onAnswer?: (goalIndex: number) => void
  /** Label for the button shown after the final level of a track. */
  finishLabel?: string
  hasNext: boolean
  onNext: () => void
  onRestart: () => void
  onOpenLab: () => void
}

/** The mission card for one level: the idea, the goals, and the debrief. */
export function LevelPanel({ level, index, total, goalsDone, units, windUnit = 'kt', onAnswer, finishLabel, hasNext, onNext, onRestart, onOpenLab }: Props) {
  const [answer, setAnswer] = useState<number | null>(null)
  const [wrong, setWrong] = useState<Record<string, number>>({})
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
                  key={done ? 'done' : 'todo'}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold ${done ? 'anim-pop ' : ''}${done ? 'border-emerald-400 bg-emerald-500 text-ink-950' : current ? 'border-sky-300 text-sky-200' : 'border-slate-500 text-slate-400'}`}
                >
                  {done ? '✓' : i + 1}
                </span>
                <span className={`min-w-0 flex-1 ${done ? 'text-slate-400' : current ? 'font-medium text-white' : 'text-slate-300'}`}>
                  {g.text(units, windUnit)}
                  <span className="sr-only">{done ? ' (done)' : ''}</span>
                  {g.ask && (current || done) && (
                    <span className="mt-2 block space-y-1.5 font-normal">
                      {!done && <span className="block text-[12px] font-semibold uppercase tracking-wide text-sky-300">What happens next?</span>}
                      {g.ask.options.map((opt, k) => {
                        const isWrong = wrong[g.id] === k && !done
                        const isRight = done && k === g.ask!.correct
                        return (
                          <button
                            key={k} type="button" disabled={done}
                            onClick={() => (k === g.ask!.correct ? onAnswer?.(i) : setWrong((w) => ({ ...w, [g.id]: k })))}
                            className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[13px] text-slate-100 ${isRight ? 'border-emerald-400 bg-emerald-500/20' : isWrong ? 'border-rose-400 bg-rose-500/15' : done ? 'border-ink-600 opacity-60' : 'border-ink-600 hover:bg-ink-700'}`}
                          >
                            {isRight ? '✓ ' : isWrong ? '✗ ' : ''}{opt}
                          </button>
                        )
                      })}
                      {!done && wrong[g.id] !== undefined && <span className="block text-[13px] text-rose-200">Not that one — look at the barometer, the wind and the sky again.</span>}
                      {done && <span className="block text-[13px] leading-snug text-slate-200">{g.ask.because}</span>}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      {complete && (
        <section className="anim-rise space-y-3 rounded-lg border border-emerald-400/60 bg-emerald-500/10 p-3">
          <Confetti />
          <div>
            <h3 className="text-[16px] font-bold text-emerald-200">★ Level complete</h3>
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
              {finishLabel ?? 'You finished every level — open the Free Lab →'}
            </button>
          )}
        </section>
      )}
    </div>
  )
}
