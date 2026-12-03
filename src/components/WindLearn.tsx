/** The page for a wind-based track: mission, controls, scene and explanation. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { explainWind } from '../explain/explainWind'
import { awaitingSetup, currentChallenge, markChallenge } from '../learn/challenges'
import { markComplete, nextLevelIndex, type Progress } from '../learn/progress'
import { computeWind, type WindControlKey, type WindLevel, type WindState } from '../learn/windLevels'
import { cToF, compassPoint, deltaCToF, deltaFToC, fToC, ktToMph, ktToMs, mphToKt, msToKt } from '../physics/units'
import { windUnitLabel, type UnitSystem, type WindUnit } from '../ui/format'
import { COLUMN, PANEL } from '../ui/layout'
import { AttentionPointer, AttentionTag, attentionBox, useAttention } from './Attention'
import { Figures, HOT_LABEL, HOT_VALUE } from './Changed'
import { InfoTip } from './InfoTip'
import { LevelNav } from './LevelNav'
import { LevelPanel } from './LevelPanel'
import { Provenance } from './Provenance'
import { SliderControl } from './SliderControl'
import { FrontMap, WindScene } from './WindScene'

interface Props {
  levels: WindLevel[]
  units: UnitSystem
  windUnit: WindUnit
  progress: Progress
  onProgress: (p: Progress) => void
  /** What the button after the last level does and says. */
  finishLabel: string
  onFinish: () => void
}

const TIME_KEYS: WindControlKey[] = ['frontHour', 'outflowMinutes']
const TIME: Record<string, { label: string; min: number; max: number; step: number; perSecond: number; unit: string }> = {
  frontHour: { label: 'Time relative to the front', min: -12, max: 12, step: 0.1, perSecond: 1.5, unit: 'h' },
  outflowMinutes: { label: 'Minutes since the downdraft reached the surface', min: 0, max: 60, step: 0.5, perSecond: 4, unit: 'min' },
}

export function WindLearn({ levels, units, windUnit, progress, onProgress, finishLabel, onFinish }: Props) {
  const ids = useMemo(() => levels.map((l) => l.id), [levels])
  const [index, setIndex] = useState(() => nextLevelIndex(progress, ids))
  const level = levels[index]
  const [state, setState] = useState<WindState>(level.start)
  const [goalsDone, setGoalsDone] = useState<boolean[]>([])
  /** Index of the challenge whose fresh situation the learner has started (challenge 1 needs none). */
  const [started, setStarted] = useState(0)
  const [playing, setPlaying] = useState(false)
  // Changing a control lights up the explanation, so the learner knows where to look.
  const attention = useAttention()
  const explainRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // The control being adjusted, and the state from just before the learner started on it:
  // the explanation compares against it to highlight the numbers that control changes.
  const [watch, setWatch] = useState<{ source: string; state: WindState } | null>(null)

  const start = (i: number) => {
    // A new level starts at the top of its intro and explanation (the columns keep their own scroll).
    panelRef.current?.scrollTo({ top: 0 })
    explainRef.current?.scrollTo({ top: 0 })
    setWatch(null)
    setIndex(i)
    setState(levels[i].start)
    setGoalsDone([])
    setStarted(0)
    setPlaying(false)
  }
  /** Lay a challenge's fresh situation over the level's start. */
  const startChallenge = (i: number) => {
    const setup = level.goals[i]?.setup
    if (!setup) return
    setWatch(null)
    setStarted(i)
    setPlaying(false)
    setState({ ...level.start, ...setup })
  }

  // Challenges are taken one at a time, in order. Question goals show their own situation while current.
  const currentGoal = currentChallenge(goalsDone, level.goals.length)
  const waiting = awaitingSetup(level.goals, currentGoal, started)
  const shown = level.goals[currentGoal < 0 ? level.goals.length - 1 : currentGoal]?.show
  const scene = shown?.scene ?? level.scene
  const viewState = useMemo(() => (shown ? { ...state, ...shown.state } : state), [state, shown])
  const result = useMemo(() => computeWind(viewState, scene), [viewState, scene])
  const asking = shown !== undefined && currentGoal >= 0
  const explanation = useMemo(() => {
    const e = explainWind(scene, result, units, windUnit)
    // While a question is open, show the observations but not the answer.
    return asking
      ? { ...e, headline: 'What do you think happens next?', paragraphs: ['Use the picture and the read-outs as you would from the cockpit, then choose an answer in the mission panel.'] }
      : e
  }, [scene, result, units, windUnit, asking])
  // How the explanation read before the current adjustment.
  const baseline = useMemo(() => {
    if (!attention.active || !watch || asking) return undefined
    return explainWind(scene, computeWind(shown ? { ...watch.state, ...shown.state } : watch.state, scene), units, windUnit)
  }, [attention.active, watch, asking, scene, shown, units, windUnit])
  const wasRow = new Map(baseline?.rows.map((row) => [row.label, row.value]))

  // Only the current challenge is checked against the model; once met it stays ticked.
  useEffect(() => {
    const goal = currentGoal >= 0 ? level.goals[currentGoal] : undefined
    if (!goal || goal.ask || waiting) return
    if (goal.check(result)) setGoalsDone((prev) => markChallenge(prev, currentGoal, level.goals.length))
  }, [level, result, currentGoal, waiting])
  const complete = level.goals.every((_, i) => goalsDone[i])
  useEffect(() => {
    if (complete && !progress.completed.includes(level.id)) onProgress(markComplete(progress, level.id))
  }, [complete, level, progress, onProgress])

  // Time control (front and outflow scenes).
  const timeKey = level.controls.find((k) => TIME_KEYS.includes(k))
  const time = timeKey ? TIME[timeKey] : null
  const stateRef = useRef(state)
  stateRef.current = state
  useEffect(() => {
    if (!playing || !timeKey || !time) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const value = Math.min(time.max, (stateRef.current[timeKey] as number) + time.perSecond * dt)
      setState({ ...stateRef.current, [timeKey]: value })
      if (value >= time.max) setPlaying(false)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, timeKey, time])

  // ---- Controls ----
  const us = units === 'us'
  const tUnit = us ? '°F' : '°C'
  const toT = (c: number) => (us ? cToF(c) : c)
  const fromT = (v: number) => (us ? fToC(v) : v)
  const toDT = (c: number) => (us ? deltaCToF(c) : c)
  const fromDT = (v: number) => (us ? deltaFToC(v) : v)
  const toW = (kt: number) => (windUnit === 'kt' ? kt : windUnit === 'mph' ? ktToMph(kt) : ktToMs(kt))
  const fromW = (v: number) => (windUnit === 'kt' ? v : windUnit === 'mph' ? mphToKt(v) : msToKt(v))
  const toD = (km: number) => (us ? km * 0.5399568 : km)
  const fromD = (v: number) => (us ? v / 0.5399568 : v)
  const dUnit = us ? 'nm' : 'km'
  const set = (patch: Partial<WindState>) => setState((s) => ({ ...s, ...patch }))
  /** A change the learner made: apply it and point them at the explanation. */
  const change = (patch: Partial<WindState>) => {
    const source = Object.keys(patch).sort().join(',')
    if (!attention.active || watch?.source !== source) setWatch({ source, state })
    set(patch)
    attention.flag()
  }
  const tStep = us ? 1 : 0.5

  const control = (key: WindControlKey) => {
    switch (key) {
      case 'dpHpa':
        return <SliderControl key={key} label="Pressure difference, High to Low" tip="How much higher the pressure is at the High than at the Low. Zero means the pressure is the same everywhere." value={state.dpHpa} min={0} max={24} step={0.5} unit="hPa" onChange={(v) => change({ dpHpa: v })} />
      case 'distanceKm':
        return <SliderControl key={key} label="Distance between High and Low" tip="The same pressure difference squeezed into a shorter distance is a steeper slope: the isobars are closer together." value={Math.round(toD(state.distanceKm))} min={Math.round(toD(100))} max={Math.round(toD(1000))} step={us ? 5 : 10} unit={dUnit} digits={0} onChange={(v) => change({ distanceKm: fromD(v) })} />
      case 'lowBearingDeg':
        return <SliderControl key={key} label="Direction from your boat to the Low" tip="Compass bearing of the low-pressure centre as seen from the boat. 0° is north, 90° east, 180° south, 270° west." value={state.lowBearingDeg} min={0} max={355} step={5} unit="°" digits={0} note={`The Low is to your ${compassPoint(state.lowBearingDeg)}.`} onChange={(v) => change({ lowBearingDeg: v })} />
      case 'surface':
        return (
          <div key={key}>
            <div className="mb-1.5 flex items-center gap-1.5 text-[13px] text-slate-200">
              Surface under the wind
              <InfoTip text="Open water is smooth and drags on the wind only a little. Land, with trees and buildings, is rough and drags much more." />
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-ink-900 p-1 text-[13px]" role="radiogroup" aria-label="Surface">
              {(['sea', 'land'] as const).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={state.surface === v} onClick={() => change({ surface: v })}
                  className={`rounded px-2 py-1 ${state.surface === v ? 'bg-sky-600 font-semibold text-white' : 'text-slate-300 hover:bg-ink-700'}`}>
                  {v === 'sea' ? 'Open water' : 'Land'}
                </button>
              ))}
            </div>
          </div>
        )
      case 'landTempC':
        return <SliderControl key={key} label="Land temperature" tip="Temperature of the air over the land. Land heats quickly in sunshine and cools quickly at night." value={toT(state.landTempC)} min={toT(10)} max={toT(42)} step={tStep} unit={tUnit} onChange={(v) => change({ landTempC: fromT(v) })} />
      case 'seaTempC':
        return <SliderControl key={key} label="Sea temperature" tip="Temperature of the air over the water. The sea changes temperature very slowly, hardly at all between day and night." value={toT(state.seaTempC)} min={toT(10)} max={toT(32)} step={tStep} unit={tUnit} onChange={(v) => change({ seaTempC: fromT(v) })} />
      case 'gradientOnshoreKt':
        return <SliderControl key={key} label="Large-scale wind" tip="The wind from the wider weather pattern, measured along the onshore direction. Positive blows from sea to land; negative blows offshore, against a sea breeze." value={Math.round(toW(state.gradientOnshoreKt))} min={Math.round(toW(-25))} max={Math.round(toW(25))} step={1} unit={windUnitLabel[windUnit]} digits={0} note={Math.abs(state.gradientOnshoreKt) < 0.5 ? 'Calm.' : state.gradientOnshoreKt > 0 ? 'Onshore (sea to land).' : 'Offshore (land to sea).'} onChange={(v) => change({ gradientOnshoreKt: fromW(v) })} />
      case 'dewPointC':
        return <SliderControl key={key} label="Dew point over the land" tip="How much water vapor is in the air. A higher dew point means a lower cloud base." value={toT(state.dewPointC)} min={toT(0)} max={toT(Math.min(28, state.landTempC))} step={tStep} unit={tUnit} onChange={(v) => change({ dewPointC: Math.min(fromT(v), state.landTempC) })} />
      case 'frontStrength':
        return <SliderControl key={key} label="Strength of the front" tip="How sharp the contrast is between the two air masses. Stronger fronts bring a deeper pressure trough, more wind and a bigger temperature drop. Illustrative scale from 1 to 3." value={state.frontStrength} min={1} max={3} step={0.5} unit="" onChange={(v) => change({ frontStrength: v })} />
      case 'coldPoolC':
        return <SliderControl key={key} label="How much colder the outflow is" tip="Rain evaporating into the downdraft chills it. The colder it is compared with the surrounding air, the heavier it is and the faster it spreads." value={toDT(state.coldPoolC)} min={toDT(2)} max={toDT(15)} step={us ? 1 : 0.5} unit={tUnit} onChange={(v) => change({ coldPoolC: fromDT(v) })} />
      case 'stormDistanceKm':
        return <SliderControl key={key} label="Distance to the storm" tip="How far the thunderstorm is from your boat." value={toD(state.stormDistanceKm)} min={toD(2)} max={toD(20)} step={0.5} unit={dUnit} onChange={(v) => change({ stormDistanceKm: fromD(v) })} />
      case 'airTempC':
        return <SliderControl key={key} label="Surface air temperature" tip="Temperature of the air the storm grows in." value={toT(state.airTempC)} min={toT(15)} max={toT(42)} step={tStep} unit={tUnit} onChange={(v) => change({ airTempC: fromT(v), airDewC: Math.min(state.airDewC, fromT(v)) })} />
      case 'airDewC':
        return <SliderControl key={key} label="Surface dew point" tip="Moisture in the air the storm grows in. The gap between temperature and dew point sets the cloud base and how much rain can evaporate below it." value={toT(state.airDewC)} min={toT(0)} max={toT(state.airTempC)} step={tStep} unit={tUnit} onChange={(v) => change({ airDewC: Math.min(fromT(v), state.airTempC) })} />
      default:
        return null
    }
  }
  const panelControls = level.controls.filter((k) => !TIME_KEYS.includes(k))

  return (
    <>
      <LevelNav levels={levels} current={index} progress={progress} onSelect={start} onUnlockAll={() => onProgress({ ...progress, unlockAll: true })} />
      <main className="grid flex-1 gap-3 p-3 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)_24rem] desk:min-h-0 desk:grid-rows-[minmax(0,1fr)]">
        <div className={`order-2 min-w-0 space-y-3 ${COLUMN}`}>
          <section aria-label="Wind visualization" className="rounded-lg border border-ink-700 bg-ink-900 p-2">
            {scene === 'front' && <h3 className="px-1 pb-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-300">From the side · your boat passes through the front</h3>}
            <WindScene scene={scene} result={result} units={units} windUnit={windUnit} />
            {scene === 'front' && (
              <div className="mt-3">
                <h3 className="px-1 pb-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-300">From above · the same moment on a map</h3>
                <FrontMap result={result} windUnit={windUnit} />
                <p className="px-1 pt-1.5 text-[12px] leading-snug text-slate-400">
                  The map shows what really happens: your boat stays put and the front sweeps south-east across it. Blue arrows are the north-westerly behind the front, orange arrows the southerly ahead of it, and the orange arrow in the circle is the wind at your boat. The side view above shows the same crossing as seen from the front.
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-2 text-[11px] text-slate-400">
              {scene === 'front' ? (
                <span className="flex items-center gap-1.5"><Provenance kind="illustration" /> conceptual sequence; numbers are illustrative, not calculated. Shown relative to the front: really the front sweeps over a boat that barely moves.</span>
              ) : (
                <>
                  <span className="flex items-center gap-1.5"><Provenance kind="calculated" /> arrow directions and speeds{scene === 'outflow' || scene === 'storm' ? ', gust-front position' : ''}</span>
                  <span className="flex items-center gap-1.5"><Provenance kind="illustration" /> shapes, scale, coastline</span>
                </>
              )}
            </div>
            {timeKey && time && !shown && (
              <div className="mt-2 flex flex-wrap items-center gap-3 rounded-md bg-ink-850 p-2.5">
                <button
                  type="button"
                  className="min-w-[5.5rem] rounded-md border border-sky-500 bg-sky-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-sky-500"
                  onClick={() => {
                    if (!playing && (state[timeKey] as number) >= time.max) set({ [timeKey]: time.min } as Partial<WindState>)
                    setPlaying(!playing)
                  }}
                >
                  {playing ? '❚❚ Pause' : '▶ Play'}
                </button>
                <button type="button" className="rounded-md border border-ink-600 bg-ink-800 px-3 py-1.5 text-[13px] text-slate-100 hover:bg-ink-700" onClick={() => { setPlaying(false); set({ [timeKey]: time.min } as Partial<WindState>) }}>⏮ Restart</button>
                <label htmlFor="wind-time" className="text-[13px] text-slate-300">{time.label}</label>
                <input id="wind-time" type="range" className="min-w-[8rem] flex-1" min={time.min} max={time.max} step={time.step} value={state[timeKey] as number}
                  onChange={(e) => { setPlaying(false); change({ [timeKey]: Number(e.target.value) } as Partial<WindState>) }} />
                <span className="w-20 text-right text-[13px] font-semibold tabular-nums text-white">{(state[timeKey] as number).toFixed(1)} {time.unit}</span>
              </div>
            )}
          </section>
        </div>

        <aside aria-label="Level and controls" className="order-first lg:order-1 desk:min-h-0">
          <div ref={panelRef} className={`thin-scroll rounded-lg border border-ink-700 bg-ink-850 p-3 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto ${PANEL}`}>
            <LevelPanel
              key={level.id} level={level} index={index} total={levels.length} goalsDone={goalsDone} units={units} windUnit={windUnit}
              started={started} onStartChallenge={startChallenge}
              onAnswer={(i) => setGoalsDone((prev) => markChallenge(prev, i, level.goals.length))}
              hasNext={index < levels.length - 1} finishLabel={finishLabel}
              onNext={() => start(index + 1)} onRestart={() => start(index)} onOpenLab={onFinish}
            />
            {panelControls.length > 0 && (
              <>
                <h3 className="mb-3 mt-4 border-t border-ink-700 pt-3 text-sm font-semibold text-white">Your controls</h3>
                <div className="space-y-3">{panelControls.map(control)}</div>
              </>
            )}
          </div>
        </aside>

        <aside aria-label="Explanation" className="order-3 lg:col-span-2 xl:col-span-1 desk:min-h-0">
          <div ref={explainRef} {...attentionBox(attention.active)} className={`thin-scroll scroll-mt-3 space-y-4 rounded-lg border border-ink-700 bg-ink-850 p-4 xl:sticky xl:top-3 xl:max-h-[calc(100vh-1.5rem)] xl:overflow-y-auto ${PANEL}`}>
            <section aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">What is happening, and why</h2>
                <AttentionTag active={attention.active} />
              </div>
              <p className="mt-1 text-lg font-semibold leading-snug text-white"><Figures text={explanation.headline} was={baseline?.headline} /></p>
              <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-200">
                {explanation.paragraphs.map((p, i) => <p key={i}><Figures text={p} was={baseline ? (baseline.paragraphs[i] ?? null) : undefined} /></p>)}
              </div>
            </section>
            <section>
              <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Read-outs</h3>
              <dl>
                {explanation.rows.map((row) => {
                  const hot = baseline !== undefined && wasRow.get(row.label) !== row.value
                  return (
                  <div key={row.label} className="flex items-baseline justify-between gap-3 border-b border-ink-700/70 py-1.5 last:border-b-0">
                    <dt className={`flex items-center gap-1.5 text-[13px] transition-colors ${hot ? HOT_LABEL : 'text-slate-300'}`}>{row.label}{row.tip && <InfoTip text={row.tip} />}</dt>
                    <dd className="flex items-center gap-2 text-right">
                      <span className={`text-[13px] font-semibold tabular-nums transition-colors ${hot ? HOT_VALUE : 'text-white'}`}>{row.value}</span>
                      <Provenance kind={row.kind} />
                    </dd>
                  </div>
                  )
                })}
              </dl>
            </section>
            <p className="rounded-lg border border-ink-700 bg-ink-900 p-3 text-xs leading-snug text-slate-300">
              <span className="font-semibold text-slate-100">Limits of this picture. </span>{explanation.caveat}
            </p>
          </div>
          <AttentionPointer target={explainRef} active={attention.active} />
        </aside>
      </main>
    </>
  )
}
