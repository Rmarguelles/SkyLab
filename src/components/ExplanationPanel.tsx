import type { ReactNode } from 'react'
import type { Explanation, Topic } from '../explain/explain'
import type { HudKey } from '../learn/levels'
import type { ModelResult } from '../physics/model'
import { DRY_ADIABATIC_LAPSE } from '../physics/constants'
import { NEUTRAL_BAND_C } from '../physics/parcel'
import { fmtAlt, fmtLapse, fmtPercent, fmtPressure, fmtTemp, fmtTempDelta, type UnitSystem } from '../ui/format'
import { InfoTip } from './InfoTip'
import { Provenance, ProvenanceLegend, type ProvenanceKind } from './Provenance'
import { L } from '../i18n'

interface Props {
  model: ModelResult
  explanation: Explanation
  parcelZM: number
  units: UnitSystem
  advanced: boolean
  /** Which pieces of information have been introduced so far. */
  hud: Set<HudKey>
}

function Row({ label, value, kind, tip, tone, badge = true }: { label: string; value: ReactNode; kind: ProvenanceKind; tip?: string; tone?: 'good' | 'warn' | 'cold'; badge?: boolean }) {
  const color = tone === 'good' ? 'text-orange-300' : tone === 'cold' ? 'text-sky-300' : tone === 'warn' ? 'text-amber-300' : 'text-white'
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink-700/70 py-1.5 last:border-b-0">
      <dt className="flex items-center gap-1.5 text-[13px] text-slate-300">
        {label}
        {tip && <InfoTip text={tip} />}
      </dt>
      <dd className="flex items-center gap-2 text-right">
        <span className={`text-[13px] font-semibold tabular-nums ${color}`}>{value}</span>
        {badge && <Provenance kind={kind} />}
      </dd>
    </div>
  )
}

const TOPIC_NEEDS: Partial<Record<Topic, HudKey>> = {
  humidity: 'humidity', lcl: 'lcl', latent: 'cooling', freezing: 'freezing', lifting: 'development', cloud: 'cloudForm',
}

export function ExplanationPanel({ model, explanation, parcelZM, units, advanced, hud }: Props) {
  const has = (k: HudKey): boolean => hud.has(k)
  // Trust labels appear once there is enough on screen for them to matter.
  const badge = has('development')
  const paragraphs = explanation.paragraphs.filter((p) => {
    const need = TOPIC_NEEDS[p.topic]
    return !need || has(need)
  })
  const lv = explanation.parcel
  const st = model.stability
  const lighter = lv.virtualExcessC > NEUTRAL_BAND_C
  const heavier = lv.virtualExcessC < -NEUTRAL_BAND_C
  const densityPct = (lv.densityRatio - 1) * 100
  const condensing = lv.saturated && parcelZM > 0 ? true : lv.saturated
  const dev = explanation.development
  const devColor = dev.tone === 'good' ? 'border-orange-400/60 bg-orange-500/10' : dev.tone === 'warn' ? 'border-amber-400/60 bg-amber-500/10' : 'border-ink-600 bg-ink-850'

  return (
    <div className="space-y-4">
      <section aria-live="polite">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">{L('What is happening, and why', 'Qué está pasando y por qué')}</h2>
        <p className="mt-1 text-lg font-semibold leading-snug text-white">{explanation.headline}</p>
        <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-200">
          {paragraphs.map((p, i) => (
            <p key={i}>{p.text}</p>
          ))}
        </div>
      </section>

      {has('development') && (
      <section className={`rounded-lg border p-3 ${devColor}`}>
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">{L('Can it keep growing upward?', '¿Puede seguir creciendo hacia arriba?')}</h3>
        <p className="mt-0.5 text-[15px] font-semibold text-white">{dev.answer}</p>
        <p className="text-[13px] leading-snug text-slate-200">{dev.detail}</p>
      </section>
      )}

      <section>
        <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{L('Live numbers at', 'Valores en vivo a')} {fmtAlt(parcelZM, units)}</h3>
        <dl>
          <Row badge={badge} label={L('Parcel temperature', 'Temperatura de la parcela')} value={fmtTemp(lv.tempC, units)} kind="calculated"
            tip={L('Follows the dry adiabat (about 9.8 °C/km) until saturation, then the moist adiabat.', 'Sigue la adiabática seca (unos 9.8 °C/km) hasta saturarse, y luego la adiabática húmeda.')} />
          <Row badge={badge} label={L('Environment temperature', 'Temperatura del ambiente')} value={fmtTemp(lv.envTempC, units)} kind="input"
            tip={L('Temperature of the surrounding air at the parcel\'s height, from the profile you set with the lapse-rate, inversion and tropopause controls.', 'Temperatura del aire circundante a la altura de la parcela, según el perfil que ajustas con los controles de gradiente térmico, inversión y tropopausa.')} />
          {has('pressure') && <Row badge={badge} label={L('Pressure', 'Presión')} value={fmtPressure(lv.pressureHpa, units)} kind="calculated"
            tip={L('Hydrostatic pressure: sea-level pressure reduced by the weight of the air below this height, integrated through the temperature profile.', 'Presión hidrostática: la presión a nivel del mar menos el peso del aire por debajo de esta altura, integrada a lo largo del perfil de temperatura.')} />}
          {has('humidity') && <Row badge={badge} label={L('Parcel dew point', 'Punto de rocío de la parcela')} value={fmtTemp(lv.dewPointC, units)} kind="calculated"
            tip={L('Falls about 1.8 °C/km as the parcel rises, because expansion lowers the vapor pressure even though no vapor is lost.', 'Baja unos 1.8 °C/km mientras la parcela sube, porque la expansión reduce la presión de vapor aunque no se pierda vapor.')} />}
          {has('humidity') && <Row badge={badge} label={L('Parcel relative humidity', 'Humedad relativa de la parcela')} value={fmtPercent(lv.rh)} kind="calculated" />}
          {has('lcl') && <Row badge={badge} label={L('Condensation occurring', '¿Hay condensación?')} value={condensing ? L(`Yes — ${lv.liquidGKg.toFixed(2)} g/kg liquid`, `Sí — ${lv.liquidGKg.toFixed(2)} g/kg de líquido`) : 'No'} kind="calculated" tone={condensing ? 'cold' : undefined}
            tip={L('Condensation happens when the parcel\'s vapor pressure reaches the saturation vapor pressure at its temperature.', 'La condensación ocurre cuando la presión de vapor de la parcela alcanza la presión de vapor de saturación a su temperatura.')} />}
          {has('cooling') && <Row badge={badge} label={L('Parcel cooling rate here', 'Ritmo de enfriamiento de la parcela aquí')} value={fmtLapse(lv.lapseRateCPerKm, units)} kind="calculated"
            tip={L(`Dry adiabatic rate is ${fmtLapse(DRY_ADIABATIC_LAPSE * 1000, units)}. Inside cloud the rate is smaller because condensation releases latent heat; how much smaller depends on temperature and pressure.`, `El ritmo adiabático seco es ${fmtLapse(DRY_ADIABATIC_LAPSE * 1000, units)}. Dentro de la nube el ritmo es menor porque la condensación libera calor latente; cuánto menor depende de la temperatura y la presión.`)} />}
          {has('density') && <Row badge={badge} label={L('Density vs surrounding air', 'Densidad vs. aire circundante')}
            value={`${densityPct > 0 ? '+' : densityPct < 0 ? '−' : ''}${Math.abs(densityPct).toFixed(2)}%`}
            kind="calculated" tone={lighter ? 'good' : heavier ? 'cold' : undefined}
            tip={L('Parcel density compared with the environment at the same pressure, using virtual temperature so that humidity is accounted for. Negative means lighter.', 'Densidad de la parcela comparada con el ambiente a la misma presión, usando la temperatura virtual para tomar en cuenta la humedad. Negativo significa más liviana.')} />}
          <Row badge={badge} label={L('Buoyancy', 'Flotación')} value={lighter ? L('Positive (rises)', 'Positiva (sube)') : heavier ? L('Negative (sinks)', 'Negativa (baja)') : L('Neutral', 'Neutra')} kind="calculated" tone={lighter ? 'good' : heavier ? 'cold' : undefined} />
          {has('lcl') && <Row badge={badge} label={L('Estimated cloud base (LCL)', 'Base estimada de la nube (NCE)')} value={model.lclM === null ? L('None', 'Ninguna') : fmtAlt(model.lclM, units)} kind="calculated"
            tip={L('Lifting condensation level: the height at which this surface parcel, lifted without mixing, becomes saturated. It is not necessarily the base of every cloud in a real sky.', 'Nivel de condensación por elevación: la altura a la que esta parcela de superficie, elevada sin mezclarse, se satura. No es necesariamente la base de todas las nubes en un cielo real.')} />}
          {has('freezing') && <Row badge={badge} label={L('Freezing level', 'Nivel de congelación')} value={model.freezingLevelM === null ? L('At the surface', 'En la superficie') : fmtAlt(model.freezingLevelM, units)} kind="calculated" />}
          {has('cloudForm') && <Row badge={badge} label={L('Cloud form', 'Forma de nube')} value={explanation.cloud.name} kind="illustration"
            tip={L('Base and top heights are calculated; the name is chosen by simple documented rules about depth, buoyancy and temperature.', 'Las alturas de base y cima se calculan; el nombre se elige con reglas sencillas y documentadas sobre espesor, flotación y temperatura.')} />}
        </dl>
      </section>

      {has('lclCompare') && (
      <section>
        <h3 className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {L('Three ways to estimate cloud base', 'Tres formas de estimar la base de la nube')}
          <InfoTip text={L('All three estimate the condensation level of a lifted surface parcel. They agree closely, which is why the quick rule of thumb is useful on the water.', 'Las tres estiman el nivel de condensación de una parcela de superficie elevada. Coinciden mucho, por eso la regla práctica rápida es útil en el agua.')} />
        </h3>
        <dl>
          <Row badge={badge} label={L('SkyLab model', 'Modelo SkyLab')} value={model.lclM === null ? L('None', 'Ninguna') : fmtAlt(model.lclM, units)} kind="calculated" />
          <Row badge={badge} label={L('Bolton (1980) formula', 'Fórmula de Bolton (1980)')} value={fmtAlt(model.lclBolton.heightM, units)} kind="approximation" />
          <Row badge={badge} label={units === 'us' ? L('Rule of thumb: 228 ft per °F of spread', 'Regla práctica: 228 ft por °F de diferencia') : L('Rule of thumb: 125 m per °C of spread', 'Regla práctica: 125 m por °C de diferencia')}
            value={fmtAlt(model.lclRuleM, units)} kind="approximation"
            tip={L(`Spread = parcel temperature − dew point = ${fmtTempDelta(model.parcelStartTempC - model.scenario.dewPointC, units)}.`, `Diferencia = temperatura de la parcela − punto de rocío = ${fmtTempDelta(model.parcelStartTempC - model.scenario.dewPointC, units)}.`)} />
        </dl>
      </section>
      )}

      {(advanced || has('stability')) && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{L('Stability of the whole column', 'Estabilidad de toda la columna')}</h3>
          <dl>
            <Row badge={badge} label={L('Level of free convection', 'Nivel de convección libre')} value={st.lfcM === null ? L('None', 'Ninguno') : fmtAlt(st.lfcM, units)} kind="calculated"
              tip={L('Lowest height at which the saturated parcel becomes lighter than its surroundings and can rise on its own.', 'La altura más baja en la que la parcela saturada se vuelve más liviana que su entorno y puede subir por sí sola.')} />
            <Row badge={badge} label={L('Equilibrium level', 'Nivel de equilibrio')} value={st.elM === null ? L('None', 'Ninguno') : fmtAlt(st.elM, units)} kind="calculated"
              tip={L('Height where the rising parcel is once again the same density as its surroundings: the approximate top of deep convective cloud.', 'Altura donde la parcela que sube vuelve a tener la misma densidad que su entorno: la cima aproximada de una nube convectiva profunda.')} />
            <Row badge={badge} label="CAPE" value={`${Math.round(st.capeJKg)} J/kg`} kind="calculated"
              tip={L('Convective available potential energy: the total buoyant energy between the level of free convection and the equilibrium level. Undiluted parcel theory, so an upper bound.', 'Energía potencial convectiva disponible (CAPE): la energía total de flotación entre el nivel de convección libre y el nivel de equilibrio. Supone una parcela sin mezcla, así que es un límite superior.')} />
            <Row badge={badge} label="CIN" value={`${Math.round(st.cinJKg)} J/kg`} kind="calculated"
              tip={L('Convective inhibition: energy needed to push the parcel through the layer where it is denser than its surroundings, below the level of free convection.', 'Inhibición convectiva (CIN): energía necesaria para empujar la parcela a través de la capa donde es más densa que su entorno, por debajo del nivel de convección libre.')} />
            <Row badge={badge} label={L('Unassisted parcel top', 'Techo de la parcela sin ayuda')} value={st.naturalTopM <= 0 ? L('Stays at surface', 'Se queda en la superficie') : fmtAlt(st.naturalTopM, units)} kind="approximation"
              tip={L('How high the parcel gets with no outside push. Uses an energy budget in which only a quarter of buoyant energy becomes upward motion, an empirical allowance for mixing and drag.', 'Hasta dónde llega la parcela sin empuje externo. Usa un balance de energía en el que solo una cuarta parte de la energía de flotación se convierte en movimiento hacia arriba, un margen empírico por la mezcla y el arrastre.')} />
          </dl>
        </section>
      )}

      {badge && (
      <details className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-[13px]">
        <summary className="cursor-pointer font-semibold text-slate-200">{L('How far to trust each label', 'Cuánto confiar en cada etiqueta')}</summary>
        <div className="mt-2 space-y-2">
          <ProvenanceLegend />
          <p className="text-xs leading-snug text-slate-400">
            {L('SkyLab models a single column of air and one idealised parcel. It cannot represent real three-dimensional winds, turbulence, mixing between cloud and clear air, ice, or rain, and it is a teaching tool — not a forecast.', 'SkyLab modela una sola columna de aire y una parcela idealizada. No puede representar vientos tridimensionales reales, turbulencia, mezcla entre la nube y el aire despejado, hielo ni lluvia, y es una herramienta de enseñanza, no un pronóstico.')}
          </p>
        </div>
      </details>
      )}
    </div>
  )
}
