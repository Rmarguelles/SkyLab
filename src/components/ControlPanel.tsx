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
import { L } from '../i18n'

interface Props {
  scenario: Scenario
  onChange: (next: Scenario) => void
  /** Called when an input had to be corrected to stay physically possible. */
  onMoistureUpdate: (update: MoistureUpdate) => void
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
  const lockNote = L('Held fixed in this level.', 'Fijo en este nivel.')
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
    s.lapseRate < 4 ? L('very stable', 'muy estable') : s.lapseRate < 5.5 ? L('stable', 'estable') : s.lapseRate < 7 ? L('conditionally unstable', 'condicionalmente inestable') : s.lapseRate < 9.8 ? L('unstable for cloudy air', 'inestable para aire nuboso') : L('absolutely unstable', 'absolutamente inestable')

  return (
    <div className="space-y-4">
      <Section title={L('Surface air', 'Aire en superficie')}>
        {show('temp') && (
        <SliderControl
          label={L('Temperature', 'Temperatura')}
          tip={L('Air temperature at the surface. Warmer air has room for more water vapor, so warming the air lowers its relative humidity even though no water was removed.', 'Temperatura del aire en la superficie. El aire más cálido admite más vapor de agua, así que calentarlo baja su humedad relativa aunque no se haya quitado agua.')}
          value={toT(s.tempC)} min={toT(LIMITS.tempC.min)} max={toT(LIMITS.tempC.max)} step={tStep} unit={tUnit}
          disabled={isLocked('temp')} note={isLocked('temp') ? lockNote : undefined}
          onChange={(v) => onMoistureUpdate(setTemperature(s, fromT(v)))}
        />
        )}
        {show('moistureMode') && (
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[13px] text-slate-200">
            {L('Adjust moisture by', 'Ajustar la humedad con')}
            <InfoTip text={L('Temperature, dew point and relative humidity are one relationship, not three independent settings. Choose which one you want to control; the other is calculated. The one you choose is also the one held fixed when you change temperature.', 'La temperatura, el punto de rocío y la humedad relativa forman una sola relación, no tres ajustes independientes. Elige cuál quieres controlar; el otro se calcula. El que elijas es también el que se mantiene fijo cuando cambias la temperatura.')} />
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-md bg-ink-900 p-1 text-[13px]" role="radiogroup" aria-label={L('Moisture control', 'Control de humedad')}>
            {(['dewpoint', 'rh'] as const).map((m) => (
              <button
                key={m} type="button" role="radio" aria-checked={s.moistureMode === m}
                onClick={() => set({ moistureMode: m })}
                className={`rounded px-2 py-1 ${s.moistureMode === m ? 'bg-sky-600 font-semibold text-white' : 'text-slate-300 hover:bg-ink-700'}`}
              >
                {m === 'dewpoint' ? L('Dew point', 'Punto de rocío') : L('Relative humidity', 'Humedad relativa')}
              </button>
            ))}
          </div>
        </div>
        )}
        {show('dewPoint') && (
        <SliderControl
          label={L('Dew point', 'Punto de rocío')}
          tip={L('The temperature this air would have to be cooled to for it to become saturated. It measures how much water vapor is actually in the air. It can never be higher than the air temperature.', 'La temperatura a la que habría que enfriar este aire para que se sature. Mide cuánto vapor de agua hay realmente en el aire. Nunca puede ser mayor que la temperatura del aire.')}
          value={toT(s.dewPointC)} min={toT(LIMITS.dewPointC.min)} max={toT(s.tempC)} step={tStep} unit={tUnit}
          disabled={s.moistureMode !== 'dewpoint' || isLocked('dewPoint')}
          note={isLocked('dewPoint') ? lockNote : s.moistureMode !== 'dewpoint' ? L('Calculated from temperature and relative humidity.', 'Calculado a partir de la temperatura y la humedad relativa.') : undefined}
          onChange={(v) => onMoistureUpdate(setDewPoint(s, fromT(v)))}
        />
        )}
        {show('rh') && (
        <SliderControl
          label={L('Relative humidity', 'Humedad relativa')}
          tip={L('How full of water vapor the air is compared with the most it could hold at its present temperature. 100% means saturated. Truly 0% does not occur in real air, so the scale stops at 1%.', 'Qué tan lleno de vapor de agua está el aire comparado con lo máximo que podría contener a su temperatura actual. 100 % significa saturado. Un 0 % real no existe en el aire, así que la escala se detiene en 1 %.')}
          value={rh} min={LIMITS.rh.min} max={100} step={1} unit="%" digits={0}
          disabled={s.moistureMode !== 'rh' || isLocked('rh')}
          note={s.moistureMode !== 'rh' ? L('Calculated from temperature and dew point.', 'Calculado a partir de la temperatura y el punto de rocío.') : undefined}
          onChange={(v) => onMoistureUpdate(setRelativeHumidity(s, v))}
        />
        )}
        {show('pressure') && (
        <SliderControl
          label={L('Sea-level pressure', 'Presión a nivel del mar')}
          tip={L('Pressure at the surface. Pressure higher up is not set here — it is calculated from the weight of the air above each level. Note that one pressure value cannot tell you the wind; wind comes from pressure differences between places.', 'Presión en la superficie. La presión más arriba no se ajusta aquí: se calcula a partir del peso del aire que hay sobre cada nivel. Un solo valor de presión no te dice el viento; el viento viene de las diferencias de presión entre lugares.')}
          value={s.pressureHpa} min={LIMITS.pressureHpa.min} max={LIMITS.pressureHpa.max} step={1} unit="hPa"
          note={us ? `${hPaToInHg(s.pressureHpa).toFixed(2)} inHg` : undefined}
          onChange={(v) => set({ pressureHpa: v })}
        />
        )}
      </Section>

      <Section title={L('Atmosphere', 'Atmósfera')}>
        {show('lapse') && (
        <SliderControl
          label={advanced ? L('Environmental lapse rate', 'Gradiente térmico del ambiente') : L('Atmospheric stability (lapse rate)', 'Estabilidad atmosférica (gradiente térmico)')}
          tip={L('How quickly the surrounding air gets colder with height. A small value means a stable atmosphere that resists rising air. A large value means an unstable one. Compare it with how fast a rising parcel cools: about 9.8 °C/km when dry, roughly 4–7 °C/km inside a cloud.', 'Qué tan rápido se enfría el aire circundante con la altura. Un valor pequeño indica una atmósfera estable que frena el aire que sube. Un valor grande indica una inestable. Compáralo con lo rápido que se enfría una parcela al subir: unos 9.8 °C/km cuando está seca, aproximadamente 4–7 °C/km dentro de una nube.')}
          value={toLapse(s.lapseRate)} min={0} max={toLapse(LIMITS.lapseRate.max)} step={0.1} unit={lapseUnit}
          note={L(`Cooling with height: ${stabilityWord}.`, `Enfriamiento con la altura: ${stabilityWord}.`)}
          onChange={(v) => set({ lapseRate: fromLapse(v) })}
        />
        )}
      </Section>

      <Section title={L('Lifting the parcel', 'Elevar la parcela')}>
        {show('lift') && (
        <SliderControl
          label={L('Parcel lifting height', 'Altura de ascenso de la parcela')}
          tip={L('How high an outside force (a front, converging winds, rising terrain) carries the parcel. In buoyant mode this is not yours to choose: the parcel goes only as high as its own buoyancy takes it.', 'Hasta dónde sube la parcela por una fuerza externa (un frente, vientos que convergen, terreno que se eleva). En modo de flotación no lo eliges tú: la parcela sube solo hasta donde la lleva su propia flotación.')}
          value={toH(buoyant ? naturalTopKm : s.liftHeightKm)} min={0} max={toH(LIMITS.liftHeightKm.max)} step={us ? 0.5 : 0.1} unit={hUnit}
          disabled={buoyant}
          note={buoyant ? L('Set by buoyancy in buoyant mode. Switch to forced lifting to choose a height.', 'En modo de flotación lo decide la flotación. Cambia a ascenso forzado para elegir una altura.') : undefined}
          onChange={(v) => set({ liftHeightKm: fromH(v) })}
        />
        )}
      </Section>

      {(advanced || only) && (
        <>
          <Section title={L('Surface heating', 'Calentamiento de la superficie')}>
            {show('heating') && (
            <SliderControl
              label={L('Parcel warming from surface heating', 'Calentamiento de la parcela por la superficie')}
              tip={L('Sun-heated ground warms the air touching it, so a parcel can start a little warmer than the air around it. That head start is what launches a thermal. It adds heat but no water vapor.', 'El suelo calentado por el sol calienta el aire que lo toca, así que una parcela puede empezar un poco más cálida que el aire a su alrededor. Esa ventaja es lo que dispara una térmica. Agrega calor, pero no vapor de agua.')}
              value={toDT(s.heatingExcessC)} min={0} max={toDT(LIMITS.heatingExcessC.max)} step={us ? 0.5 : 0.1} unit={tUnit}
              onChange={(v) => set({ heatingExcessC: fromDT(v) })}
            />
            )}
          </Section>

          <Section title={L('Temperature inversion', 'Inversión térmica')} hidden={!show('inversion')}>
            <label className="flex items-center gap-2 text-[13px] text-slate-200">
              <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={s.inversionEnabled} onChange={(e) => set({ inversionEnabled: e.target.checked })} />
              {L('Add an inversion layer', 'Agregar una capa de inversión')}
              <InfoTip text={L(`A layer where the air gets warmer with height instead of colder. Rising parcels meet air that is warmer and lighter than they are, so the inversion acts as a lid. The layer is ${INVERSION_THICKNESS_KM * 1000} m thick in this version.`, `Una capa donde el aire se calienta con la altura en vez de enfriarse. Las parcelas que suben encuentran aire más cálido y liviano que ellas, así que la inversión actúa como una tapa. En esta versión la capa tiene ${INVERSION_THICKNESS_KM * 1000} m de espesor.`)} />
            </label>
            {s.inversionEnabled && (
              <>
                <SliderControl
                  label={L('Inversion base altitude', 'Altura de la base de la inversión')}
                  tip={L('Height of the bottom of the warm layer.', 'Altura de la parte inferior de la capa cálida.')}
                  value={toH(s.inversionBaseKm)} min={0} max={toH(LIMITS.inversionBaseKm.max)} step={us ? 0.5 : 0.1} unit={hUnit}
                  note={s.inversionBaseKm + INVERSION_THICKNESS_KM >= s.tropopauseKm ? L('Ignored: it must lie below the tropopause.', 'Se ignora: debe estar por debajo de la tropopausa.') : undefined}
                  onChange={(v) => set({ inversionBaseKm: fromH(v) })}
                />
                <SliderControl
                  label={L('Inversion strength', 'Intensidad de la inversión')}
                  tip={L('How much warmer the top of the layer is than its base. Stronger inversions stop more energetic parcels.', 'Cuánto más cálida está la parte superior de la capa que su base. Las inversiones más fuertes detienen parcelas con más energía.')}
                  value={toDT(s.inversionStrengthC)} min={toDT(LIMITS.inversionStrengthC.min)} max={toDT(LIMITS.inversionStrengthC.max)} step={us ? 1 : 0.5} unit={tUnit}
                  onChange={(v) => set({ inversionStrengthC: fromDT(v) })}
                />
                <label className="flex items-center gap-2 text-[13px] text-slate-200">
                  <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={!s.lowLevelLapseLinked} onChange={(e) => set({ lowLevelLapseLinked: !e.target.checked })} />
                  {L('Different lapse rate below the inversion', 'Otro gradiente térmico debajo de la inversión')}
                  <InfoTip text={L('Air beneath an inversion is often stirred by heating and wind until it cools with height almost as fast as a rising dry parcel (a \'well-mixed\' layer, 8–9.8 °C/km). Turn this on to give that layer its own lapse rate.', 'El aire debajo de una inversión suele mezclarse por el calentamiento y el viento hasta que se enfría con la altura casi tan rápido como una parcela seca que sube (una capa «bien mezclada», 8–9.8 °C/km). Actívalo para darle a esa capa su propio gradiente térmico.')} />
                </label>
                {!s.lowLevelLapseLinked && (
                  <SliderControl
                    label={L('Lapse rate below inversion', 'Gradiente térmico debajo de la inversión')}
                    tip={L('Cooling rate of the surrounding air between the surface and the inversion base.', 'Ritmo de enfriamiento del aire circundante entre la superficie y la base de la inversión.')}
                    value={toLapse(s.lowLevelLapse)} min={0} max={toLapse(LIMITS.lapseRate.max)} step={0.1} unit={lapseUnit}
                    onChange={(v) => set({ lowLevelLapse: fromLapse(v) })}
                  />
                )}
              </>
            )}
          </Section>

          <Section title={L('Upper atmosphere', 'Atmósfera superior')}>
            {show('tropopause') && (
            <SliderControl
              label={L('Tropopause altitude', 'Altura de la tropopausa')}
              tip={L('The top of the weather layer. Above it, in the stratosphere, temperature stops falling and then rises with height, which makes it extremely stable. It is higher in warm tropical air (about 16 km) and lower in cold air (about 9 km).', 'El techo de la capa donde ocurre el tiempo. Por encima, en la estratosfera, la temperatura deja de bajar y luego sube con la altura, lo que la hace extremadamente estable. Está más alta en aire tropical cálido (unos 16 km) y más baja en aire frío (unos 9 km).')}
              value={toH(s.tropopauseKm)} min={toH(LIMITS.tropopauseKm.min)} max={toH(LIMITS.tropopauseKm.max)} step={us ? 1 : 0.5} unit={hUnit}
              onChange={(v) => set({ tropopauseKm: fromH(v) })}
            />
            )}
          </Section>

          <Section title={L('Moisture aloft', 'Humedad en altura')} badge={<Provenance kind="input" />} hidden={!show('moistureAloft')}>
            <p className="text-[11px] leading-snug text-slate-400">
              {L('Humidity of the surrounding air above the surface. Surface humidity cannot tell you this, so you set it. In this version it affects air density (buoyancy), whether capped cloud spreads into a layer, and the humidity graph.', 'Humedad del aire circundante por encima de la superficie. La humedad en la superficie no te dice esto, así que la eliges tú. En esta versión afecta la densidad del aire (la flotación), si una nube tapada se extiende en capa, y la gráfica de humedad.')}
            </p>
            {([
              ['rhLow', L('Low levels (≈1 km)', 'Niveles bajos (≈1 km)')],
              ['rhMid', L('Middle levels (≈4.5 km)', 'Niveles medios (≈4.5 km)')],
              ['rhHigh', L('High levels (≈10 km)', 'Niveles altos (≈10 km)')],
            ] as const).map(([key, label]) => (
              <SliderControl
                key={key} label={label}
                tip={L('Relative humidity of the environment at this level; values in between are interpolated.', 'Humedad relativa del ambiente a este nivel; los valores intermedios se interpolan.')}
                value={s[key]} min={LIMITS.envRh.min} max={100} step={1} unit="%" digits={0}
                onChange={(v) => set({ [key]: v } as Partial<Scenario>)}
              />
            ))}
          </Section>

          <Section title={L('Wind', 'Viento')} badge={<Provenance kind="input" />} hidden={!show('wind')}>
            <p className="text-[11px] leading-snug text-slate-400">
              {L('These arrows are drawn exactly as you set them. SkyLab does not calculate wind: that needs pressure differences between places, which a single column of air does not have.', 'Estas flechas se dibujan exactamente como las ajustas. SkyLab no calcula el viento: para eso hacen falta diferencias de presión entre lugares, y una sola columna de aire no las tiene.')}
            </p>
            <SliderControl
              label={L('Surface wind speed', 'Velocidad del viento en superficie')} tip={L('Wind speed near the surface. Knots are the default because they are what sailors and marine forecasts use.', 'Velocidad del viento cerca de la superficie. Los nudos son la unidad predeterminada porque es la que usan los navegantes y los pronósticos marinos.')}
              value={toW(s.windSpeedKt)} min={0} max={Math.round(toW(LIMITS.windSpeedKt.max))} step={1} unit={windUnitLabel[windUnit]}
              onChange={(v) => set({ windSpeedKt: fromW(v) })}
            />
            <SliderControl
              label={L('Surface wind direction', 'Dirección del viento en superficie')} tip={L('The direction the wind blows FROM, in degrees clockwise from north. 180° is a south wind, blowing toward the north.', 'La dirección DESDE la que sopla el viento, en grados en el sentido del reloj desde el norte. 180° es viento del sur, que sopla hacia el norte.')}
              value={s.windDirDeg} min={0} max={360} step={5} unit="°" digits={0}
              note={L(`From the ${compassPoint(s.windDirDeg)}.`, `Del ${compassPoint(s.windDirDeg)}.`)}
              onChange={(v) => set({ windDirDeg: v })}
            />
            <SliderControl
              label={L('Wind speed near 10 km', 'Velocidad del viento cerca de 10 km')} tip={L('Wind speed in the upper troposphere. Arrows at levels in between are interpolated for display.', 'Velocidad del viento en la troposfera alta. Las flechas en los niveles intermedios se interpolan para el dibujo.')}
              value={toW(s.upperWindSpeedKt)} min={0} max={Math.round(toW(LIMITS.upperWindSpeedKt.max))} step={1} unit={windUnitLabel[windUnit]}
              onChange={(v) => set({ upperWindSpeedKt: fromW(v) })}
            />
            <SliderControl
              label={L('Wind direction near 10 km', 'Dirección del viento cerca de 10 km')} tip={L('The direction the upper-level wind blows FROM.', 'La dirección DESDE la que sopla el viento en altura.')}
              value={s.upperWindDirDeg} min={0} max={360} step={5} unit="°" digits={0}
              note={L(`From the ${compassPoint(s.upperWindDirDeg)}.`, `Del ${compassPoint(s.upperWindDirDeg)}.`)}
              onChange={(v) => set({ upperWindDirDeg: v })}
            />
          </Section>
        </>
      )}
    </div>
  )
}
