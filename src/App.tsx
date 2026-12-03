import { useEffect, useMemo, useRef, useState } from 'react'
import { AtmosphereCanvas } from './components/AtmosphereCanvas'
import { ControlPanel } from './components/ControlPanel'
import { ExplanationPanel } from './components/ExplanationPanel'
import { InfoTip } from './components/InfoTip'
import { LevelNav } from './components/LevelNav'
import { AttentionPointer, attentionBox, useAttention } from './components/Attention'
import { LevelPanel } from './components/LevelPanel'
import { WindLearn } from './components/WindLearn'
import { ProfileCharts } from './components/ProfileCharts'
import { Provenance } from './components/Provenance'
import { buildExplanation } from './explain/explain'
import { CLOUD_TRACKS, earnedUnlocks, FULL_HUD, hudFor, type CloudTrackId } from './learn/curriculum'
import { awaitingSetup, currentChallenge, markChallenge } from './learn/challenges'
import { goalContext, type ControlKey, type Level } from './learn/levels'
import { countDone, loadProgress, markComplete, nextLevelIndex, saveProgress, type Progress } from './learn/progress'
import { TOGETHER_LEVELS, WIND_LEVELS } from './learn/windLevels'
import { cloudAt, runModel } from './physics/model'
import { DEFAULT_SCENARIO, type MoistureUpdate } from './scenario/constraints'
import { PRESETS } from './scenario/presets'
import { deleteSaved, loadSaved, saveScenario } from './scenario/storage'
import type { SavedScenario, Scenario } from './scenario/types'
import { fmtAlt, fmtTemp, type UnitSystem, type WindUnit } from './ui/format'
import { COLUMN, PANEL } from './ui/layout'

type Mode = 'beginner' | 'advanced'
type View = 'learn' | 'lab'
type Track = CloudTrackId | 'wind' | 'together'

const idsOf = (levels: Array<{ id: string }>): string[] => levels.map((l) => l.id)
const cloudLevels = (track: Track): Level[] => (CLOUD_TRACKS.find((t) => t.id === track) ?? CLOUD_TRACKS[0]).levels
const isCloudTrack = (track: Track): boolean => CLOUD_TRACKS.some((t) => t.id === track)
const WIND_IDS = WIND_LEVELS.map((l) => l.id)
const TOGETHER_IDS = TOGETHER_LEVELS.map((l) => l.id)

const PREFS_KEY = 'skylab.prefs.v1'
interface Prefs { units: UnitSystem; windUnit: WindUnit; mode: Mode; view: View; track: Track }

function loadPrefs(): Prefs {
  const fallback: Prefs = { units: 'us', windUnit: 'kt', mode: 'beginner', view: 'learn', track: 'basics' }
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return fallback
    const p = JSON.parse(raw) as Partial<Prefs>
    return {
      units: p.units === 'metric' ? 'metric' : 'us',
      windUnit: p.windUnit === 'mph' || p.windUnit === 'ms' ? p.windUnit : 'kt',
      mode: p.mode === 'advanced' ? 'advanced' : 'beginner',
      view: p.view === 'lab' ? 'lab' : 'learn',
      track: (['basics', 'shaping', 'types', 'wind', 'together'] as Track[]).includes(p.track as Track) ? (p.track as Track) : 'basics',
    }
  } catch {
    return fallback
  }
}

function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-ink-600 bg-ink-900 p-0.5 text-[13px]">
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded px-2.5 py-1 ${value === o.value ? 'bg-sky-600 font-semibold text-white' : 'text-slate-300 hover:bg-ink-700'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const btn = 'rounded-md border border-ink-600 bg-ink-800 px-3 py-1.5 text-[13px] font-medium text-slate-100 hover:bg-ink-700 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50'
const selectCls = 'rounded-md border border-ink-600 bg-ink-800 px-2 py-1.5 text-[13px] text-slate-100 focus:border-sky-400 focus:outline-none'

export default function App() {
  const initialPrefs = useMemo(loadPrefs, [])
  const [units, setUnits] = useState<UnitSystem>(initialPrefs.units)
  const [windUnit, setWindUnit] = useState<WindUnit>(initialPrefs.windUnit)
  const [mode, setMode] = useState<Mode>(initialPrefs.mode)
  const [view, setView] = useState<View>(initialPrefs.view)
  const [track, setTrack] = useState<Track>(initialPrefs.track)
  const [progress, setProgress] = useState<Progress>(() => loadProgress())
  const initialLevel = useMemo(() => {
    const levels = cloudLevels(initialPrefs.track)
    const index = isCloudTrack(initialPrefs.track) ? nextLevelIndex(loadProgress(), idsOf(levels)) : 0
    return { index, level: levels[index] }
  }, [initialPrefs])
  const [levelIndex, setLevelIndex] = useState(initialLevel.index)
  const [goalsDone, setGoalsDone] = useState<boolean[]>([])
  /** Index of the challenge whose fresh situation the learner has started (challenge 1 needs none). */
  const [started, setStarted] = useState(0)
  // `learning` means a cloud track is on screen: it shares the cloud simulator with the Free Lab.
  const learning = view === 'learn' && isCloudTrack(track)
  const windTrack = view === 'learn' && !isCloudTrack(track)
  const levels = cloudLevels(track)
  const level = levels[Math.min(levelIndex, levels.length - 1)]
  const startInLevel = initialPrefs.view === 'learn' && isCloudTrack(initialPrefs.track)
  const [scenario, setScenario] = useState<Scenario>(() => (startInLevel ? initialLevel.level.start : PRESETS[0].scenario))
  const [presetId, setPresetId] = useState<string>(startInLevel ? '' : PRESETS[0].id)
  const [parcelZM, setParcelZM] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [expanded, setExpanded] = useState(false)
  const [showDryParcel, setShowDryParcel] = useState(() => startInLevel && initialLevel.level.showDryParcel === true)
  const [showHumidity, setShowHumidity] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [saved, setSaved] = useState<SavedScenario[]>(() => loadSaved())
  const [saveName, setSaveName] = useState('')
  const [confirmingReset, setConfirmingReset] = useState(false)
  // Changing a control lights up the explanation, so the learner knows where to look.
  const attention = useAttention()
  const explainRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // The control being adjusted, and the air and parcel height from just before the learner started on it.
  // The explanation compares against this to highlight the numbers that control changes.
  const [watch, setWatch] = useState<{ source: string; scenario: Scenario; z: number | null } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ units, windUnit, mode, view, track }))
    } catch {
      // Preferences are a convenience; ignore storage failures.
    }
  }, [units, windUnit, mode, view, track])

  const model = useMemo(() => runModel(scenario), [scenario])
  const targetTopM = model.targetTopM

  // Keep the parcel inside the range the current settings allow.
  const z = Math.min(parcelZM, targetTopM)
  useEffect(() => {
    if (parcelZM > targetTopM) setParcelZM(targetTopM)
  }, [parcelZM, targetTopM])

  // ---- Animation: move the parcel toward the target height ----
  const targetRef = useRef(targetTopM)
  targetRef.current = targetTopM
  const speedRef = useRef(speed)
  speedRef.current = speed
  const zRef = useRef(z)
  zRef.current = z
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const target = targetRef.current
      // Display pace only (not a physical ascent speed): the trip takes ~9 s at 1×.
      const rate = Math.max(250, target / 9) * speedRef.current
      const next = Math.min(target, zRef.current + rate * dt)
      zRef.current = next
      setParcelZM(next)
      if (next >= target) setPlaying(false)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const cloud = useMemo(() => cloudAt(model, z), [model, z])
  // What is on screen grows level by level; the Free Lab shows everything.
  const hud = useMemo(() => (learning ? hudFor(level.id) : FULL_HUD), [learning, level])
  const explanation = useMemo(() => buildExplanation(model, z, units, hud.has('humidity')), [model, z, units, hud])
  // How the explanation read before the current adjustment, at the same parcel height (unless the control moves the parcel).
  const watchModel = useMemo(() => (watch ? runModel(watch.scenario) : null), [watch])
  const baseline = useMemo(() => {
    if (!attention.active || !watch || !watchModel) return undefined
    const bz = Math.min(watch.z ?? z, watchModel.targetTopM)
    return { model: watchModel, explanation: buildExplanation(watchModel, bz, units, hud.has('humidity')), parcelZM: bz }
  }, [attention.active, watch, watchModel, z, units, hud])
  // ---- Learn mode: challenges are taken one at a time, in order ----
  const challenge = learning ? currentChallenge(goalsDone, level.goals.length) : -1
  const goal = challenge >= 0 ? level.goals[challenge] : undefined
  const waiting = learning && awaitingSetup(level.goals, challenge, started)
  const recipe = useMemo(() => {
    if (!learning || !level.recipe || goal?.hideRecipe) return undefined
    const ctx = goalContext(scenario, z, model)
    return level.recipe.map((item) => ({ label: item.label, ok: item.ok(ctx), tip: item.tip }))
  }, [learning, level, goal, scenario, z, model])

  // Only the current challenge is checked against the model; once met it stays ticked.
  useEffect(() => {
    if (!goal || goal.ask || waiting) return
    if (goal.check(goalContext(scenario, z, model))) setGoalsDone((prev) => markChallenge(prev, challenge, level.goals.length))
  }, [goal, waiting, challenge, level, scenario, z, model])
  const levelComplete = learning && level.goals.every((_, i) => goalsDone[i])
  const updateProgress = (next: Progress) => {
    setProgress(next)
    saveProgress(next)
  }
  useEffect(() => {
    if (!levelComplete || progress.completed.includes(level.id)) return
    const next = markComplete(progress, level.id)
    setProgress(next)
    saveProgress(next)
  }, [levelComplete, level, progress])

  /** The learner changed something with `source`: start a comparison if it is a different control, and point at the explanation. */
  const noteChange = (source: string, movesParcel: boolean) => {
    if (!attention.active || watch?.source !== source) setWatch({ source, scenario, z: movesParcel ? z : null })
    attention.flag()
  }

  const applyScenario = (next: Scenario) => {
    const moved = (Object.keys(next) as Array<keyof Scenario>).filter((k) => next[k] !== scenario[k])
    const carries = next.liftMode === 'forced' && scenario.liftMode === 'forced' && next.liftHeightKm !== scenario.liftHeightKm
    noteChange(moved.sort().join(','), carries)
    // Moving the lifting-height slider carries the parcel with it.
    if (carries) {
      setPlaying(false)
      setParcelZM(next.liftHeightKm * 1000)
    }
    setScenario(next)
    setPresetId('')
  }

  const onMoistureUpdate = (update: MoistureUpdate, source: string) => {
    noteChange(source, false)
    const cooledToSaturation = update.saturated && update.scenario.tempC < scenario.tempC
    setNotice(
      cooledToSaturation
        ? 'You cooled the air to its dew point. Air cannot stay unsaturated below its dew point, so the extra water vapor condenses (dew or fog) and the dew point follows the temperature down. Relative humidity is now 100%.'
        : update.saturated
          ? 'The dew point cannot be higher than the air temperature. The air is now saturated: relative humidity 100%.'
          : null,
    )
    setScenario(update.scenario)
    setPresetId('')
  }

  const loadScenario = (next: Scenario, id = '') => {
    setWatch(null)
    setScenario(next)
    setPresetId(id)
    setNotice(null)
    setParcelZM(0)
    setPlaying(true)
  }

  const startLevel = (index: number, list: Level[] = levels) => {
    const next = list[index]
    // A new level starts at the top of its intro and explanation (the columns keep their own scroll).
    panelRef.current?.scrollTo({ top: 0 })
    explainRef.current?.scrollTo({ top: 0 })
    setLevelIndex(index)
    setGoalsDone([])
    setStarted(0)
    setShowDryParcel(next.showDryParcel === true)
    setShowHumidity(false)
    setExpanded(false)
    loadScenario(next.start)
  }
  /** Lay a challenge's fresh situation over the level's start and send a new parcel up. */
  const startChallenge = (i: number) => {
    const setup = level.goals[i]?.setup
    if (!setup) return
    setStarted(i)
    loadScenario({ ...level.start, ...setup })
  }
  const openCloudTrack = (id: Track) => {
    const list = cloudLevels(id)
    startLevel(nextLevelIndex(progress, idsOf(list)), list)
  }
  const switchView = (next: View) => {
    if (next === view) return
    setView(next)
    if (next === 'learn' && isCloudTrack(track)) openCloudTrack(track)
    else loadScenario(next === 'lab' ? PRESETS[0].scenario : scenario, next === 'lab' ? PRESETS[0].id : '')
  }
  const switchTrack = (next: Track) => {
    if (next === track) return
    setTrack(next)
    if (isCloudTrack(next)) openCloudTrack(next)
  }
  // Tracks open in order; Wind is independent; Sky + Wind needs both strands.
  const full = (ids: string[]): boolean => countDone(progress, ids) === ids.length
  const [basicsIds, shapingIds, typesIds] = CLOUD_TRACKS.map((t) => idsOf(t.levels))
  const togetherOpen = progress.unlockAll || (full(typesIds) && full(WIND_IDS))
  const tracks: Array<{ id: Track; label: string; done: number; total: number; open: boolean; lock: string }> = [
    { id: 'basics', label: '1 · Cloud basics', done: countDone(progress, basicsIds), total: basicsIds.length, open: true, lock: '' },
    { id: 'shaping', label: '2 · Shaping clouds', done: countDone(progress, shapingIds), total: shapingIds.length, open: progress.unlockAll || full(basicsIds), lock: 'Finish Cloud basics to unlock' },
    { id: 'types', label: '3 · Cloud types', done: countDone(progress, typesIds), total: typesIds.length, open: progress.unlockAll || full(shapingIds), lock: 'Finish Shaping clouds to unlock' },
    { id: 'wind', label: 'Wind', done: countDone(progress, WIND_IDS), total: WIND_IDS.length, open: true, lock: '' },
    { id: 'together', label: 'Sky + Wind', done: countDone(progress, TOGETHER_IDS), total: TOGETHER_IDS.length, open: togetherOpen, lock: 'Finish Cloud types and Wind to unlock' },
  ]
  // Confirmed in the page itself: browser confirm() dialogs are blocked where SkyLab is embedded.
  const resetProgress = () => {
    setConfirmingReset(false)
    updateProgress({ completed: [], unlockAll: false })
    setTrack('basics')
    startLevel(0, cloudLevels('basics'))
  }
  const trackIndex = CLOUD_TRACKS.findIndex((t) => t.id === track)
  const nextCloudTrack = trackIndex >= 0 && trackIndex < CLOUD_TRACKS.length - 1 ? CLOUD_TRACKS[trackIndex + 1] : null
  const toolkit = earnedUnlocks(progress.completed)

  const onPlayPause = () => {
    if (playing) setPlaying(false)
    else {
      if (z >= targetTopM - 1) setParcelZM(0)
      setPlaying(true)
    }
  }

  const advanced = learning ? level.controls === 'all' : mode === 'advanced'
  // A challenge can free extra controls for its own duration.
  const extra: ControlKey[] = goal?.controls ?? []
  const onlyControls = learning && level.controls !== 'all' ? [...level.controls, ...extra] : null
  const lockedControls = learning ? level.locked?.filter((k) => !extra.includes(k)) : undefined
  const canToggleLift = !learning || level.controls === 'all' || level.controls.includes('liftMode')
  const preset = PRESETS.find((p) => p.id === presetId)
  const canMove = targetTopM > 0
  const ariaLabel =
    `Cross-section of the atmosphere. The air parcel is at ${fmtAlt(z, units)} with a temperature of ${fmtTemp(explanation.parcel.tempC, units)}. ` +
    (cloud.type === 'none' ? 'No cloud has formed.' : `${cloud.name} from ${fmtAlt(cloud.baseM, units)} to ${fmtAlt(cloud.topM, units)}.`)

  return (
    <div className="mx-auto flex min-h-screen max-w-[1800px] flex-col desk:h-dvh desk:min-h-0 desk:overflow-hidden">
      {/* ---------- Header ---------- */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-700 bg-ink-900 px-4 py-2.5">
        <div className="mr-auto">
          <h1 className="text-xl font-bold tracking-tight text-white">
            SkyLab <span className="font-normal text-slate-400">· atmospheric &amp; cloud simulator</span>
          </h1>
          <p className="text-xs text-slate-400">Change the air. Watch what happens. Understand why.</p>
        </div>
        <Segmented label="Mode" value={view} onChange={switchView}
          options={[{ value: 'learn', label: 'Learn (levels)' }, { value: 'lab', label: 'Free Lab' }]} />
        {view === 'lab' && (
        <label className="flex items-center gap-2 text-[13px] text-slate-300">
          Teaching scenario
          <select
            className={`${selectCls} max-w-[16rem]`}
            value={presetId}
            onChange={(e) => {
              const p = PRESETS.find((x) => x.id === e.target.value)
              if (p) loadScenario(p.scenario, p.id)
            }}
          >
            {presetId === '' && <option value="">Custom experiment</option>}
            {PRESETS.map((p, i) => (
              <option key={p.id} value={p.id}>{i + 1}. {p.name}</option>
            ))}
          </select>
        </label>
        )}
        {view === 'lab' && (
        <Segmented label="Interface mode" value={mode} onChange={setMode}
          options={[{ value: 'beginner', label: 'Beginner' }, { value: 'advanced', label: 'Advanced' }]} />
        )}
        <Segmented label="Units" value={units} onChange={setUnits}
          options={[{ value: 'us', label: '°F · ft' }, { value: 'metric', label: '°C · m' }]} />
        <label className="flex items-center gap-1.5 text-[13px] text-slate-300">
          Wind
          <select className={selectCls} value={windUnit} onChange={(e) => setWindUnit(e.target.value as WindUnit)}>
            <option value="kt">knots</option>
            <option value="mph">mph</option>
            <option value="ms">m/s</option>
          </select>
        </label>
      </header>

      {view === 'learn' && (
        <div role="tablist" aria-label="Learning tracks" className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-900 px-4 py-2">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-400">Track</span>
          {tracks.map((t) => (
            <button
              key={t.id} type="button" role="tab" aria-selected={track === t.id} disabled={!t.open}
              onClick={() => switchTrack(t.id)}
              title={t.open ? undefined : t.lock}
              className={`rounded-md border px-3 py-1.5 text-[13px] ${track === t.id ? 'border-sky-400 bg-sky-600 font-semibold text-white' : t.open ? 'border-ink-600 text-slate-200 hover:bg-ink-700' : 'cursor-not-allowed border-ink-700 text-slate-500'}`}
            >
              {!t.open && <span aria-hidden="true">🔒 </span>}{t.label}
              <span className={`ml-2 tabular-nums ${track === t.id ? 'text-sky-100' : 'text-slate-400'}`}>{t.done}/{t.total}</span>
            </button>
          ))}
          {confirmingReset ? (
            <div role="group" aria-label="Confirm reset" className="ml-auto flex flex-wrap items-center gap-2 text-[12px] text-slate-300">
              <span>Start every track again from level 1? Saved Free Lab experiments are kept.</span>
              <button type="button" onClick={resetProgress} className="rounded-md border border-rose-400 bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500">
                Reset progress
              </button>
              <button type="button" autoFocus onClick={() => setConfirmingReset(false)} className="rounded-md border border-ink-600 px-2.5 py-1 text-slate-200 hover:bg-ink-700">
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmingReset(true)} className="ml-auto rounded-md border border-ink-600 px-2.5 py-1 text-[12px] text-slate-300 hover:bg-ink-700 hover:text-white">
              ↺ Reset progress
            </button>
          )}
        </div>
      )}
      {learning && (
        <LevelNav levels={levels} current={levelIndex} progress={progress} onSelect={(i) => startLevel(i)} onUnlockAll={() => updateProgress({ ...progress, unlockAll: true })} />
      )}

      {windTrack && (
        <WindLearn
          key={track}
          levels={track === 'wind' ? WIND_LEVELS : TOGETHER_LEVELS}
          units={units} windUnit={windUnit} progress={progress} onProgress={updateProgress}
          finishLabel={track === 'wind' ? (togetherOpen ? 'Wind track complete — go to Sky + Wind →' : 'Wind track complete — back to the cloud tracks →') : 'You finished everything — open the Free Lab →'}
          onFinish={() => (track === 'wind' ? switchTrack(togetherOpen ? 'together' : 'basics') : switchView('lab'))}
        />
      )}

      {view === 'lab' && preset && (
        <div className="border-b border-ink-700 bg-ink-850 px-4 py-2 text-[13px] text-slate-200">
          <span className="mr-2 rounded bg-sky-900/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-200">Teaching scenario</span>
          <span className="font-semibold text-white">{preset.name}.</span> {preset.summary}{' '}
          <span className="text-slate-400">Illustrative conditions, not an observation or forecast.</span>
        </div>
      )}

      {!windTrack && (
      <main className="grid flex-1 gap-3 p-3 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)_24rem] desk:min-h-0 desk:grid-rows-[minmax(0,1fr)]">
        {/* ---------- Visualization ---------- */}
        <div className={`order-1 min-w-0 space-y-3 lg:order-2 ${COLUMN}`}>
          <section aria-label="Atmospheric visualization" className="rounded-lg border border-ink-700 bg-ink-900 p-2 desk:flex desk:min-h-full desk:flex-col">
            {/* On a desk-sized window the picture takes the height the playback controls leave. */}
            <div className="relative h-[56vh] min-h-[380px] max-h-[720px] desk:h-auto desk:min-h-[240px] desk:max-h-none desk:flex-1 desk:basis-0">
              <div className="absolute inset-0">
                <AtmosphereCanvas model={model} cloud={cloud} parcelZM={z} units={units} windUnit={windUnit} expanded={expanded} ariaLabel={ariaLabel} hud={hud} />
              </div>
            </div>
            {hud.has('development') && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-2 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5"><Provenance kind="calculated" /> heights of the parcel, cloud base and top, and marked levels</span>
              <span className="flex items-center gap-1.5"><Provenance kind="illustration" /> cloud shapes, horizontal scale, coastline</span>
              <span>Left-edge colour strip and labels: temperature of the surrounding air.</span>
            </div>
            )}

            {/* Playback */}
            <div className="mt-2 space-y-2 rounded-md bg-ink-850 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={`${btn} min-w-[5.5rem] !border-sky-500 !bg-sky-600 font-semibold text-white hover:!bg-sky-500`} onClick={onPlayPause} disabled={!canMove}>
                  {playing ? '❚❚ Pause' : z >= targetTopM - 1 && canMove ? '↻ Replay' : '▶ Play'}
                </button>
                <button type="button" className={btn} onClick={() => { setParcelZM(0); setPlaying(false) }}>⏮ Restart</button>
                <label className="flex items-center gap-1.5 text-[13px] text-slate-300">
                  Speed
                  <select className={selectCls} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                    <option value={0.25}>0.25×</option>
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1×</option>
                    <option value={2}>2×</option>
                    <option value={4}>4×</option>
                  </select>
                </label>
                <span className="ml-auto flex items-center gap-1.5 text-[13px] text-slate-300">
                  Lifting
                  <InfoTip align="right" text="Forced: something else carries the parcel upward (a front, converging winds, terrain) whether or not it is buoyant. Buoyant: nothing pushes it — it rises only while it is lighter than the surrounding air, and stops where it is not. A parcel raised by force has not shown that it could get there by itself." />
{canToggleLift ? (
                                    <Segmented label="Lifting mode" value={scenario.liftMode}
                    onChange={(v) => { applyScenario({ ...scenario, liftMode: v }); setParcelZM(0); setPlaying(true) }}
                    options={[{ value: 'forced', label: 'Forced' }, { value: 'buoyant', label: 'Buoyant' }]} />
                  ) : (
                    <span className="rounded-md border border-ink-600 bg-ink-900 px-2.5 py-1 font-semibold text-white">{scenario.liftMode === 'forced' ? 'Forced' : 'Buoyant'}</span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="scrub" className="shrink-0 text-[13px] text-slate-300">Parcel altitude</label>
                <input
                  id="scrub" type="range" min={0} max={Math.max(1, targetTopM)} step={10} value={z} disabled={!canMove}
                  onChange={(e) => { noteChange('parcel-altitude', true); setPlaying(false); setParcelZM(Number(e.target.value)) }}
                />
                <span className="w-24 shrink-0 text-right text-[13px] font-semibold tabular-nums text-white">{fmtAlt(z, units)}</span>
              </div>
              {!canMove && (!learning || scenario.liftMode === 'buoyant' || level.controls === 'all' || level.controls.includes('lift')) && (
                <p className="text-[12px] leading-snug text-amber-200">
                  {scenario.liftMode === 'buoyant'
                    ? learning
                      ? 'The parcel is not lighter than the surrounding air yet, so it stays at the surface.'
                      : 'The parcel is not lighter than the surrounding air, so in buoyant mode it stays at the surface. Add surface heating (Advanced), make the atmosphere less stable, or switch to forced lifting.'
                    : 'Lifting height is 0. Raise “Parcel lifting height” to lift the parcel.'}
                </p>
              )}
              {(hud.has('compare') || hud.has('rhGraph') || hud.has('stratosphere')) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-slate-200">
                {hud.has('compare') && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={showDryParcel} onChange={(e) => setShowDryParcel(e.target.checked)} />
                  Compare with a parcel that never condenses
                </label>
                )}
                {hud.has('rhGraph') && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={showHumidity} onChange={(e) => setShowHumidity(e.target.checked)} />
                  Humidity graph
                </label>
                )}
                {hud.has('stratosphere') && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={expanded} onChange={(e) => setExpanded(e.target.checked)} />
                  Show the stratosphere (to 30 km)
                </label>
                )}
              </div>
              )}
            </div>
          </section>

          {hud.has('graph') && (
            <ProfileCharts model={model} parcelZM={z} units={units} expanded={expanded} showDryParcel={showDryParcel && hud.has('compare')} showHumidity={showHumidity && hud.has('rhGraph')} showEnvironment={hud.has('envTemp')} />
          )}
        </div>

        {/* ---------- Controls ---------- */}
        <aside aria-label={learning ? 'Level and controls' : 'Environmental controls'} className={`lg:order-1 desk:min-h-0 ${learning ? 'order-first' : 'order-2'}`}>
          <div ref={panelRef} className={`thin-scroll rounded-lg border border-ink-700 bg-ink-850 p-3 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto ${PANEL}`}>
            {learning ? (
              <>
                <LevelPanel
                  key={level.id} level={level} index={levelIndex} total={levels.length} goalsDone={goalsDone} units={units} windUnit={windUnit}
                  recipe={recipe} started={started} onStartChallenge={startChallenge}
                  onAnswer={(i) => setGoalsDone((prev) => markChallenge(prev, i, level.goals.length))}
                  hasNext={levelIndex < levels.length - 1}
                  onNext={() => startLevel(levelIndex + 1)} onRestart={() => startLevel(levelIndex)}
                  finishLabel={nextCloudTrack ? `Track complete — on to “${nextCloudTrack.label}” →` : 'Cloud tracks complete — on to the Wind track →'}
                  onOpenLab={() => switchTrack(nextCloudTrack ? nextCloudTrack.id : 'wind')}
                />
                <h3 className="mb-3 mt-4 border-t border-ink-700 pt-3 text-sm font-semibold text-white">Your controls</h3>
              </>
            ) : (
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Environment</h2>
                <button type="button" className={btn} onClick={() => loadScenario(DEFAULT_SCENARIO)}>Reset</button>
              </div>
            )}
            {notice && (
              <div role="status" className="mb-3 rounded-md border border-amber-400/50 bg-amber-500/10 p-2.5 text-[12px] leading-snug text-amber-100">
                {notice}
              </div>
            )}
            <ControlPanel
              scenario={scenario} onChange={applyScenario} onMoistureUpdate={onMoistureUpdate}
              units={units} windUnit={windUnit} advanced={advanced} naturalTopKm={model.stability.naturalTopM / 1000}
              only={onlyControls} locked={lockedControls}
            />
            {learning && toolkit.length > 0 && (
              <details className="mt-4 rounded-lg border border-ink-600 bg-ink-900 p-3" open={toolkit.length <= 3}>
                <summary className="cursor-pointer text-[13px] font-semibold text-white">Your toolkit · {toolkit.length} unlocked</summary>
                <ul className="mt-2 space-y-2.5">
                  {toolkit.map((u) => (
                    <li key={u.name} className="text-[12.5px] leading-snug text-slate-300">
                      <span className="font-semibold text-amber-200">{u.kind === 'cloud' ? '☁ ' : '🔓 '}{u.name}</span>
                      <span className="block">{u.summary}</span>
                      <ul className="mt-0.5 list-disc pl-4 text-slate-400">
                        {u.effects.map((e) => <li key={e}>{e}</li>)}
                      </ul>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {!advanced && !learning && (
              <p className="mt-3 border-t border-ink-700 pt-3 text-[12px] leading-snug text-slate-400">
                Beginner mode shows the essentials. Switch to <button type="button" className="font-semibold text-sky-300 underline" onClick={() => setMode('advanced')}>Advanced</button> for surface heating, inversions, the tropopause, moisture aloft and wind.
              </p>
            )}

            {!learning && (
            <section className="mt-4 space-y-2 border-t border-ink-700 pt-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Saved experiments</h3>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  setSaved(saveScenario(saveName, scenario))
                  setSaveName('')
                }}
              >
                <input
                  aria-label="Name for this experiment" placeholder="Name this experiment" value={saveName} maxLength={60}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-ink-600 bg-ink-900 px-2 py-1.5 text-[13px] text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button type="submit" className={btn}>Save</button>
              </form>
              {saved.length === 0 ? (
                <p className="text-[12px] text-slate-400">Nothing saved yet. Saved experiments stay in this browser.</p>
              ) : (
                <ul className="space-y-1">
                  {saved.map((sv) => (
                    <li key={sv.id} className="flex items-center gap-2 rounded-md bg-ink-900 px-2 py-1.5">
                      <button type="button" className="min-w-0 flex-1 truncate text-left text-[13px] text-sky-200 hover:underline" onClick={() => loadScenario(sv.scenario)} title={`Saved ${new Date(sv.savedAt).toLocaleString()}`}>
                        {sv.name}
                      </button>
                      <button type="button" aria-label={`Delete ${sv.name}`} className="rounded px-1.5 text-slate-400 hover:bg-ink-700 hover:text-white" onClick={() => setSaved(deleteSaved(sv.id))}>✕</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            )}
          </div>
        </aside>

        {/* ---------- Explanation ---------- */}
        <aside aria-label="Scientific explanation" className="order-3 lg:col-span-2 xl:col-span-1 desk:min-h-0">
          <div ref={explainRef} {...attentionBox(attention.active)} className={`thin-scroll scroll-mt-3 rounded-lg border border-ink-700 bg-ink-850 p-4 xl:sticky xl:top-3 xl:max-h-[calc(100vh-1.5rem)] xl:overflow-y-auto ${PANEL}`}>
            <ExplanationPanel model={model} explanation={explanation} parcelZM={z} units={units} advanced={advanced} hud={hud} attention={attention.active} baseline={baseline} />
          </div>
          <AttentionPointer target={explainRef} active={attention.active} />
        </aside>
      </main>
      )}

      <footer className="border-t border-ink-700 px-4 py-3 text-[12px] leading-snug text-slate-400 desk:py-2">
        SkyLab is a simplified educational model. It is not a weather forecast and must not be used for navigation or safety decisions. Check official marine forecasts before sailing.
      </footer>
    </div>
  )
}
