import type { ReactNode } from 'react'
import type { Explanation, Topic } from '../explain/explain'
import type { HudKey } from '../learn/levels'
import type { ModelResult } from '../physics/model'
import { DRY_ADIABATIC_LAPSE } from '../physics/constants'
import { NEUTRAL_BAND_C } from '../physics/parcel'
import { fmtAlt, fmtLapse, fmtPercent, fmtPressure, fmtTemp, fmtTempDelta, type UnitSystem } from '../ui/format'
import { AttentionTag } from './Attention'
import { InfoTip } from './InfoTip'
import { Provenance, ProvenanceLegend, type ProvenanceKind } from './Provenance'

interface Props {
  model: ModelResult
  explanation: Explanation
  parcelZM: number
  units: UnitSystem
  advanced: boolean
  /** Which pieces of information have been introduced so far. */
  hud: Set<HudKey>
  /** The learner has just changed something: point them here. */
  attention?: boolean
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

export function ExplanationPanel({ model, explanation, parcelZM, units, advanced, hud, attention = false }: Props) {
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
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">What is happening, and why</h2>
          <AttentionTag active={attention} />
        </div>
        <p className="mt-1 text-lg font-semibold leading-snug text-white">{explanation.headline}</p>
        <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-200">
          {paragraphs.map((p, i) => (
            <p key={i}>{p.text}</p>
          ))}
        </div>
      </section>

      {has('development') && (
      <section className={`rounded-lg border p-3 ${devColor}`}>
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Can it keep growing upward?</h3>
        <p className="mt-0.5 text-[15px] font-semibold text-white">{dev.answer}</p>
        <p className="text-[13px] leading-snug text-slate-200">{dev.detail}</p>
      </section>
      )}

      <section>
        <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Live numbers at {fmtAlt(parcelZM, units)}</h3>
        <dl>
          <Row badge={badge} label="Parcel temperature" value={fmtTemp(lv.tempC, units)} kind="calculated"
            tip="Follows the dry adiabat (about 9.8 °C/km) until saturation, then the moist adiabat." />
          <Row badge={badge} label="Environment temperature" value={fmtTemp(lv.envTempC, units)} kind="input"
            tip="Temperature of the surrounding air at the parcel's height, from the profile you set with the lapse-rate, inversion and tropopause controls." />
          {has('pressure') && <Row badge={badge} label="Pressure" value={fmtPressure(lv.pressureHpa, units)} kind="calculated"
            tip="Hydrostatic pressure: sea-level pressure reduced by the weight of the air below this height, integrated through the temperature profile." />}
          {has('humidity') && <Row badge={badge} label="Parcel dew point" value={fmtTemp(lv.dewPointC, units)} kind="calculated"
            tip="Falls about 1.8 °C/km as the parcel rises, because expansion lowers the vapor pressure even though no vapor is lost." />}
          {has('humidity') && <Row badge={badge} label="Parcel relative humidity" value={fmtPercent(lv.rh)} kind="calculated" />}
          {has('lcl') && <Row badge={badge} label="Condensation occurring" value={condensing ? `Yes — ${lv.liquidGKg.toFixed(2)} g/kg liquid` : 'No'} kind="calculated" tone={condensing ? 'cold' : undefined}
            tip="Condensation happens when the parcel's vapor pressure reaches the saturation vapor pressure at its temperature." />}
          {has('cooling') && <Row badge={badge} label="Parcel cooling rate here" value={fmtLapse(lv.lapseRateCPerKm, units)} kind="calculated"
            tip={`Dry adiabatic rate is ${fmtLapse(DRY_ADIABATIC_LAPSE * 1000, units)}. Inside cloud the rate is smaller because condensation releases latent heat; how much smaller depends on temperature and pressure.`} />}
          {has('density') && <Row badge={badge} label="Density vs surrounding air"
            value={`${densityPct > 0 ? '+' : densityPct < 0 ? '−' : ''}${Math.abs(densityPct).toFixed(2)}%`}
            kind="calculated" tone={lighter ? 'good' : heavier ? 'cold' : undefined}
            tip="Parcel density compared with the environment at the same pressure, using virtual temperature so that humidity is accounted for. Negative means lighter." />}
          <Row badge={badge} label="Buoyancy" value={lighter ? 'Positive (rises)' : heavier ? 'Negative (sinks)' : 'Neutral'} kind="calculated" tone={lighter ? 'good' : heavier ? 'cold' : undefined} />
          {has('lcl') && <Row badge={badge} label="Estimated cloud base (LCL)" value={model.lclM === null ? 'None' : fmtAlt(model.lclM, units)} kind="calculated"
            tip="Lifting condensation level: the height at which this surface parcel, lifted without mixing, becomes saturated. It is not necessarily the base of every cloud in a real sky." />}
          {has('freezing') && <Row badge={badge} label="Freezing level" value={model.freezingLevelM === null ? 'At the surface' : fmtAlt(model.freezingLevelM, units)} kind="calculated" />}
          {has('cloudForm') && <Row badge={badge} label="Cloud form" value={explanation.cloud.name} kind="illustration"
            tip="Base and top heights are calculated; the name is chosen by simple documented rules about depth, buoyancy and temperature." />}
        </dl>
      </section>

      {has('lclCompare') && (
      <section>
        <h3 className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Three ways to estimate cloud base
          <InfoTip text="All three estimate the condensation level of a lifted surface parcel. They agree closely, which is why the quick rule of thumb is useful on the water." />
        </h3>
        <dl>
          <Row badge={badge} label="SkyLab model" value={model.lclM === null ? 'None' : fmtAlt(model.lclM, units)} kind="calculated" />
          <Row badge={badge} label="Bolton (1980) formula" value={fmtAlt(model.lclBolton.heightM, units)} kind="approximation" />
          <Row badge={badge} label={units === 'us' ? 'Rule of thumb: 228 ft per °F of spread' : 'Rule of thumb: 125 m per °C of spread'}
            value={fmtAlt(model.lclRuleM, units)} kind="approximation"
            tip={`Spread = parcel temperature − dew point = ${fmtTempDelta(model.parcelStartTempC - model.scenario.dewPointC, units)}.`} />
        </dl>
      </section>
      )}

      {(advanced || has('stability')) && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Stability of the whole column</h3>
          <dl>
            <Row badge={badge} label="Level of free convection" value={st.lfcM === null ? 'None' : fmtAlt(st.lfcM, units)} kind="calculated"
              tip="Lowest height at which the saturated parcel becomes lighter than its surroundings and can rise on its own." />
            <Row badge={badge} label="Equilibrium level" value={st.elM === null ? 'None' : fmtAlt(st.elM, units)} kind="calculated"
              tip="Height where the rising parcel is once again the same density as its surroundings: the approximate top of deep convective cloud." />
            <Row badge={badge} label="CAPE" value={`${Math.round(st.capeJKg)} J/kg`} kind="calculated"
              tip="Convective available potential energy: the total buoyant energy between the level of free convection and the equilibrium level. Undiluted parcel theory, so an upper bound." />
            <Row badge={badge} label="CIN" value={`${Math.round(st.cinJKg)} J/kg`} kind="calculated"
              tip="Convective inhibition: energy needed to push the parcel through the layer where it is denser than its surroundings, below the level of free convection." />
            <Row badge={badge} label="Unassisted parcel top" value={st.naturalTopM <= 0 ? 'Stays at surface' : fmtAlt(st.naturalTopM, units)} kind="approximation"
              tip="How high the parcel gets with no outside push. Uses an energy budget in which only a quarter of buoyant energy becomes upward motion, an empirical allowance for mixing and drag." />
          </dl>
        </section>
      )}

      {badge && (
      <details className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-[13px]">
        <summary className="cursor-pointer font-semibold text-slate-200">How far to trust each label</summary>
        <div className="mt-2 space-y-2">
          <ProvenanceLegend />
          <p className="text-xs leading-snug text-slate-400">
            SkyLab models a single column of air and one idealised parcel. It cannot represent real three-dimensional winds, turbulence, mixing between cloud and clear air, ice, or rain, and it is a teaching tool — not a forecast.
          </p>
        </div>
      </details>
      )}
    </div>
  )
}
