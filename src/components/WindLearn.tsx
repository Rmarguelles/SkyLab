/** The page for a wind-based track: mission, controls, scene and explanation. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { explainWind } from '../explain/explainWind'
import { markComplete, nextLevelIndex, type Progress } from '../learn/progress'
import { computeWind, type WindControlKey, type WindLevel, type WindState } from '../learn/windLevels'
import { cToF, compassPoint, deltaCToF, deltaFToC, fToC, ktToMph, ktToMs, mphToKt, msToKt } from '../physics/units'
import { windUnitLabel, type UnitSystem, type WindUnit } from '../ui/format'
import { InfoTip } from './InfoTip'
import { LevelNav } from './LevelNav'
import { LevelPanel } from './LevelPanel'
import { Provenance } from './Provenance'
import { SliderControl } from './SliderControl'
import { FrontMap, WindScene } from './WindScene'
import { L } from '../i18n'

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
  frontHour: { label: L('Time relative to the front', 'Tiempo respecto al frente'), min: -12, max: 12, step: 0.1, perSecond: 1.5, unit: 'h' },
  outflowMinutes: { label: L('Minutes since the downdraft reached the surface', 'Minutos desde que la corriente descendente llegó a la superficie'), min: 0, max: 60, step: 0.5, perSecond: 4, unit: 'min' },
}

export function WindLearn({ levels, units, windUnit, progress, onProgress, finishLabel, onFinish }: Props) {
  const ids = useMemo(() => levels.map((l) => l.id), [levels])
  const [index, setIndex] = useState(() => nextLevelIndex(progress, ids))
  const level = levels[index]
  const [state, setState] = useState<WindState>(level.start)
  const [goalsDone, setGoalsDone] = useState<boolean[]>([])
  const [playing, setPlaying] = useState(false)

  const start = (i: number) => {
    setIndex(i)
    setState(levels[i].start)
    setGoalsDone([])
    setPlaying(false)
  }

  // Question goals show their own situation while they are the current one.
  const currentGoal = level.goals.findIndex((_, i) => !goalsDone[i])
  const shown = level.goals[currentGoal < 0 ? level.goals.length - 1 : currentGoal]?.show
  const scene = shown?.scene ?? level.scene
  const viewState = useMemo(() => (shown ? { ...state, ...shown.state } : state), [state, shown])
  const result = useMemo(() => computeWind(viewState, scene), [viewState, scene])
  const asking = shown !== undefined && currentGoal >= 0
  const explanation = useMemo(() => {
    const e = explainWind(scene, result, units, windUnit)
    // While a question is open, show the observations but not the answer.
    return asking
      ? { ...e, headline: L('What do you think happens next?', '¿Qué crees que pasa después?'), paragraphs: [L('Use the picture and the read-outs as you would from the cockpit, then choose an answer in the mission panel.', 'Usa el dibujo y las lecturas como lo harías desde la cabina, y luego elige una respuesta en el panel de la misión.')] }
      : e
  }, [scene, result, units, windUnit, asking])

  useEffect(() => {
    const now = level.goals.map((g) => (g.ask ? false : g.check(result)))
    setGoalsDone((prev) => (now.some((ok, i) => ok && !prev[i]) ? now.map((ok, i) => ok || prev[i] === true) : prev))
  }, [level, result])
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
  const tStep = us ? 1 : 0.5

  const control = (key: WindControlKey) => {
    switch (key) {
      case 'dpHpa':
        return <SliderControl key={key} label={L('Pressure difference, High to Low', 'Diferencia de presión, de la Alta a la Baja')} tip={L('How much higher the pressure is at the High than at the Low. Zero means the pressure is the same everywhere.', 'Cuánto más alta es la presión en la Alta que en la Baja. Cero significa que la presión es igual en todas partes.')} value={state.dpHpa} min={0} max={24} step={0.5} unit="hPa" onChange={(v) => set({ dpHpa: v })} />
      case 'distanceKm':
        return <SliderControl key={key} label={L('Distance between High and Low', 'Distancia entre la Alta y la Baja')} tip={L('The same pressure difference squeezed into a shorter distance is a steeper slope: the isobars are closer together.', 'La misma diferencia de presión en una distancia más corta es una pendiente más empinada: las isobaras están más juntas.')} value={Math.round(toD(state.distanceKm))} min={Math.round(toD(100))} max={Math.round(toD(1000))} step={us ? 5 : 10} unit={dUnit} digits={0} onChange={(v) => set({ distanceKm: fromD(v) })} />
      case 'lowBearingDeg':
        return <SliderControl key={key} label={L('Direction from your boat to the Low', 'Dirección desde tu barco hacia la Baja')} tip={L('Compass bearing of the low-pressure centre as seen from the boat. 0° is north, 90° east, 180° south, 270° west.', 'Rumbo de brújula del centro de baja presión visto desde el barco. 0° es norte, 90° este, 180° sur, 270° oeste.')} value={state.lowBearingDeg} min={0} max={355} step={5} unit="°" digits={0} note={L(`The Low is to your ${compassPoint(state.lowBearingDeg)}.`, `La Baja está hacia el ${compassPoint(state.lowBearingDeg)}.`)} onChange={(v) => set({ lowBearingDeg: v })} />
      case 'surface':
        return (
          <div key={key}>
            <div className="mb-1.5 flex items-center gap-1.5 text-[13px] text-slate-200">
              {L('Surface under the wind', 'Superficie bajo el viento')}
              <InfoTip text={L('Open water is smooth and drags on the wind only a little. Land, with trees and buildings, is rough and drags much more.', 'El agua abierta es lisa y frena al viento solo un poco. La tierra, con árboles y edificios, es rugosa y lo frena mucho más.')} />
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-ink-900 p-1 text-[13px]" role="radiogroup" aria-label={L('Surface', 'Superficie')}>
              {(['sea', 'land'] as const).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={state.surface === v} onClick={() => set({ surface: v })}
                  className={`rounded px-2 py-1 ${state.surface === v ? 'bg-sky-600 font-semibold text-white' : 'text-slate-300 hover:bg-ink-700'}`}>
                  {v === 'sea' ? L('Open water', 'Agua abierta') : L('Land', 'Tierra')}
                </button>
              ))}
            </div>
          </div>
        )
      case 'landTempC':
        return <SliderControl key={key} label={L('Land temperature', 'Temperatura de la tierra')} tip={L('Temperature of the air over the land. Land heats quickly in sunshine and cools quickly at night.', 'Temperatura del aire sobre la tierra. La tierra se calienta rápido con el sol y se enfría rápido de noche.')} value={toT(state.landTempC)} min={toT(10)} max={toT(42)} step={tStep} unit={tUnit} onChange={(v) => set({ landTempC: fromT(v) })} />
      case 'seaTempC':
        return <SliderControl key={key} label={L('Sea temperature', 'Temperatura del mar')} tip={L('Temperature of the air over the water. The sea changes temperature very slowly, hardly at all between day and night.', 'Temperatura del aire sobre el agua. El mar cambia de temperatura muy lentamente, casi nada entre el día y la noche.')} value={toT(state.seaTempC)} min={toT(10)} max={toT(32)} step={tStep} unit={tUnit} onChange={(v) => set({ seaTempC: fromT(v) })} />
      case 'gradientOnshoreKt':
        return <SliderControl key={key} label={L('Large-scale wind', 'Viento de gran escala')} tip={L('The wind from the wider weather pattern, measured along the onshore direction. Positive blows from sea to land; negative blows offshore, against a sea breeze.', 'El viento del sistema meteorológico general, medido en la dirección hacia tierra. Positivo sopla del mar a la tierra; negativo sopla hacia el mar, en contra de la brisa marina.')} value={Math.round(toW(state.gradientOnshoreKt))} min={Math.round(toW(-25))} max={Math.round(toW(25))} step={1} unit={windUnitLabel[windUnit]} digits={0} note={Math.abs(state.gradientOnshoreKt) < 0.5 ? L('Calm.', 'Calma.') : state.gradientOnshoreKt > 0 ? L('Onshore (sea to land).', 'Hacia tierra (del mar a la tierra).') : L('Offshore (land to sea).', 'Hacia el mar (de la tierra al mar).')} onChange={(v) => set({ gradientOnshoreKt: fromW(v) })} />
      case 'dewPointC':
        return <SliderControl key={key} label={L('Dew point over the land', 'Punto de rocío sobre la tierra')} tip={L('How much water vapor is in the air. A higher dew point means a lower cloud base.', 'Cuánto vapor de agua hay en el aire. Un punto de rocío más alto significa una base de nube más baja.')} value={toT(state.dewPointC)} min={toT(0)} max={toT(Math.min(28, state.landTempC))} step={tStep} unit={tUnit} onChange={(v) => set({ dewPointC: Math.min(fromT(v), state.landTempC) })} />
      case 'frontStrength':
        return <SliderControl key={key} label={L('Strength of the front', 'Intensidad del frente')} tip={L('How sharp the contrast is between the two air masses. Stronger fronts bring a deeper pressure trough, more wind and a bigger temperature drop. Illustrative scale from 1 to 3.', 'Qué tan marcado es el contraste entre las dos masas de aire. Los frentes más fuertes traen una vaguada de presión más profunda, más viento y una caída de temperatura mayor. Escala ilustrativa del 1 al 3.')} value={state.frontStrength} min={1} max={3} step={0.5} unit="" onChange={(v) => set({ frontStrength: v })} />
      case 'coldPoolC':
        return <SliderControl key={key} label={L('How much colder the outflow is', 'Cuánto más frío es el flujo de salida')} tip={L('Rain evaporating into the downdraft chills it. The colder it is compared with the surrounding air, the heavier it is and the faster it spreads.', 'La lluvia que se evapora en la corriente descendente la enfría. Cuanto más fría esté comparada con el aire de alrededor, más pesada es y más rápido se extiende.')} value={toDT(state.coldPoolC)} min={toDT(2)} max={toDT(15)} step={us ? 1 : 0.5} unit={tUnit} onChange={(v) => set({ coldPoolC: fromDT(v) })} />
      case 'stormDistanceKm':
        return <SliderControl key={key} label={L('Distance to the storm', 'Distancia a la tormenta')} tip={L('How far the thunderstorm is from your boat.', 'Qué tan lejos está la tormenta eléctrica de tu barco.')} value={toD(state.stormDistanceKm)} min={toD(2)} max={toD(20)} step={0.5} unit={dUnit} onChange={(v) => set({ stormDistanceKm: fromD(v) })} />
      case 'airTempC':
        return <SliderControl key={key} label={L('Surface air temperature', 'Temperatura del aire en superficie')} tip={L('Temperature of the air the storm grows in.', 'Temperatura del aire en el que crece la tormenta.')} value={toT(state.airTempC)} min={toT(15)} max={toT(42)} step={tStep} unit={tUnit} onChange={(v) => set({ airTempC: fromT(v), airDewC: Math.min(state.airDewC, fromT(v)) })} />
      case 'airDewC':
        return <SliderControl key={key} label={L('Surface dew point', 'Punto de rocío en superficie')} tip={L('Moisture in the air the storm grows in. The gap between temperature and dew point sets the cloud base and how much rain can evaporate below it.', 'Humedad del aire en el que crece la tormenta. La diferencia entre la temperatura y el punto de rocío fija la base de la nube y cuánta lluvia puede evaporarse debajo de ella.')} value={toT(state.airDewC)} min={toT(0)} max={toT(state.airTempC)} step={tStep} unit={tUnit} onChange={(v) => set({ airDewC: Math.min(fromT(v), state.airTempC) })} />
      default:
        return null
    }
  }
  const panelControls = level.controls.filter((k) => !TIME_KEYS.includes(k))

  return (
    <>
      <LevelNav levels={levels} current={index} progress={progress} onSelect={start} onUnlockAll={() => onProgress({ ...progress, unlockAll: true })} />
      <main className="grid flex-1 gap-3 p-3 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)_24rem]">
        <div className="order-2 min-w-0 space-y-3">
          <section aria-label={L('Wind visualization', 'Visualización del viento')} className="rounded-lg border border-ink-700 bg-ink-900 p-2">
            {scene === 'front' && <h3 className="px-1 pb-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-300">{L('From the side · your boat passes through the front', 'De lado · tu barco atraviesa el frente')}</h3>}
            <WindScene scene={scene} result={result} units={units} windUnit={windUnit} />
            {scene === 'front' && (
              <div className="mt-3">
                <h3 className="px-1 pb-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-300">{L('From above · the same moment on a map', 'Desde arriba · el mismo momento en un mapa')}</h3>
                <FrontMap result={result} windUnit={windUnit} />
                <p className="px-1 pt-1.5 text-[12px] leading-snug text-slate-400">
                  {L('The map shows what really happens: your boat stays put and the front sweeps south-east across it. Blue arrows are the north-westerly behind the front, orange arrows the southerly ahead of it, and the orange arrow in the circle is the wind at your boat. The side view above shows the same crossing as seen from the front.', 'El mapa muestra lo que pasa en realidad: tu barco se queda en su lugar y el frente lo barre hacia el sureste. Las flechas azules son el viento del noroeste detrás del frente, las naranjas el viento del sur delante de él, y la flecha naranja en el círculo es el viento en tu barco. La vista lateral de arriba muestra el mismo cruce visto desde el frente.')}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-2 text-[11px] text-slate-400">
              {scene === 'front' ? (
                <span className="flex items-center gap-1.5"><Provenance kind="illustration" /> {L('conceptual sequence; numbers are illustrative, not calculated. Shown relative to the front: really the front sweeps over a boat that barely moves.', 'secuencia conceptual; los números son ilustrativos, no calculados. Se muestra respecto al frente: en realidad el frente pasa sobre un barco que casi no se mueve.')}</span>
              ) : (
                <>
                  <span className="flex items-center gap-1.5"><Provenance kind="calculated" /> {L('arrow directions and speeds', 'dirección y velocidad de las flechas')}{scene === 'outflow' || scene === 'storm' ? L(', gust-front position', ', posición del frente de ráfagas') : ''}</span>
                  <span className="flex items-center gap-1.5"><Provenance kind="illustration" /> {L('shapes, scale, coastline', 'formas, escala, costa')}</span>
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
                  {playing ? L('❚❚ Pause', '❚❚ Pausa') : L('▶ Play', '▶ Iniciar')}
                </button>
                <button type="button" className="rounded-md border border-ink-600 bg-ink-800 px-3 py-1.5 text-[13px] text-slate-100 hover:bg-ink-700" onClick={() => { setPlaying(false); set({ [timeKey]: time.min } as Partial<WindState>) }}>{L('⏮ Restart', '⏮ Reiniciar')}</button>
                <label htmlFor="wind-time" className="text-[13px] text-slate-300">{time.label}</label>
                <input id="wind-time" type="range" className="min-w-[8rem] flex-1" min={time.min} max={time.max} step={time.step} value={state[timeKey] as number}
                  onChange={(e) => { setPlaying(false); set({ [timeKey]: Number(e.target.value) } as Partial<WindState>) }} />
                <span className="w-20 text-right text-[13px] font-semibold tabular-nums text-white">{(state[timeKey] as number).toFixed(1)} {time.unit}</span>
              </div>
            )}
          </section>
        </div>

        <aside aria-label={L('Level and controls', 'Nivel y controles')} className="order-first lg:order-1">
          <div className="thin-scroll rounded-lg border border-ink-700 bg-ink-850 p-3 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto">
            <LevelPanel
              key={level.id} level={level} index={index} total={levels.length} goalsDone={goalsDone} units={units} windUnit={windUnit}
              onAnswer={(i) => setGoalsDone((prev) => level.goals.map((_, k) => k === i || prev[k] === true))}
              hasNext={index < levels.length - 1} finishLabel={finishLabel}
              onNext={() => start(index + 1)} onRestart={() => start(index)} onOpenLab={onFinish}
            />
            {panelControls.length > 0 && (
              <>
                <h3 className="mb-3 mt-4 border-t border-ink-700 pt-3 text-sm font-semibold text-white">{L('Your controls', 'Tus controles')}</h3>
                <div className="space-y-3">{panelControls.map(control)}</div>
              </>
            )}
          </div>
        </aside>

        <aside aria-label={L('Explanation', 'Explicación')} className="order-3 lg:col-span-2 xl:col-span-1">
          <div className="thin-scroll space-y-4 rounded-lg border border-ink-700 bg-ink-850 p-4 xl:sticky xl:top-3 xl:max-h-[calc(100vh-1.5rem)] xl:overflow-y-auto">
            <section aria-live="polite">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">{L('What is happening, and why', 'Qué está pasando y por qué')}</h2>
              <p className="mt-1 text-lg font-semibold leading-snug text-white">{explanation.headline}</p>
              <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-200">
                {explanation.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </section>
            <section>
              <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{L('Read-outs', 'Lecturas')}</h3>
              <dl>
                {explanation.rows.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-3 border-b border-ink-700/70 py-1.5 last:border-b-0">
                    <dt className="flex items-center gap-1.5 text-[13px] text-slate-300">{row.label}{row.tip && <InfoTip text={row.tip} />}</dt>
                    <dd className="flex items-center gap-2 text-right">
                      <span className="text-[13px] font-semibold tabular-nums text-white">{row.value}</span>
                      <Provenance kind={row.kind} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <p className="rounded-lg border border-ink-700 bg-ink-900 p-3 text-xs leading-snug text-slate-300">
              <span className="font-semibold text-slate-100">{L('Limits of this picture. ', 'Límites de este dibujo. ')}</span>{explanation.caveat}
            </p>
          </div>
        </aside>
      </main>
    </>
  )
}
