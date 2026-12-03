import { useEffect, useRef, useState } from 'react'
import { Confetti } from './Confetti'
import { say, type Quiz, type Unlock, type Why, type Words } from '../learn/levels'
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
    ask?: { options: Words[]; correct: number; because: Words }
    hints?: string[]
    /** A fresh situation the learner starts with a button. */
    setup?: object
  }>
  debrief: string
  skyTip: string
  quiz: Quiz
  unlock?: Unlock
  /** A question the learner is likely to ask while playing, and its answer. */
  why?: Why
}

interface Props {
  level: LevelCard
  index: number
  total: number
  goalsDone: boolean[]
  units: UnitSystem
  windUnit?: WindUnit
  /** Live checklist of what the cloud in this level needs. */
  recipe?: Array<{ label: string; ok: boolean; tip: string }>
  /** Called when a question goal is answered correctly. */
  onAnswer?: (goalIndex: number) => void
  /** Index of the challenge whose fresh situation has been started. */
  started?: number
  /** Set up (or reset) the fresh situation of a challenge. */
  onStartChallenge?: (goalIndex: number) => void
  /** Label for the button shown after the final level of a track. */
  finishLabel?: string
  hasNext: boolean
  onNext: () => void
  onRestart: () => void
  onOpenLab: () => void
}

/** The mission card for one level: the idea, the goals, and the debrief. */
export function LevelPanel({ level, index, total, goalsDone, units, windUnit = 'kt', recipe, onAnswer, started = 0, onStartChallenge, finishLabel, hasNext, onNext, onRestart, onOpenLab }: Props) {
  const [answer, setAnswer] = useState<number | null>(null)
  const [wrong, setWrong] = useState<Record<string, number>>({})
  const [hintsShown, setHintsShown] = useState<Record<string, number>>({})
  const firstMissing = recipe?.findIndex((r) => !r.ok) ?? -1
  // Long briefings fold away on recipe levels so the checklist and controls stay in reach.
  const [more, setMore] = useState(false)
  const foldIntro = recipe !== undefined && level.intro.length > 1
  const intro = foldIntro && !more ? level.intro.slice(0, 1) : level.intro
  const reward = useRef<HTMLElement>(null)
  const complete = level.goals.every((_, i) => goalsDone[i])
  const nextGoal = level.goals.findIndex((_, i) => !goalsDone[i])
  const doneCount = level.goals.filter((_, i) => goalsDone[i]).length
  const quiz = level.quiz
  // Bring the reward into view the moment the level is completed.
  useEffect(() => {
    if (complete) reward.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [complete])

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
        {intro.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {foldIntro && (
          <button type="button" onClick={() => setMore(!more)} className="text-[12.5px] font-medium text-sky-300 underline">
            {more ? 'Show less' : 'Read more'}
          </button>
        )}
      </div>

      <section aria-live="polite" className="rounded-lg border border-ink-600 bg-ink-900 p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Challenges</h3>
          <span className="text-[12px] tabular-nums text-slate-300">{doneCount} of {level.goals.length} done</span>
        </div>
        <div className="mt-1.5 flex gap-1" aria-hidden="true">
          {level.goals.map((g, i) => (
            <span key={g.id} className={`h-1.5 flex-1 rounded-full ${goalsDone[i] ? 'bg-emerald-400' : i === nextGoal ? 'bg-sky-400' : 'bg-ink-600'}`} />
          ))}
        </div>
        <ol className="mt-2.5 space-y-2">
          {level.goals.map((g, i) => {
            const done = goalsDone[i] === true
            const current = i === nextGoal
            const waiting = current && g.setup !== undefined && started !== i
            if (!done && !current) {
              return (
                <li key={g.id} className="flex items-center gap-2.5 text-[13px] text-slate-500">
                  <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-ink-600 text-[11px]">🔒</span>
                  Challenge {i + 1}<span className="sr-only"> (locked until challenge {i} is done)</span>
                </li>
              )
            }
            return (
              <li key={g.id} className={`flex gap-2.5 leading-snug ${done ? 'text-[12.5px]' : 'text-[13.5px]'}`}>
                <span
                  aria-hidden="true"
                  key={done ? 'done' : 'todo'}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold ${done ? 'anim-pop border-emerald-400 bg-emerald-500 text-ink-950' : 'border-sky-300 text-sky-200'}`}
                >
                  {done ? '✓' : i + 1}
                </span>
                <span className={`min-w-0 flex-1 ${done ? 'text-slate-400' : 'font-medium text-white'}`}>
                  {g.text(units, windUnit)}
                  <span className="sr-only">{done ? ' (done)' : ''}</span>
                  {waiting && (
                    <span className="mt-2 block font-normal">
                      <span className="block text-[12.5px] text-slate-300">This challenge starts from a new situation. Your controls will be reset to it.</span>
                      <button
                        type="button" onClick={() => onStartChallenge?.(i)}
                        className="anim-pop mt-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-[13px] font-bold text-white hover:bg-sky-500"
                      >
                        ▶ Start challenge {i + 1}
                      </button>
                    </span>
                  )}
                  {current && !waiting && g.setup !== undefined && (
                    <button type="button" onClick={() => onStartChallenge?.(i)} className="mt-1 block text-[12px] font-normal text-sky-300 underline hover:text-sky-200">
                      ↺ Reset this challenge
                    </button>
                  )}
                  {current && !waiting && !g.ask && g.hints && g.hints.length > 0 && (
                    <span className="mt-1.5 block font-normal">
                      {g.hints.slice(0, hintsShown[g.id] ?? 0).map((h, k) => (
                        <span key={k} className="anim-rise mb-1.5 block rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[13px] leading-snug text-amber-50">
                          <span className="font-semibold text-amber-200">Hint {k + 1}: </span>{h}
                        </span>
                      ))}
                      {(hintsShown[g.id] ?? 0) < g.hints.length && (
                        <button
                          type="button"
                          onClick={() => setHintsShown((m) => ({ ...m, [g.id]: (m[g.id] ?? 0) + 1 }))}
                          className="rounded-md border border-amber-400/50 px-2 py-0.5 text-[12.5px] font-medium text-amber-200 hover:bg-amber-500/10"
                        >
                          {(hintsShown[g.id] ?? 0) === 0 ? '💡 Need a hint?' : '💡 Another hint'}
                        </button>
                      )}
                    </span>
                  )}
                  {g.ask && ((current && !waiting) || done) && (
                    <span className="mt-2 block space-y-1.5 font-normal">
                      {!done && <span className="block text-[12px] font-semibold uppercase tracking-wide text-sky-300">Choose your answer</span>}
                      {g.ask.options.map((opt, k) => {
                        const isWrong = wrong[g.id] === k && !done
                        const isRight = done && k === g.ask!.correct
                        return (
                          <button
                            key={k} type="button" disabled={done}
                            onClick={() => (k === g.ask!.correct ? onAnswer?.(i) : setWrong((w) => ({ ...w, [g.id]: k })))}
                            className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[13px] text-slate-100 ${isRight ? 'border-emerald-400 bg-emerald-500/20' : isWrong ? 'border-rose-400 bg-rose-500/15' : done ? 'border-ink-600 opacity-60' : 'border-ink-600 hover:bg-ink-700'}`}
                          >
                            {isRight ? '✓ ' : isWrong ? '✗ ' : ''}{say(opt, units)}
                          </button>
                        )
                      })}
                      {!done && wrong[g.id] !== undefined && <span className="block text-[13px] text-rose-200">Not that one. Look at the picture and the numbers again (or try it with the controls), then choose.</span>}
                      {done && <span className="block text-[13px] leading-snug text-slate-200">{say(g.ask.because, units)}</span>}
                    </span>
                  )}
                  {done && i === doneCount - 1 && !complete && <span className="anim-rise mt-1 block text-[12px] font-semibold text-emerald-300">Challenge {i + 1} complete!</span>}
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      {level.why && (
        <details className="group rounded-lg border border-sky-400/40 bg-sky-500/5 p-3">
          <summary className="flex cursor-pointer list-none items-start gap-2 rounded text-[13.5px] font-semibold leading-snug text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="mt-px text-sky-300 transition-transform group-open:rotate-90">▸</span>
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-sky-300">Why does this happen?</span>
              {say(level.why.question, units)}
            </span>
          </summary>
          <div className="mt-2 space-y-2 pl-5 text-[13px] leading-relaxed text-slate-200">
            {level.why.answer.map((p, i) => <p key={i}>{say(p, units)}</p>)}
          </div>
        </details>
      )}

      {recipe && (
        <section aria-live="polite" className="rounded-lg border border-sky-400/40 bg-sky-500/5 p-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">Recipe checklist · updates as you change things</h3>
          <ul className="mt-1.5 space-y-1.5">
            {recipe.map((r, i) => (
              <li key={r.label} className="text-[13px] leading-snug">
                <span className="flex gap-2">
                  <span aria-hidden="true" className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border text-[11px] font-bold ${r.ok ? 'border-emerald-400 bg-emerald-500 text-ink-950' : 'border-slate-500 text-slate-400'}`}>{r.ok ? '✓' : ''}</span>
                  <span className={r.ok ? 'text-slate-300' : 'font-medium text-white'}>{r.label}<span className="sr-only">{r.ok ? ' — done' : ' — not yet'}</span></span>
                </span>
                {i === firstMissing && (
                  <span className="ml-[26px] mt-1 block rounded-md bg-ink-900 px-2.5 py-1.5 text-[12.5px] text-amber-100">
                    <span className="font-semibold text-amber-200">Next: </span>{r.tip}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {firstMissing < 0 && !complete && (
            <p className="mt-2 text-[12.5px] text-emerald-200">Every ingredient is in place. Press Play (or Replay) and let the parcel rise to see the cloud.</p>
          )}
        </section>
      )}

      {complete && (
        <section ref={reward} className="anim-rise scroll-mt-3 space-y-3 rounded-lg border border-emerald-400/60 bg-emerald-500/10 p-3">
          <Confetti />
          {level.unlock && (
            <div className="anim-pop rounded-lg border-2 border-amber-300 bg-gradient-to-br from-amber-400/25 to-amber-600/10 p-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200">
                {level.unlock.kind === 'cloud' ? '☁ New cloud mastered!' : level.unlock.kind === 'tool' ? '🔓 New tool unlocked!' : '🔓 New variable unlocked!'}
              </p>
              <p className="mt-0.5 text-[18px] font-extrabold leading-tight text-white">{level.unlock.name}</p>
              <p className="mt-1 text-[13px] leading-snug text-amber-50">{level.unlock.summary}</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[12.5px] leading-snug text-slate-100">
                {level.unlock.effects.map((e) => <li key={e}>{e}</li>)}
              </ul>
              <p className="mt-1.5 text-[11.5px] text-amber-200/90">Saved to your toolkit, below the controls.</p>
            </div>
          )}
          <div>
            <h3 className="text-[16px] font-bold text-emerald-200">★ Level complete</h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-100">{level.debrief}</p>
          </div>
          <div className="rounded-md bg-ink-900/70 p-2.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-200">In the real sky</h4>
            <p className="mt-0.5 text-[13px] leading-snug text-slate-100">{level.skyTip}</p>
          </div>
          <fieldset>
            <legend className="text-[13.5px] font-semibold text-white">Quick check (optional): {say(quiz.question, units)}</legend>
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
                    {answer !== null && right ? '✓ ' : chosen ? '✗ ' : ''}{say(opt, units)}
                  </button>
                )
              })}
            </div>
            {answer !== null && (
              <p className="mt-1.5 text-[13px] leading-snug text-slate-100">
                <span className="font-semibold">{answer === quiz.correct ? 'Right. ' : 'Not quite. '}</span>
                {say(quiz.because, units)}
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
