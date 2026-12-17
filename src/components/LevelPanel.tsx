import { useEffect, useRef, useState } from 'react'
import { Confetti } from './Confetti'
import type { Quiz, Unlock } from '../learn/levels'
import type { UnitSystem, WindUnit } from '../ui/format'
import { L } from '../i18n'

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
    hints?: string[]
  }>
  debrief: string
  skyTip: string
  quiz: Quiz
  unlock?: Unlock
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
  /** Label for the button shown after the final level of a track. */
  finishLabel?: string
  hasNext: boolean
  onNext: () => void
  onRestart: () => void
  onOpenLab: () => void
}

/** The mission card for one level: the idea, the goals, and the debrief. */
export function LevelPanel({ level, index, total, goalsDone, units, windUnit = 'kt', recipe, onAnswer, finishLabel, hasNext, onNext, onRestart, onOpenLab }: Props) {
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
  const quiz = level.quiz
  // Bring the reward into view the moment the level is completed.
  useEffect(() => {
    if (complete) reward.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [complete])

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">{L('Level', 'Nivel')} {index + 1} {L('of', 'de')} {total}</span>
          <button type="button" onClick={onRestart} className="rounded border border-ink-600 px-2 py-0.5 text-[12px] text-slate-200 hover:bg-ink-700">{L('Restart level', 'Reiniciar nivel')}</button>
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
            {more ? L('Show less', 'Ver menos') : L('Read more', 'Leer más')}
          </button>
        )}
      </div>

      <section aria-live="polite" className="rounded-lg border border-ink-600 bg-ink-900 p-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{L('Your mission', 'Tu misión')}</h3>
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
                  <span className="sr-only">{done ? L(' (done)', ' (hecho)') : ''}</span>
                  {current && !done && !g.ask && g.hints && g.hints.length > 0 && (
                    <span className="mt-1.5 block font-normal">
                      {g.hints.slice(0, hintsShown[g.id] ?? 0).map((h, k) => (
                        <span key={k} className="anim-rise mb-1.5 block rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[13px] leading-snug text-amber-50">
                          <span className="font-semibold text-amber-200">{L('Hint', 'Pista')} {k + 1}: </span>{h}
                        </span>
                      ))}
                      {(hintsShown[g.id] ?? 0) < g.hints.length && (
                        <button
                          type="button"
                          onClick={() => setHintsShown((m) => ({ ...m, [g.id]: (m[g.id] ?? 0) + 1 }))}
                          className="rounded-md border border-amber-400/50 px-2 py-0.5 text-[12.5px] font-medium text-amber-200 hover:bg-amber-500/10"
                        >
                          {(hintsShown[g.id] ?? 0) === 0 ? L('💡 Need a hint?', '💡 ¿Necesitas una pista?') : L('💡 Another hint', '💡 Otra pista')}
                        </button>
                      )}
                    </span>
                  )}
                  {g.ask && (current || done) && (
                    <span className="mt-2 block space-y-1.5 font-normal">
                      {!done && <span className="block text-[12px] font-semibold uppercase tracking-wide text-sky-300">{L('What happens next?', '¿Qué pasa después?')}</span>}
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
                      {!done && wrong[g.id] !== undefined && <span className="block text-[13px] text-rose-200">{L('Not that one — look at the barometer, the wind and the sky again.', 'Esa no. Vuelve a mirar el barómetro, el viento y el cielo.')}</span>}
                      {done && <span className="block text-[13px] leading-snug text-slate-200">{g.ask.because}</span>}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      {recipe && (
        <section aria-live="polite" className="rounded-lg border border-sky-400/40 bg-sky-500/5 p-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">{L('Recipe checklist · updates as you change things', 'Lista de ingredientes · se actualiza mientras cambias cosas')}</h3>
          <ul className="mt-1.5 space-y-1.5">
            {recipe.map((r, i) => (
              <li key={r.label} className="text-[13px] leading-snug">
                <span className="flex gap-2">
                  <span aria-hidden="true" className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border text-[11px] font-bold ${r.ok ? 'border-emerald-400 bg-emerald-500 text-ink-950' : 'border-slate-500 text-slate-400'}`}>{r.ok ? '✓' : ''}</span>
                  <span className={r.ok ? 'text-slate-300' : 'font-medium text-white'}>{r.label}<span className="sr-only">{r.ok ? L(' — done', ' — listo') : L(' — not yet', ' — todavía no')}</span></span>
                </span>
                {i === firstMissing && (
                  <span className="ml-[26px] mt-1 block rounded-md bg-ink-900 px-2.5 py-1.5 text-[12.5px] text-amber-100">
                    <span className="font-semibold text-amber-200">{L('Next: ', 'Siguiente: ')}</span>{r.tip}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {firstMissing < 0 && !complete && (
            <p className="mt-2 text-[12.5px] text-emerald-200">{L('Every ingredient is in place. Press Play (or Replay) and let the parcel rise to see the cloud.', 'Todos los ingredientes están listos. Presiona Iniciar (o Repetir) y deja que la parcela suba para ver la nube.')}</p>
          )}
        </section>
      )}

      {complete && (
        <section ref={reward} className="anim-rise scroll-mt-3 space-y-3 rounded-lg border border-emerald-400/60 bg-emerald-500/10 p-3">
          <Confetti />
          {level.unlock && (
            <div className="anim-pop rounded-lg border-2 border-amber-300 bg-gradient-to-br from-amber-400/25 to-amber-600/10 p-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200">
                {level.unlock.kind === 'cloud' ? L('☁ New cloud mastered!', '☁ ¡Nueva nube dominada!') : level.unlock.kind === 'tool' ? L('🔓 New tool unlocked!', '🔓 ¡Nueva herramienta desbloqueada!') : L('🔓 New variable unlocked!', '🔓 ¡Nueva variable desbloqueada!')}
              </p>
              <p className="mt-0.5 text-[18px] font-extrabold leading-tight text-white">{level.unlock.name}</p>
              <p className="mt-1 text-[13px] leading-snug text-amber-50">{level.unlock.summary}</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[12.5px] leading-snug text-slate-100">
                {level.unlock.effects.map((e) => <li key={e}>{e}</li>)}
              </ul>
              <p className="mt-1.5 text-[11.5px] text-amber-200/90">{L('Saved to your toolkit, below the controls.', 'Guardado en tus herramientas, debajo de los controles.')}</p>
            </div>
          )}
          <div>
            <h3 className="text-[16px] font-bold text-emerald-200">{L('★ Level complete', '★ Nivel completado')}</h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-100">{level.debrief}</p>
          </div>
          <div className="rounded-md bg-ink-900/70 p-2.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-200">{L('In the real sky', 'En el cielo real')}</h4>
            <p className="mt-0.5 text-[13px] leading-snug text-slate-100">{level.skyTip}</p>
          </div>
          <fieldset>
            <legend className="text-[13.5px] font-semibold text-white">{L('Quick check (optional): ', 'Repaso rápido (opcional): ')}{quiz.question}</legend>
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
                <span className="font-semibold">{answer === quiz.correct ? L('Right. ', 'Correcto. ') : L('Not quite. ', 'No exactamente. ')}</span>
                {quiz.because}
              </p>
            )}
          </fieldset>
          {hasNext ? (
            <button type="button" onClick={onNext} className="w-full rounded-md bg-emerald-500 px-3 py-2 text-[14px] font-bold text-ink-950 hover:bg-emerald-400">
              {L('Next level →', 'Siguiente nivel →')}
            </button>
          ) : (
            <button type="button" onClick={onOpenLab} className="w-full rounded-md bg-emerald-500 px-3 py-2 text-[14px] font-bold text-ink-950 hover:bg-emerald-400">
              {finishLabel ?? L('You finished every level — open the Free Lab →', '¡Terminaste todos los niveles! Abre el Laboratorio libre →')}
            </button>
          )}
        </section>
      )}
    </div>
  )
}
