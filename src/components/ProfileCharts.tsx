/**
 * Altitude profiles: temperature (environment vs parcel) and, optionally,
 * relative humidity. Altitude is on the vertical axis, as on a real sounding.
 */
import { useMemo } from 'react'
import {
  CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { ModelResult } from '../physics/model'
import { mToFt } from '../physics/units'
import { fmtAlt, tempUnit, toDisplayTemp, type UnitSystem } from '../ui/format'
import { Provenance } from './Provenance'
import { L } from '../i18n'

const COLOR = { env: '#338ced', parcel: '#e76624', dry: '#00a888', grid: 'rgba(148,163,184,0.18)', axis: '#94a3b8' }

interface Props {
  model: ModelResult
  parcelZM: number
  units: UnitSystem
  expanded: boolean
  showDryParcel: boolean
  showHumidity: boolean
  /** Draw the surrounding-air line (hidden until stability is introduced). */
  showEnvironment?: boolean
}

interface Row {
  alt: number
  zM: number
  env: number
  parcel: number
  dry: number
  parcelRh: number
  envRh: number
}

const altValue = (zM: number, u: UnitSystem): number => (u === 'us' ? mToFt(zM) / 1000 : zM / 1000)

function ChartTooltip({ active, payload, units, unit }: {
  active?: boolean
  payload?: ReadonlyArray<{ name?: string | number; value?: unknown; color?: string; payload?: Row }>
  units: UnitSystem
  unit: string
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null
  return (
    <div className="rounded-md border border-ink-600 bg-ink-950/95 px-2.5 py-2 text-xs shadow-xl">
      <div className="mb-1 font-semibold text-white">{fmtAlt(payload[0].payload.zM, units)}</div>
      {payload.map((p) => (
        <div key={String(p.name)} className="flex items-center gap-2 text-slate-200">
          <span className="inline-block h-0.5 w-3" style={{ background: p.color }} />
          <span className="flex-1">{p.name}</span>
          <span className="tabular-nums text-white">{typeof p.value === 'number' ? p.value.toFixed(1) : ''}{unit}</span>
        </div>
      ))}
    </div>
  )
}

export function ProfileCharts({ model, parcelZM, units, expanded, showDryParcel, showHumidity, showEnvironment = true }: Props) {
  const zMax = expanded ? 30000 : 16000
  const data = useMemo<Row[]>(() => {
    const rows: Row[] = []
    const stride = expanded ? 20 : 10 // levels are 20 m apart
    for (let i = 0; i < model.levels.length; i += stride) {
      const lv = model.levels[i]
      if (lv.zM > zMax) break
      rows.push({
        alt: altValue(lv.zM, units),
        zM: lv.zM,
        env: toDisplayTemp(lv.envTempC, units),
        parcel: toDisplayTemp(lv.tempC, units),
        dry: toDisplayTemp(lv.dryParcelTempC, units),
        parcelRh: lv.rh,
        envRh: lv.envRh,
      })
    }
    return rows
  }, [model, units, expanded, zMax])

  const altMax = altValue(zMax, units)
  const altTicks = useMemo(() => {
    const step = units === 'us' ? (expanded ? 20 : 10) : expanded ? 5 : 2
    const ticks: number[] = []
    for (let v = 0; v <= altMax + 1e-6; v += step) ticks.push(v)
    return ticks
  }, [units, expanded, altMax])
  const altLabel = units === 'us' ? L('Altitude (1000 ft)', 'Altura (1000 ft)') : L('Altitude (km)', 'Altura (km)')
  const parcelAlt = altValue(parcelZM, units)
  const lclAlt = model.lclM !== null && model.lclM > 0 && model.lclM < zMax ? altValue(model.lclM, units) : null

  // Temperature axis: cover environment and parcel, ignore the far-off dry curve.
  const tempDomain = useMemo<[number, number]>(() => {
    let lo = Infinity
    let hi = -Infinity
    for (const r of data) {
      lo = Math.min(lo, r.env, r.parcel)
      hi = Math.max(hi, r.env, r.parcel)
    }
    const step = units === 'us' ? 20 : 10
    return [Math.floor(lo / step) * step, Math.ceil((hi + 1) / step) * step]
  }, [data, units])
  const tempTicks = useMemo(() => {
    const [lo, hi] = tempDomain
    const base = units === 'us' ? 20 : 10
    const step = (hi - lo) / base > 8 ? base * 2 : base
    const ticks: number[] = []
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v)
    return ticks
  }, [tempDomain, units])

  const yAxis = (
    <YAxis
      type="number"
      dataKey="alt"
      reversed
      domain={[0, altMax]}
      ticks={altTicks}
      tick={{ fill: COLOR.axis, fontSize: 11 }}
      stroke={COLOR.grid}
      width={46}
      label={{ value: altLabel, angle: -90, position: 'insideLeft', fill: COLOR.axis, fontSize: 11, offset: 12, style: { textAnchor: 'middle' } }}
    />
  )
  const levelLines = (
    <>
      {lclAlt !== null && (
        <ReferenceLine y={lclAlt} stroke="#e2e8f0" strokeDasharray="6 4" strokeOpacity={0.7}
          label={{ value: L('LCL', 'NCE'), position: 'insideTopRight', fill: '#e2e8f0', fontSize: 10 }} />
      )}
      <ReferenceLine y={parcelAlt} stroke="#fbbf24" strokeOpacity={0.9}
        label={{ value: L('parcel', 'parcela'), position: 'insideBottomRight', fill: '#fbbf24', fontSize: 10 }} />
    </>
  )
  const legend = <Legend verticalAlign="top" height={26} iconType="plainline" wrapperStyle={{ fontSize: 11, color: '#cbd5e1' }} />

  return (
    <div className={`grid gap-3 ${showHumidity ? 'md:grid-cols-2' : ''}`}>
      <figure className="rounded-lg border border-ink-700 bg-ink-900 p-3">
        <figcaption className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-white">{L('Temperature vs altitude', 'Temperatura vs. altura')}</span>
          <Provenance kind="calculated" />
        </figcaption>
        <p className="mb-1 text-[11px] leading-snug text-slate-400">
          {showEnvironment
            ? L('Where the parcel line is to the right of the surrounding-air line, the parcel is warmer and buoyant.', 'Donde la línea de la parcela está a la derecha de la línea del aire circundante, la parcela está más cálida y flota.')
            : L('Height is on the left, temperature along the bottom. The line shows how the parcel cools as it rises.', 'La altura está a la izquierda y la temperatura abajo. La línea muestra cómo se enfría la parcela al subir.')}
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <LineChart layout="vertical" data={data} margin={{ top: 4, right: 14, bottom: 14, left: 0 }}>
              <CartesianGrid stroke={COLOR.grid} />
              <XAxis
                type="number"
                domain={tempDomain}
                ticks={tempTicks}
                allowDataOverflow
                tick={{ fill: COLOR.axis, fontSize: 11 }}
                stroke={COLOR.grid}
                label={{ value: `${L('Temperature', 'Temperatura')} (${tempUnit(units)})`, position: 'insideBottom', offset: -8, fill: COLOR.axis, fontSize: 11 }}
              />
              {yAxis}
              <Tooltip content={<ChartTooltip units={units} unit={` ${tempUnit(units)}`} />} />
              {legend}
              {levelLines}
              {showEnvironment && <Line name={L('Surrounding air', 'Aire circundante')} dataKey="env" stroke={COLOR.env} strokeWidth={2} dot={false} isAnimationActive={false} />}
              {showDryParcel && (
                <Line name={L('Parcel if it never condensed', 'Parcela si nunca se condensara')} dataKey="dry" stroke={COLOR.dry} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              )}
              <Line name={L('Parcel', 'Parcela')} dataKey="parcel" stroke={COLOR.parcel} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>

      {showHumidity && (
        <figure className="rounded-lg border border-ink-700 bg-ink-900 p-3">
          <figcaption className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-white">{L('Relative humidity vs altitude', 'Humedad relativa vs. altura')}</span>
            <span className="flex gap-1"><Provenance kind="calculated" /><Provenance kind="input" /></span>
          </figcaption>
          <p className="mb-1 text-[11px] leading-snug text-slate-400">
            {L('The parcel\'s humidity is calculated as it rises. The environment\'s humidity aloft is the profile you set.', 'La humedad de la parcela se calcula mientras sube. La humedad del ambiente en altura es el perfil que tú ajustas.')}
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <LineChart layout="vertical" data={data} margin={{ top: 4, right: 14, bottom: 14, left: 0 }}>
                <CartesianGrid stroke={COLOR.grid} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tick={{ fill: COLOR.axis, fontSize: 11 }}
                  stroke={COLOR.grid}
                  label={{ value: L('Relative humidity (%)', 'Humedad relativa (%)'), position: 'insideBottom', offset: -8, fill: COLOR.axis, fontSize: 11 }}
                />
                {yAxis}
                <Tooltip content={<ChartTooltip units={units} unit="%" />} />
                {legend}
                {levelLines}
                <Line name={L('Environment', 'Ambiente')} dataKey="envRh" stroke={COLOR.env} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line name={L('Parcel', 'Parcela')} dataKey="parcelRh" stroke={COLOR.parcel} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}
    </div>
  )
}
