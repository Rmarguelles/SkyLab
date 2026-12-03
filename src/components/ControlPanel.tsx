import { Children, type ReactNode } from 'react'
import type { ControlKey } from '../learn/levels'
import { relativeHumidity } from '../physics/moisture'
import { cToF, compassPoint, deltaCToF, deltaFToC, fToC, hPaToInHg, ktToMph, ktToMs, mToFt, mphToKt, msToKt, ftToM } from '../physics/units'
import {
  INVERSION_THICKNESS_KM, LIMITS, setDewPoint, setRelativeHumidity, setTemperature, type MoistureUpdate,
} from '../scenario/constraints'
import type { Scenario } from '../scenario/types'
import { windUnitLabel, type UnitSystem, type WindUnit } from '../ui/format'
import { InfoTip } from './InfoTip'
import { Provenance } from './Provenance'
import { SliderControl } from './SliderControl'

interface Props {
  scenario: Scenario
  onChange: (next: Scenario) => void
  /** Called when an input had to be corrected to stay physically possible. `source` names the control. */
  onMoistureUpdate: (update: MoistureUpdate, source: 'temp' | 'dewPoint' | 'rh') => void
  units: UnitSystem
  windUnit: WindUnit
  advanced: boolean
  /** In buoyant mode the lift height is decided by the physics, not the user. */
  naturalTopKm: number
  /** Learn mode: show only these controls (plus `locked`). Omit to show everything. */
  only?: ControlKey[] | null
  /** Learn mode: controls that are visible for reference but cannot be changed. */
  locked?: ControlKey[]
}

function Section({ title, children, badge, hidden }: { title: string; children: ReactNode; badge?: ReactNode; hidden?: boolean }) {
  // A section with nothing visible inside it disappears entirely.
  if (hidden || Children.toArray(children).length === 0) return null
  return (
    <section className="space-y-3 border-t border-ink-700 pt-3 first:border-t-0 first:pt-0">
      <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
        {badge}
      </h3>
      {children}
    </section>
  )
}

export function ControlPanel({ scenario: s, onChange, onMoistureUpdate, units, windUnit, advanced, naturalTopKm, only, locked }: Props) {
  const isLocked = (k: ControlKey): boolean => locked?.includes(k) ?? false
  const show = (k: ControlKey): boolean => !only || only.includes(k) || isLocked(k)
  const lockNote = 'Held fixed in this level.'
  const us = units === 'us'
  const tUnit = us ? '°F' : '°C'
  const toT = (c: number) => (us ? cToF(c) : c)
  const fromT = (v: number) => (us ? fToC(v) : v)
  const toDT = (c: number) => (us ? deltaCToF(c) : c)
  const fromDT = (v: number) => (us ? deltaFToC(v) : v)
  // Heights: km or thousands of feet.
  const hUnit = us ? 'kft' : 'km'
  const toH = (km: number) => (us ? mToFt(km * 1000) / 1000 : km)
  const fromH = (v: number) => (us ? ftToM(v * 1000) / 1000 : v)
  // Lapse rate: °C/km or °F per 1000 ft.
  const lapseUnit = us ? '°F/kft' : '°C/km'
  const toLapse = (c: number) => (us ? c * 1.8 * 0.3048 : c)
  const fromLapse = (v: number) => (us ? v / (1.8 * 0.3048) : v)
  const toW = (kt: number) => (windUnit === 'kt' ? kt : windUnit === 'mph' ? ktToMph(kt) : ktToMs(kt))
  const fromW = (v: number) => (windUnit === 'kt' ? v : windUnit === 'mph' ? mphToKt(v) : msToKt(v))
  const set = (patch: Partial<Scenario>) => onChange({ ...s, ...patch })
  const rh = relativeHumidity(s.tempC, s.dewPointC)
  const tStep = us ? 1 : 0.5
  const buoyant = s.liftMode === 'buoyant'

  const stabilityWord =
    s.lapseRate < 4 ? 'very stable' : s.lapseRate < 5.5 ? 'stable' : s.lapseRate < 7 ? 'conditionally unstable' : s.lapseRate < 9.8 ? 'unstable for cloudy air' : 'absolutely unstable'

  return (
    <div className="space-y-4">
      <Section title="Surface air">
        {show('temp') && (
        <SliderControl
          label="Temperature"
          tip="Air temperature at the surface. Warmer air has room for more water vapor, so warming the air lowers its relative humidity even though no water was removed."
          value={toT(s.tempC)} min={toT(LIMITS.tempC.min)} max={toT(LIMITS.tempC.max)} step={tStep} unit={tUnit}
          disabled={isLocked('temp')} note={isLocked('temp') ? lockNote : undefined}
          onChange={(v) => onMoistureUpdate(setTemperature(s, fromT(v)), 'temp')}
        />
        )}
        {show('moistureMode') && (
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[13px] text-slate-200">
            Adjust moisture by
            <InfoTip text="Temperature, dew point and relative humidity are one relationship, not three independent settings. Choose which one you want to control; the other is calculated. The one you choose is also the one held fixed when you change temperature." />
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-md bg-ink-900 p-1 text-[13px]" role="radiogroup" aria-label="Moisture control">
            {(['dewpoint', 'rh'] as const).map((m) => (
              <button
                key={m} type="button" role="radio" aria-checked={s.moistureMode === m}
                onClick={() => set({ moistureMode: m })}
                className={`rounded px-2 py-1 ${s.moistureMode === m ? 'bg-sky-600 font-semibold text-white' : 'text-slate-300 hover:bg-ink-700'}`}
              >
                {m === 'dewpoint' ? 'Dew point' : 'Relative humidity'}
              </button>
            ))}
          </div>
        </div>
        )}
        {show('dewPoint') && (
        <SliderControl
          label="Dew point"
          tip="The temperature this air would have to be cooled to for it to become saturated. It measures how much water vapor is actually in the air. It can never be higher than the air temperature."
          value={toT(s.dewPointC)} min={toT(LIMITS.dewPointC.min)} max={toT(s.tempC)} step={tStep} unit={tUnit}
          disabled={s.moistureMode !== 'dewpoint' || isLocked('dewPoint')}
          note={isLocked('dewPoint') ? lockNote : s.moistureMode !== 'dewpoint' ? 'Calculated from temperature and relative humidity.' : undefined}
          onChange={(v) => onMoistureUpdate(setDewPoint(s, fromT(v)), 'dewPoint')}
        />
        )}
        {show('rh') && (
        <SliderControl
          label="Relative humidity"
          tip="How full of water vapor the air is compared with the most it could hold at its present temperature. 100% means saturated. Truly 0% does not occur in real air, so the scale stops at 1%."
          value={rh} min={LIMITS.rh.min} max={100} step={1} unit="%" digits={0}
          disabled={s.moistureMode !== 'rh' || isLocked('rh')}
          note={s.moistureMode !== 'rh' ? 'Calculated from temperature and dew point.' : undefined}
          onChange={(v) => onMoistureUpdate(setRelativeHumidity(s, v), 'rh')}
        />
        )}
        {show('pressure') && (
        <SliderControl
          label="Sea-level pressure"
          tip="Pressure at the surface. Pressure higher up is not set here — it is calculated from the weight of the air above each level. Note that one pressure value cannot tell you the wind; wind comes from pressure differences between places."
          value={s.pressureHpa} min={LIMITS.pressureHpa.min} max={LIMITS.pressureHpa.max} step={1} unit="hPa"
          note={us ? `${hPaToInHg(s.pressureHpa).toFixed(2)} inHg` : undefined}
          onChange={(v) => set({ pressureHpa: v })}
        />
        )}
      </Section>

      <Section title="Atmosphere">
        {show('lapse') && (
        <SliderControl
          label={advanced ? 'Environmental lapse rate' : 'Atmospheric stability (lapse rate)'}
          tip="How quickly the surrounding air gets colder with height. A small value means a stable atmosphere that resists rising air. A large value means an unstable one. Compare it with how fast a rising parcel cools: about 9.8 °C/km when dry, roughly 4–7 °C/km inside a cloud."
          value={toLapse(s.lapseRate)} min={0} max={toLapse(LIMITS.lapseRate.max)} step={0.1} unit={lapseUnit}
          note={`Cooling with height: ${stabilityWord}.`}
          onChange={(v) => set({ lapseRate: fromLapse(v) })}
        />
        )}
      </Section>

      <Section title="Lifting the parcel">
        {show('lift') && (
        <SliderControl
          label="Parcel lifting height"
          tip="How high an outside force (a front, converging winds, rising terrain) carries the parcel. In buoyant mode this is not yours to choose: the parcel goes only as high as its own buoyancy takes it."
          value={toH(buoyant ? naturalTopKm : s.liftHeightKm)} min={0} max={toH(LIMITS.liftHeightKm.max)} step={us ? 0.5 : 0.1} unit={hUnit}
          disabled={buoyant}
          note={buoyant ? 'Set by buoyancy in buoyant mode. Switch to forced lifting to choose a height.' : undefined}
          onChange={(v) => set({ liftHeightKm: fromH(v) })}
        />
        )}
      </Section>

      {(advanced || only) && (
        <>
          <Section title="Surface heating">
            {show('heating') && (
            <SliderControl
              label="Parcel warming from surface heating"
              tip="Sun-heated ground warms the air touching it, so a parcel can start a little warmer than the air around it. That head start is what launches a thermal. It adds heat but no water vapor."
              value={toDT(s.heatingExcessC)} min={0} max={toDT(LIMITS.heatingExcessC.max)} step={us ? 0.5 : 0.1} unit={tUnit}
              onChange={(v) => set({ heatingExcessC: fromDT(v) })}
            />
            )}
          </Section>

          <Section title="Temperature inversion" hidden={!show('inversion')}>
            <label className="flex items-center gap-2 text-[13px] text-slate-200">
              <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={s.inversionEnabled} onChange={(e) => set({ inversionEnabled: e.target.checked })} />
              Add an inversion layer
              <InfoTip text={`A layer where the air gets warmer with height instead of colder. Rising parcels meet air that is warmer and lighter than they are, so the inversion acts as a lid. The layer is ${INVERSION_THICKNESS_KM * 1000} m thick in this version.`} />
            </label>
            {s.inversionEnabled && (
              <>
                <SliderControl
                  label="Inversion base altitude"
                  tip="Height of the bottom of the warm layer."
                  value={toH(s.inversionBaseKm)} min={0} max={toH(LIMITS.inversionBaseKm.max)} step={us ? 0.5 : 0.1} unit={hUnit}
                  note={s.inversionBaseKm + INVERSION_THICKNESS_KM >= s.tropopauseKm ? 'Ignored: it must lie below the tropopause.' : undefined}
                  onChange={(v) => set({ inversionBaseKm: fromH(v) })}
                />
                <SliderControl
                  label="Inversion strength"
                  tip="How much warmer the top of the layer is than its base. Stronger inversions stop more energetic parcels."
                  value={toDT(s.inversionStrengthC)} min={toDT(LIMITS.inversionStrengthC.min)} max={toDT(LIMITS.inversionStrengthC.max)} step={us ? 1 : 0.5} unit={tUnit}
                  onChange={(v) => set({ inversionStrengthC: fromDT(v) })}
                />
                <label className="flex items-center gap-2 text-[13px] text-slate-200">
                  <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={!s.lowLevelLapseLinked} onChange={(e) => set({ lowLevelLapseLinked: !e.target.checked })} />
                  Different lapse rate below the inversion
                  <InfoTip text="Air beneath an inversion is often stirred by heating and wind until it cools with height almost as fast as a rising dry parcel (a 'well-mixed' layer, 8–9.8 °C/km). Turn this on to give that layer its own lapse rate." />
                </label>
                {!s.lowLevelLapseLinked && (
                  <SliderControl
                    label="Lapse rate below inversion"
                    tip="Cooling rate of the surrounding air between the surface and the inversion base."
                    value={toLapse(s.lowLevelLapse)} min={0} max={toLapse(LIMITS.lapseRate.max)} step={0.1} unit={lapseUnit}
                    onChange={(v) => set({ lowLevelLapse: fromLapse(v) })}
                  />
                )}
              </>
            )}
          </Section>

          <Section title="Upper atmosphere">
            {show('tropopause') && (
            <SliderControl
              label="Tropopause altitude"
              tip="The top of the weather layer. Above it, in the stratosphere, temperature stops falling and then rises with height, which makes it extremely stable. It is higher in warm tropical air (about 16 km) and lower in cold air (about 9 km)."
              value={toH(s.tropopauseKm)} min={toH(LIMITS.tropopauseKm.min)} max={toH(LIMITS.tropopauseKm.max)} step={us ? 1 : 0.5} unit={hUnit}
              onChange={(v) => set({ tropopauseKm: fromH(v) })}
            />
            )}
          </Section>

          <Section title="Moisture aloft" badge={<Provenance kind="input" />} hidden={!show('moistureAloft')}>
            <p className="text-[11px] leading-snug text-slate-400">
              Humidity of the surrounding air above the surface. Surface humidity cannot tell you this, so you set it. In this version it affects air density (buoyancy), whether capped cloud spreads into a layer, and the humidity graph.
            </p>
            {([
              ['rhLow', 'Low levels (≈1 km)'],
              ['rhMid', 'Middle levels (≈4.5 km)'],
              ['rhHigh', 'High levels (≈10 km)'],
            ] as const).map(([key, label]) => (
              <SliderControl
                key={key} label={label}
                tip="Relative humidity of the environment at this level; values in between are interpolated."
                value={s[key]} min={LIMITS.envRh.min} max={100} step={1} unit="%" digits={0}
                onChange={(v) => set({ [key]: v } as Partial<Scenario>)}
              />
            ))}
          </Section>

          <Section title="Wind" badge={<Provenance kind="input" />} hidden={!show('wind')}>
            <p className="text-[11px] leading-snug text-slate-400">
              These arrows are drawn exactly as you set them. SkyLab does not calculate wind: that needs pressure differences between places, which a single column of air does not have.
            </p>
            <SliderControl
              label="Surface wind speed" tip="Wind speed near the surface. Knots are the default because they are what sailors and marine forecasts use."
              value={toW(s.windSpeedKt)} min={0} max={Math.round(toW(LIMITS.windSpeedKt.max))} step={1} unit={windUnitLabel[windUnit]}
              onChange={(v) => set({ windSpeedKt: fromW(v) })}
            />
            <SliderControl
              label="Surface wind direction" tip="The direction the wind blows FROM, in degrees clockwise from north. 180° is a south wind, blowing toward the north."
              value={s.windDirDeg} min={0} max={360} step={5} unit="°" digits={0}
              note={`From the ${compassPoint(s.windDirDeg)}.`}
              onChange={(v) => set({ windDirDeg: v })}
            />
            <SliderControl
              label="Wind speed near 10 km" tip="Wind speed in the upper troposphere. Arrows at levels in between are interpolated for display."
              value={toW(s.upperWindSpeedKt)} min={0} max={Math.round(toW(LIMITS.upperWindSpeedKt.max))} step={1} unit={windUnitLabel[windUnit]}
              onChange={(v) => set({ upperWindSpeedKt: fromW(v) })}
            />
            <SliderControl
              label="Wind direction near 10 km" tip="The direction the upper-level wind blows FROM."
              value={s.upperWindDirDeg} min={0} max={360} step={5} unit="°" digits={0}
              note={`From the ${compassPoint(s.upperWindDirDeg)}.`}
              onChange={(v) => set({ upperWindDirDeg: v })}
            />
          </Section>
        </>
      )}
    </div>
  )
}
