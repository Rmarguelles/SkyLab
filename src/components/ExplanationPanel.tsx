import type { ReactNode } from 'react'
import type { Explanation, Topic } from '../explain/explain'
import type { HudKey } from '../learn/levels'
import type { ModelResult } from '../physics/model'
import { DRY_ADIABATIC_LAPSE } from '../physics/constants'
import { NEUTRAL_BAND_C } from '../physics/parcel'
import { fmtAlt, fmtLapse, fmtPercent, fmtPressure, fmtTemp, fmtTempDelta, type UnitSystem } from '../ui/format'
import { AttentionTag } from './Attention'
import { Figures, HOT_LABEL, HOT_VALUE } from './Changed'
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
  /** How things read before the learner started on the control they are adjusting; what differs is highlighted. */
  baseline?: { model: ModelResult; explanation: Explanation; parcelZM: number }
}

/** Every value the panel shows, as displayed. Computed for now and for the baseline, and compared. */
function readings(model: ModelResult, explanation: Explanation, parcelZM: number, units: UnitSystem) {
  const lv = explanation.parcel
  const st = model.stability
  const lighter = lv.virtualExcessC > NEUTRAL_BAND_C
  const heavier = lv.virtualExcessC < -NEUTRAL_BAND_C
  const densityPct = (lv.densityRatio - 1) * 100
  const condensing = lv.saturated
  return {
    at: fmtAlt(parcelZM, units),
    development: explanation.development.answer,
    parcelTemp: fmtTemp(lv.tempC, units),
    envTemp: fmtTemp(lv.envTempC, units),
    pressure: fmtPressure(lv.pressureHpa, units),
    parcelDew: fmtTemp(lv.dewPointC, units),
    parcelRh: fmtPercent(lv.rh),
    condensing: condensing ? `Yes — ${lv.liquidGKg.toFixed(2)} g/kg liquid` : 'No',
    cooling: fmtLapse(lv.lapseRateCPerKm, units),
    density: `${densityPct > 0 ? '+' : densityPct < 0 ? '−' : ''}${Math.abs(densityPct).toFixed(2)}%`,
    buoyancy: lighter ? 'Positive (rises)' : heavier ? 'Negative (sinks)' : 'Neutral',
    lcl: model.lclM === null ? 'None' : fmtAlt(model.lclM, units),
    freezing: model.freezingLevelM === null ? 'At the surface' : fmtAlt(model.freezingLevelM, units),
    cloudForm: explanation.cloud.name,
    lclBolton: fmtAlt(model.lclBolton.heightM, units),
    lclRule: fmtAlt(model.lclRuleM, units),
    lfc: st.lfcM === null ? 'None' : fmtAlt(st.lfcM, units),
    el: st.elM === null ? 'None' : fmtAlt(st.elM, units),
    cape: `${Math.round(st.capeJKg)} J/kg`,
    cin: `${Math.round(st.cinJKg)} J/kg`,
    naturalTop: st.naturalTopM <= 0 ? 'Stays at surface' : fmtAlt(st.naturalTopM, units),
  }
}
type Readings = ReturnType<typeof readings>

function Row({ label, value, kind, tip, tone, badge = true, hot = false }: { label: string; value: ReactNode; kind: ProvenanceKind; tip?: string; tone?: 'good' | 'warn' | 'cold'; badge?: boolean; hot?: boolean }) {
  const color = tone === 'good' ? 'text-orange-300' : tone === 'cold' ? 'text-sky-300' : tone === 'warn' ? 'text-amber-300' : 'text-white'
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink-700/70 py-1.5 last:border-b-0">
      <dt className={`flex items-center gap-1.5 text-[13px] transition-colors ${hot ? HOT_LABEL : 'text-slate-300'}`}>
        {label}
        {tip && <InfoTip text={tip} />}
      </dt>
      <dd className="flex items-center gap-2 text-right">
        <span className={`text-[13px] font-semibold tabular-nums transition-colors ${hot ? HOT_VALUE : color}`}>{value}</span>
        {badge && <Provenance kind={kind} />}
      </dd>
    </div>
  )
}

const TOPIC_NEEDS: Partial<Record<Topic, HudKey>> = {
  humidity: 'humidity', lcl: 'lcl', latent: 'cooling', freezing: 'freezing', lifting: 'development', cloud: 'cloudForm',
}

export function ExplanationPanel({ model, explanation, parcelZM, units, advanced, hud, attention = false, baseline }: Props) {
  const has = (k: HudKey): boolean => hud.has(k)
  // Trust labels appear once there is enough on screen for them to matter.
  const badge = has('development')
  const shown = (e: Explanation) => e.paragraphs.filter((p) => {
    const need = TOPIC_NEEDS[p.topic]
    return !need || has(need)
  })
  const paragraphs = shown(explanation)
  const r = readings(model, explanation, parcelZM, units)
  const was = baseline ? readings(baseline.model, baseline.explanation, baseline.parcelZM, units) : null
  const hot = (k: keyof Readings): boolean => was !== null && was[k] !== r[k]
  // The same paragraph before the change: matched by topic (and order within a topic), or null if it is new.
  const before = baseline ? shown(baseline.explanation) : null
  const wasText = (i: number): string | null | undefined => {
    if (!before) return undefined
    const topic = paragraphs[i].topic
    const nth = paragraphs.slice(0, i).filter((p) => p.topic === topic).length
    return before.filter((p) => p.topic === topic)[nth]?.text ?? null
  }
  const lv = explanation.parcel
  const lighter = lv.virtualExcessC > NEUTRAL_BAND_C
  const heavier = lv.virtualExcessC < -NEUTRAL_BAND_C
  const condensing = lv.saturated
  const dev = explanation.development
  const devColor = dev.tone === 'good' ? 'border-orange-400/60 bg-orange-500/10' : dev.tone === 'warn' ? 'border-amber-400/60 bg-amber-500/10' : 'border-ink-600 bg-ink-850'

  return (
    <div className="space-y-4">
      <section aria-live="polite">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">What is happening, and why</h2>
          <AttentionTag active={attention} />
        </div>
        <p className="mt-1 text-lg font-semibold leading-snug text-white"><Figures text={explanation.headline} was={baseline?.explanation.headline} /></p>
        <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-200">
          {paragraphs.map((p, i) => (
            <p key={i}><Figures text={p.text} was={wasText(i)} /></p>
          ))}
        </div>
      </section>

      {has('development') && (
      <section className={`rounded-lg border p-3 ${devColor}`}>
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Can it keep growing upward?</h3>
        <p className="mt-0.5 text-[15px] font-semibold text-white"><span className={hot('development') ? HOT_VALUE : ''}>{dev.answer}</span></p>
        <p className="text-[13px] leading-snug text-slate-200"><Figures text={dev.detail} was={baseline?.explanation.development.detail} /></p>
      </section>
      )}

      <section>
        <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Live numbers at <Figures text={r.at} was={was?.at} /></h3>
        <dl>
          <Row badge={badge} label="Parcel temperature" value={r.parcelTemp} hot={hot('parcelTemp')} kind="calculated"
            tip="Follows the dry adiabat (about 9.8 °C/km) until saturation, then the moist adiabat." />
          <Row badge={badge} label="Environment temperature" value={r.envTemp} hot={hot('envTemp')} kind="input"
            tip="Temperature of the surrounding air at the parcel's height, from the profile you set with the lapse-rate, inversion and tropopause controls." />
          {has('pressure') && <Row badge={badge} label="Pressure" value={r.pressure} hot={hot('pressure')} kind="calculated"
            tip="Hydrostatic pressure: sea-level pressure reduced by the weight of the air below this height, integrated through the temperature profile." />}
          {has('humidity') && <Row badge={badge} label="Parcel dew point" value={r.parcelDew} hot={hot('parcelDew')} kind="calculated"
            tip="Falls about 1.8 °C/km as the parcel rises, because expansion lowers the vapor pressure even though no vapor is lost." />}
          {has('humidity') && <Row badge={badge} label="Parcel relative humidity" value={r.parcelRh} hot={hot('parcelRh')} kind="calculated" />}
          {has('lcl') && <Row badge={badge} label="Condensation occurring" value={r.condensing} hot={hot('condensing')} kind="calculated" tone={condensing ? 'cold' : undefined}
            tip="Condensation happens when the parcel's vapor pressure reaches the saturation vapor pressure at its temperature." />}
          {has('cooling') && <Row badge={badge} label="Parcel cooling rate here" value={r.cooling} hot={hot('cooling')} kind="calculated"
            tip={`Dry adiabatic rate is ${fmtLapse(DRY_ADIABATIC_LAPSE * 1000, units)}. Inside cloud the rate is smaller because condensation releases latent heat; how much smaller depends on temperature and pressure.`} />}
          {has('density') && <Row badge={badge} label="Density vs surrounding air"
            value={r.density} hot={hot('density')}
            kind="calculated" tone={lighter ? 'good' : heavier ? 'cold' : undefined}
            tip="Parcel density compared with the environment at the same pressure, using virtual temperature so that humidity is accounted for. Negative means lighter." />}
          <Row badge={badge} label="Buoyancy" value={r.buoyancy} hot={hot('buoyancy')} kind="calculated" tone={lighter ? 'good' : heavier ? 'cold' : undefined} />
          {has('lcl') && <Row badge={badge} label="Estimated cloud base (LCL)" value={r.lcl} hot={hot('lcl')} kind="calculated"
            tip="Lifting condensation level: the height at which this surface parcel, lifted without mixing, becomes saturated. It is not necessarily the base of every cloud in a real sky." />}
          {has('freezing') && <Row badge={badge} label="Freezing level" value={r.freezing} hot={hot('freezing')} kind="calculated" />}
          {has('cloudForm') && <Row badge={badge} label="Cloud form" value={r.cloudForm} hot={hot('cloudForm')} kind="illustration"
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
          <Row badge={badge} label="SkyLab model" value={r.lcl} hot={hot('lcl')} kind="calculated" />
          <Row badge={badge} label="Bolton (1980) formula" value={r.lclBolton} hot={hot('lclBolton')} kind="approximation" />
          <Row badge={badge} label={units === 'us' ? 'Rule of thumb: 228 ft per °F of spread' : 'Rule of thumb: 125 m per °C of spread'}
            value={r.lclRule} hot={hot('lclRule')} kind="approximation"
            tip={`Spread = parcel temperature − dew point = ${fmtTempDelta(model.parcelStartTempC - model.scenario.dewPointC, units)}.`} />
        </dl>
      </section>
      )}

      {(advanced || has('stability')) && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Stability of the whole column</h3>
          <dl>
            <Row badge={badge} label="Level of free convection" value={r.lfc} hot={hot('lfc')} kind="calculated"
              tip="Lowest height at which the saturated parcel becomes lighter than its surroundings and can rise on its own." />
            <Row badge={badge} label="Equilibrium level" value={r.el} hot={hot('el')} kind="calculated"
              tip="Height where the rising parcel is once again the same density as its surroundings: the approximate top of deep convective cloud." />
            <Row badge={badge} label="CAPE" value={r.cape} hot={hot('cape')} kind="calculated"
              tip="Convective available potential energy: the total buoyant energy between the level of free convection and the equilibrium level. Undiluted parcel theory, so an upper bound." />
            <Row badge={badge} label="CIN" value={r.cin} hot={hot('cin')} kind="calculated"
              tip="Convective inhibition: energy needed to push the parcel through the layer where it is denser than its surroundings, below the level of free convection." />
            <Row badge={badge} label="Unassisted parcel top" value={r.naturalTop} hot={hot('naturalTop')} kind="approximation"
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
