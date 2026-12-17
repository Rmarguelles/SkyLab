/**
 * Pictures for the wind levels. Arrow directions and lengths, front and gust
 * positions, and read-outs come from the wind model; coastlines, cloud shapes
 * and scale are illustration.
 */
import type { ReactNode } from 'react'
import type { WindResult, WindScene as SceneKind } from '../learn/windLevels'
import { compassPoint } from '../physics/units'
import { coldFrontState, frontPositionRelativeToObserver } from '../physics/wind'
import { fmtAlt, fmtPressure, fmtTemp, fmtWind, fmtWindSpeed, type UnitSystem, type WindUnit } from '../ui/format'
import { L } from '../i18n'

interface Props {
  scene: SceneKind
  result: WindResult
  units: UnitSystem
  windUnit: WindUnit
}

const W = 800
const H = 450
const rad = (deg: number): number => (deg * Math.PI) / 180

function Arrow({ x1, y1, x2, y2, color, width = 4, dashed = false, head = 11, flow = false }: {
  x1: number; y1: number; x2: number; y2: number; color: string; width?: number; dashed?: boolean; head?: number
  /** Animate dashes moving along the arrow to show air flowing. */
  flow?: boolean
}) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 3) return null
  const ux = dx / len
  const uy = dy / len
  const bx = x2 - ux * head
  const by = y2 - uy * head
  const pts = `${x2},${y2} ${bx - uy * head * 0.55},${by + ux * head * 0.55} ${bx + uy * head * 0.55},${by - ux * head * 0.55}`
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke="rgba(6,12,30,0.75)" strokeWidth={width + 3} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? '7 6' : undefined} />
      {flow && <line className="anim-flow" x1={x1} y1={y1} x2={bx} y2={by} stroke="rgba(255,255,255,0.85)" strokeWidth={Math.max(1.5, width * 0.4)} strokeLinecap="round" />}
      <polygon points={pts} fill={color} stroke="rgba(6,12,30,0.75)" strokeWidth={1} />
    </g>
  )
}

function Label({ x, y, children, anchor = 'start', size = 14, color = '#fff', weight = 600 }: {
  x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; size?: number; color?: string; weight?: number
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={color}
      stroke="rgba(6,12,30,0.8)" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">
      {children}
    </text>
  )
}

function Boat({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="anim-bob">
        <path d="M0,-34 L14,-4 L0,-4 Z" fill="#ffffff" stroke="#27456f" strokeWidth={1.5} strokeLinejoin="round" />
        <path d="M-2,-28 L-12,-4 L-2,-4 Z" fill="#ffd166" stroke="#27456f" strokeWidth={1.5} strokeLinejoin="round" />
        <path d="M-18,0 L20,0 L14,8 L-12,8 Z" fill="#ef476f" stroke="#27456f" strokeWidth={1.5} strokeLinejoin="round" />
      </g>
    </g>
  )
}

/** A soft cumulus made of overlapping circles with a flat base at (x, y). */
function Cumulus({ x, y, w, h, shade = 0.15 }: { x: number; y: number; w: number; h: number; shade?: number }) {
  const id = `c${Math.round(x)}-${Math.round(y)}-${Math.round(w)}`
  const blobs = [
    [-0.32, 0.3, 0.3], [0, 0.5, 0.36], [0.3, 0.32, 0.3], [-0.12, 0.72, 0.26], [0.15, 0.78, 0.24], [-0.45, 0.12, 0.18], [0.46, 0.12, 0.18],
  ]
  // Deeper, rainier cloud is drawn greyer overall, with a darker base.
  const tone = (k: number): string => `rgb(${Math.round(255 - 107 * k)},${Math.round(255 - 92 * k)},${Math.round(255 - 71 * k)})`
  const body = tone(shade * 0.55)
  return (
    <g className="anim-float" style={{ animationDelay: `${-((x * 7) % 5)}s` }}>
      <clipPath id={id}><rect x={x - w} y={y - h * 1.6} width={w * 2} height={h * 1.6 + 1.5} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {blobs.map(([bx, by, br], i) => (
          <ellipse key={`o${i}`} cx={x + bx * w} cy={y - by * h} rx={br * w + 2.5} ry={Math.max(br * h, br * w * 0.6) + 2.5} fill="#27456f" />
        ))}
        <rect x={x - w * 0.5 - 2.5} y={y - h * 0.3} width={w + 5} height={h * 0.3 + 1.5} fill="#27456f" />
        {blobs.map(([bx, by, br], i) => (
          <ellipse key={i} cx={x + bx * w} cy={y - by * h} rx={br * w} ry={Math.max(br * h, br * w * 0.6)} fill={body} />
        ))}
        <rect x={x - w * 0.5} y={y - h * 0.3} width={w} height={h * 0.3 - 1} fill={body} />
        <ellipse cx={x} cy={y} rx={w * 0.56} ry={Math.max(4, h * 0.12)} fill={tone(Math.min(1, shade * 1.5))} />
      </g>
    </g>
  )
}

function Sea({ y, from = 0, to = W }: { y: number; from?: number; to?: number }) {
  return (
    <g>
      <rect x={from} y={y} width={to - from} height={H - y} fill="url(#sea)" />
      {[10, 24, 38].map((dy) => (
        <path key={dy} className="anim-waves" style={{ animationDuration: `${5 + dy * 0.12}s` }} d={`M${from - 40},${y + dy} ${Array.from({ length: Math.ceil((to - from) / 40) + 1 }, () => "q10,-4 20,0 t20,0").join(' ')}`} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={1} />
      ))}
    </g>
  )
}

const Defs = () => (
  <defs>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1583a8" /><stop offset="1" stopColor="#0a3a5c" /></linearGradient>
    <linearGradient id="day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f7fc9" /><stop offset="1" stopColor="#a8d5f2" /></linearGradient>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#060b1f" /><stop offset="1" stopColor="#1c2f55" /></linearGradient>
    <linearGradient id="storm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#33598f" /><stop offset="1" stopColor="#9db8cf" /></linearGradient>
    <linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6f9a52" /><stop offset="0.25" stopColor="#c9b27c" /><stop offset="1" stopColor="#8a744a" /></linearGradient>
    <linearGradient id="downdraft" gradientUnits="userSpaceOnUse" x1="0" y1="264" x2="0" y2="345">
      <stop offset="0" stopColor="#fb923c" /><stop offset="0.45" stopColor="#c4b5fd" /><stop offset="1" stopColor="#3b82f6" />
    </linearGradient>
    <linearGradient id="cold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgba(96,165,250,0.25)" /><stop offset="1" stopColor="rgba(59,130,246,0.6)" /></linearGradient>
  </defs>
)

// ---------------------------------------------------------------- Pressure map
function PressureMap({ result, windUnit }: Omit<Props, 'scene'>) {
  const s = result.state
  const p = result.pressure
  const cx = 400
  const cy = 215
  const bearing = s.lowBearingDeg
  // 1 hPa between isobars; the map is about 1000 km wide.
  const slope = s.dpHpa / s.distanceKm
  const spacing = slope > 0 ? Math.min(420, Math.max(12, (1 / slope) * 0.8)) : 0
  const isobars: number[] = []
  if (spacing > 0) for (let d = -660; d <= 660; d += spacing) isobars.push(d)
  const toward = (deg: number, len: number): [number, number] => [cx + Math.sin(rad(deg)) * len, cy - Math.cos(rad(deg)) * len]
  const [lx, ly] = toward(bearing, 165)
  const [hx, hy] = toward(bearing + 180, 165)
  const arrowLen = (kt: number): number => Math.min(165, 26 + kt * 3.2)
  const downwind = (fromDeg: number): number => fromDeg + 180
  const [sx, sy] = toward(downwind(p.surface.fromDeg), arrowLen(p.surface.speedKt))
  const [ax, ay] = toward(downwind(p.aloft.fromDeg), arrowLen(p.aloft.speedKt))
  const [fx, fy] = toward(bearing, 62)
  const moving = p.surface.speedKt >= 0.5
  const land = s.surface === 'land'
  return (
    <>
      <rect width={W} height={H} fill={land ? '#3d5a3a' : '#0f4a6e'} />
      <rect width={W} height={H} fill="url(#grid)" opacity={0.5} />
      {moving && (
        <g transform={`rotate(${downwind(p.surface.fromDeg)} ${cx} ${cy})`} opacity={0.5}>
          {Array.from({ length: 15 }, (_, i) => (
            <line key={i} className="wind-streak" x1={cx - 420 + i * 60} y1={cy + 520} x2={cx - 420 + i * 60} y2={cy - 520}
              stroke="#e0f2fe" strokeWidth={1.5}
              style={{ animationDuration: `${Math.max(0.35, 14 / Math.max(p.surface.speedKt, 2))}s`, animationDelay: `${-(i * 0.37) % 2}s` }} />
          ))}
        </g>
      )}
      <g transform={`rotate(${bearing} ${cx} ${cy})`}>
        {isobars.map((d) => (
          <line key={d} x1={-400} x2={1200} y1={cy + d} y2={cy + d} stroke="rgba(255,255,255,0.55)" strokeWidth={1.25} />
        ))}
      </g>
      {moving ? (
        <>
          <circle cx={lx} cy={ly} r={22} fill="#b91c1c" stroke="#fff" strokeWidth={2} />
          <text x={lx} y={ly + 8} textAnchor="middle" fontSize={24} fontWeight={800} fill="#fff">{L('L', 'B')}</text>
          <circle cx={hx} cy={hy} r={22} fill="#1d4ed8" stroke="#fff" strokeWidth={2} />
          <text x={hx} y={hy + 8} textAnchor="middle" fontSize={24} fontWeight={800} fill="#fff">{L('H', 'A')}</text>
          <Arrow x1={cx} y1={cy} x2={fx} y2={fy} color="#f1f5f9" width={2.5} dashed head={9} />
          <Arrow x1={cx} y1={cy} x2={ax} y2={ay} color="#60a5fa" width={4} />
          <Arrow x1={cx} y1={cy} x2={sx} y2={sy} color="#fb923c" width={6} head={14} flow />
        </>
      ) : (
        <Label x={cx} y={cy - 60} anchor="middle" size={18}>{L('Same pressure everywhere: no wind', 'Misma presión en todas partes: sin viento')}</Label>
      )}
      <Boat x={cx} y={cy + 8} scale={0.8} />
      {/* Compass */}
      <g transform="translate(742 58)">
        <circle r={30} fill="rgba(7,13,28,0.7)" stroke="rgba(255,255,255,0.5)" />
        <path d="M0,-24 L6,0 L0,-5 L-6,0 Z" fill="#f87171" />
        <path d="M0,24 L6,0 L0,5 L-6,0 Z" fill="#e2e8f0" />
        <text y={-34} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">N</text>
      </g>
      {/* Legend */}
      <g transform="translate(14 356)">
        <rect width={440} height={82} rx={7} fill="rgba(7,13,28,0.82)" stroke="rgba(148,163,184,0.4)" />
        <line x1={14} x2={44} y1={20} y2={20} stroke="#fb923c" strokeWidth={6} strokeLinecap="round" />
        <text x={54} y={25} fontSize={14} fontWeight={700} fill="#fff">{L('Surface wind', 'Viento en superficie')}: {fmtWind(p.surface.speedKt, p.surface.fromDeg, windUnit)}</text>
        <line x1={14} x2={44} y1={43} y2={43} stroke="#60a5fa" strokeWidth={4} strokeLinecap="round" />
        <text x={54} y={48} fontSize={13.5} fill="#e2e8f0">{L('Wind aloft', 'Viento en altura')}: {fmtWind(p.aloft.speedKt, p.aloft.fromDeg, windUnit)}</text>
        <line x1={14} x2={44} y1={65} y2={65} stroke="#f1f5f9" strokeWidth={2.5} strokeDasharray="7 6" />
        <text x={54} y={70} fontSize={13.5} fill="#e2e8f0">{L('Pressure push, toward the Low · lines: isobars, 1 hPa apart', 'Empuje hacia la Baja · líneas: isobaras cada 1 hPa')}</text>
      </g>
      <Label x={14} y={24} size={13} weight={500} color="#e2e8f0">{L('Map view, north up', 'Vista de mapa, norte arriba')} · {land ? L('over land', 'sobre tierra') : L('over open water', 'sobre agua abierta')}</Label>
    </>
  )
}

// ---------------------------------------------------------------- Coastal breeze
function BreezeView({ result, units, windUnit }: Omit<Props, 'scene'>) {
  const s = result.state
  const b = result.breeze
  const night = b.deltaTC < -0.5
  const groundY = 372
  const coast = 400
  const pxPerM = 230 / 1500
  const topY = groundY - b.depthM * pxPerM
  const sea = b.kind === 'sea-breeze'
  const landBreeze = b.kind === 'land-breeze'
  const strength = Math.min(1, Math.abs(b.thermalKt) / 18)
  const loop = '#ffffff'
  const surfLen = 60 + strength * 150
  const cloudY = groundY - Math.min(b.cloudBaseM, 1500) * pxPerM
  const g = s.gradientOnshoreKt
  return (
    <>
      <rect width={W} height={H} fill={night ? 'url(#night)' : 'url(#day)'} />
      {night ? (
        <g>
          {[[60, 40], [230, 60], [330, 110], [470, 50], [560, 130], [700, 90], [760, 40], [420, 150], [180, 140]].map(([sx, sy], i) => (
            <circle key={i} className="anim-twinkle" style={{ animationDelay: `${-i * 0.37}s` }} cx={sx} cy={sy} r={1.6} fill="#fff" />
          ))}
          <circle cx={120} cy={70} r={22} fill="#fef9c3" stroke="#27456f" strokeWidth={1.5} /><circle cx={131} cy={63} r={19} fill="#0b1530" />
        </g>
      ) : (
        <g>
          <circle cx={680} cy={66} r={44} fill="rgba(253,224,71,0.25)" />
          <g className="anim-spin" style={{ transformOrigin: '680px 66px' }}>
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2
              return <line key={i} x1={680 + Math.cos(a) * 32} y1={66 + Math.sin(a) * 32} x2={680 + Math.cos(a) * 42} y2={66 + Math.sin(a) * 42} stroke="#fde047" strokeWidth={4} strokeLinecap="round" />
            })}
          </g>
          <circle cx={680} cy={66} r={26} fill="#ffe066" stroke="#f59e0b" strokeWidth={2.5} />
        </g>
      )}
      <Sea y={groundY} to={coast + 20} />
      <path d={`M${coast - 14},${H} L${coast - 14},${groundY + 10} Q${coast + 10},${groundY - 6} ${coast + 40},${groundY - 5} L${W},${groundY - 5} L${W},${H} Z`} fill="url(#land)" />
      {[[690, 46], [742, 34]].map(([px, ph], i) => (
        <g key={i} className="anim-sway" style={{ transformOrigin: `${px}px ${groundY - 5}px`, animationDelay: `${-i * 1.3}s` }}>
          <path d={`M${px},${groundY - 5} q2,${-ph * 0.5} 6,${-ph}`} fill="none" stroke="#6b4a2b" strokeWidth={5} strokeLinecap="round" />
          {[-150, -115, -80, -45, -15].map((deg) => {
            const a = (deg * Math.PI) / 180
            const tx = px + 6
            const ty = groundY - 5 - ph
            return <path key={deg} d={`M${tx},${ty} Q${tx + Math.cos(a) * 16},${ty + Math.sin(a) * 16 - 4} ${tx + Math.cos(a) * 28},${ty + Math.sin(a) * 14 + 5}`} fill="none" stroke="#2f7d3b" strokeWidth={4} strokeLinecap="round" />
          })}
        </g>
      ))}
      <Boat x={250} y={groundY + 4} />
      <Label x={200} y={H - 16} anchor="middle" size={15}>{L('Gulf', 'Golfo')} {fmtTemp(s.seaTempC, units, 0)}</Label>
      <Label x={610} y={H - 16} anchor="middle" size={15}>{L('Land', 'Tierra')} {fmtTemp(s.landTempC, units, 0)}</Label>

      {b.cloudLine && (
        <g opacity={0.97}>
          <Cumulus x={560} y={cloudY} w={70} h={46} />
          <Cumulus x={650} y={cloudY} w={56} h={36} />
          <Cumulus x={724} y={cloudY} w={44} h={26} />
        </g>
      )}

      {(sea || landBreeze) && (
        <g>
          {/* Circulation loop: surface flow toward the warm side, up, back aloft, down. */}
          {sea ? (
            <>
              <Arrow x1={coast - surfLen / 2 - 30} y1={groundY - 24} x2={coast + surfLen / 2 + 30} y2={groundY - 24} color="#fb923c" width={7} head={15} flow />
              <Arrow x1={620} y1={groundY - 44} x2={620} y2={topY + 16} color={loop} width={3} flow />
              <Arrow x1={590} y1={topY} x2={220} y2={topY} color={loop} width={3} flow />
              <Arrow x1={190} y1={topY + 16} x2={190} y2={groundY - 44} color={loop} width={3} flow />
            </>
          ) : (
            <>
              <Arrow x1={coast + surfLen / 2 + 30} y1={groundY - 24} x2={coast - surfLen / 2 - 30} y2={groundY - 24} color="#fb923c" width={7} head={15} flow />
              <Arrow x1={190} y1={groundY - 44} x2={190} y2={topY + 16} color={loop} width={3} flow />
              <Arrow x1={220} y1={topY} x2={590} y2={topY} color={loop} width={3} flow />
              <Arrow x1={620} y1={topY + 16} x2={620} y2={groundY - 44} color={loop} width={3} flow />
            </>
          )}
          <Label x={sea ? 632 : 202} y={(groundY + topY) / 2} size={12.5} weight={500}>{L('warm air rises', 'el aire cálido sube')}</Label>
          <Label x={sea ? 178 : 608} y={(groundY + topY) / 2} size={12.5} weight={500} anchor="end">{L('cooler air sinks', 'el aire más fresco baja')}</Label>
          <Label x={coast} y={topY - 10} anchor="middle" size={12.5} weight={500}>{L('return flow · about', 'flujo de retorno · a unos')} {fmtAlt(b.depthM, units)} {L('up', 'de altura')}</Label>
          <Label x={coast} y={groundY - 44} anchor="middle" size={15}>
            {sea ? L('Sea breeze', 'Brisa marina') : L('Land breeze', 'Brisa terrestre')} {fmtWindSpeed(Math.abs(b.netKt), windUnit)} {b.netKt > 0 ? L('onshore →', 'hacia tierra →') : L('← offshore', '← hacia el mar')}
          </Label>
        </g>
      )}
      {b.kind === 'none' && Math.abs(b.deltaTC) >= 0.5 && (
        <Label x={coast} y={groundY - 44} anchor="middle" size={15} color="#fde68a">{L('Breeze held off: the large-scale wind is stronger', 'Brisa frenada: el viento de gran escala es más fuerte')}</Label>
      )}
      {Math.abs(b.deltaTC) < 0.5 && Math.abs(g) < 0.5 && <Label x={coast} y={groundY - 44} anchor="middle" size={15}>{L('No temperature difference: calm', 'Sin diferencia de temperatura: calma')}</Label>}

      {Math.abs(g) >= 0.5 && (
        <g>
          <Arrow x1={coast - Math.sign(g) * (40 + Math.abs(g) * 5)} y1={52} x2={coast + Math.sign(g) * (40 + Math.abs(g) * 5)} y2={52} color="#60a5fa" width={5} />
          <Label x={coast} y={32} anchor="middle" size={13}>{L('Large-scale wind', 'Viento de gran escala')} {fmtWindSpeed(Math.abs(g), windUnit)} {g > 0 ? L('onshore', 'hacia tierra') : L('offshore', 'hacia el mar')}</Label>
        </g>
      )}
      <Label x={14} y={24} size={13} weight={500} color="#e2e8f0">{L('Side view across the coast', 'Vista lateral de la costa')}{night ? L(' · night', ' · noche') : L(' · day', ' · día')}</Label>
    </>
  )
}

// ---------------------------------------------------------------- Cold front
function FrontView({ result, units, windUnit }: Omit<Props, 'scene'>) {
  const s = result.state
  const f = result.front
  const t = s.frontHour
  const seaY = 300
  // Drawn from the front's point of view: the front stays in the middle of the picture and the boat
  // travels left to right through it — from the warm air on the left into the cold air on the right.
  // (In reality the front sweeps over a boat that is nearly standing still; only the relative motion is shown.)
  const xf = 400
  const boatX = xf + frontPositionRelativeToObserver(t, 30)
  // Pressure trace across the whole passage.
  const traceX = (h: number): number => 60 + ((h + 12) / 24) * 420
  const traceY = (hPa: number): number => 432 - (hPa - 1000) * 3.1
  const pts: string[] = []
  for (let h = -12; h <= 12.01; h += 0.5) {
    const pr = 1014 - 3 * s.frontStrength + (h < 0 ? -h * 0.25 * s.frontStrength : h * 0.5 * s.frontStrength)
    pts.push(`${traceX(h)},${traceY(pr)}`)
  }
  const downwind = f.wind.fromDeg + 180
  const len = 14 + Math.min(26, f.wind.speedKt * 0.8)
  const dial = { x: 632, y: 392 }
  const stormy = f.phase === 'frontal-band'
  return (
    <>
      <rect width={W} height={seaY} fill={stormy ? 'url(#storm)' : 'url(#day)'} />
      {/* The weather is drawn with cold air on the left, then mirrored so the cold air is on the right. */}
      <g transform={`translate(${2 * xf} 0) scale(-1 1)`}>
      {/* High cloud well ahead of the front, lowering toward it */}
      <path d={`M${xf + 90},118 Q${xf + 300},60 ${xf + 560},52 L${xf + 620},66 Q${xf + 320},84 ${xf + 110},140 Z`} fill="rgba(255,255,255,0.5)" />
      <path d={`M${xf + 40},170 Q${xf + 170},120 ${xf + 300},112 L${xf + 320},132 Q${xf + 180},150 ${xf + 60},196 Z`} fill="rgba(226,232,240,0.75)" />
      {/* Cold air wedge */}
      <path d={`M${xf},${seaY} Q${xf - 60},${seaY - 110} ${xf - 330},${seaY - 190} L${-200},${seaY - 190} L${-200},${seaY} Z`} fill="url(#cold)" stroke="#bfdbfe" strokeWidth={2} />
      {/* Frontal cloud band */}
      <Cumulus x={xf + 8} y={seaY - 50} w={66} h={150} shade={0.5} />
      <Cumulus x={xf + 74} y={seaY - 60} w={46} h={92} shade={0.4} />
      <Cumulus x={xf - 46} y={seaY - 96} w={44} h={70} shade={0.4} />
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1={xf - 30 + i * 12} y1={seaY - 50} x2={xf - 40 + i * 12} y2={seaY - 4} stroke="rgba(226,232,240,0.8)" strokeWidth={1.5} className="anim-rain" />
      ))}
      {/* Fair-weather cumulus behind */}
      <Cumulus x={xf - 240} y={seaY - 150} w={34} h={16} />
      <Cumulus x={xf - 400} y={seaY - 150} w={28} h={13} />
      </g>
      <Label x={xf + 250} y={seaY - 62} anchor="middle" size={13} color="#dbeafe">{L('cold, dry air', 'aire frío y seco')}</Label>
      <Label x={xf - 250} y={seaY - 62} anchor="middle" size={13} color="#fff7ed">{L('warm, humid air', 'aire cálido y húmedo')}</Label>
      <Label x={W - 14} y={24} anchor="end" size={12} weight={500} color="#e2e8f0">{L('your boat’s track through the front →', 'la ruta de tu barco a través del frente →')}</Label>
      <Sea y={seaY} />
      <Boat x={boatX} y={seaY + 4} />
      <rect x={0} y={340} width={W} height={H - 340} fill="rgba(7,13,28,0.9)" />
      {/* Barometer trace */}
      <polyline points={pts.join(' ')} fill="none" stroke="#7dd3fc" strokeWidth={2} />
      <line x1={traceX(0)} y1={352} x2={traceX(0)} y2={440} stroke="rgba(255,255,255,0.3)" strokeDasharray="3 4" />
      <circle cx={traceX(t)} cy={traceY(f.pressureHpa)} r={6} fill="#fbbf24" stroke="#0b1426" strokeWidth={2} />
      <text x={60} y={358} fontSize={12} fill="#cbd5e1">{L('Barometer', 'Barómetro')}: {fmtPressure(f.pressureHpa, units)}</text>
      <text x={traceX(0)} y={448} textAnchor="middle" fontSize={10.5} fill="#94a3b8">{L('front', 'frente')}</text>
      <text x={60} y={448} fontSize={10.5} fill="#94a3b8">{L('12 h before', '12 h antes')}</text>
      <text x={480} y={448} textAnchor="end" fontSize={10.5} fill="#94a3b8">{L('12 h after', '12 h después')}</text>
      {/* Read-outs */}
      <text x={510} y={372} fontSize={13} fill="#cbd5e1">{L('Temperature', 'Temperatura')}</text>
      <text x={510} y={392} fontSize={17} fontWeight={700} fill="#fff">{fmtTemp(f.tempC, units, 0)}</text>
      <text x={510} y={418} fontSize={13} fill="#cbd5e1">{L('Dew point', 'Punto de rocío')}</text>
      <text x={510} y={438} fontSize={17} fontWeight={700} fill="#fff">{fmtTemp(f.dewPointC, units, 0)}</text>
      {/* Wind dial */}
      <circle cx={dial.x} cy={dial.y} r={34} fill="#0f1a30" stroke="rgba(255,255,255,0.45)" />
      <text x={dial.x} y={dial.y - 38} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">N</text>
      <Arrow
        x1={dial.x - Math.sin(rad(downwind)) * len} y1={dial.y + Math.cos(rad(downwind)) * len}
        x2={dial.x + Math.sin(rad(downwind)) * len} y2={dial.y - Math.cos(rad(downwind)) * len}
        color="#fb923c" width={5} head={11}
      />
      <text x={dial.x + 44} y={dial.y - 4} fontSize={13} fill="#cbd5e1">{L('Wind', 'Viento')}</text>
      <text x={dial.x + 44} y={dial.y + 16} fontSize={16} fontWeight={700} fill="#fff">{compassPoint(f.wind.fromDeg)} {fmtWindSpeed(f.wind.speedKt, windUnit)}</text>
      <Label x={14} y={24} size={13} weight={500} color="#e2e8f0">{L('Side view, looking south-west · conceptual', 'Vista lateral, mirando al suroeste · conceptual')}</Label>
    </>
  )
}

// ---------------------------------------------------------------- Storm outflow
function OutflowView({ scene, result, units, windUnit }: Props) {
  const s = result.state
  const o = result.outflow
  const groundY = 360
  const stormX = 560
  const pxPerKm = 25
  const boatX = stormX - s.stormDistanceKm * pxPerKm
  const hasStorm = scene === 'outflow' || result.storm.exists
  const frontX = stormX - o.frontKm * pxPerKm
  // The cold air spreads out on every side of the storm, so there is a second gust front heading the other way.
  const frontXR = stormX + o.frontKm * pxPerKm
  const baseY = groundY - 96
  const started = hasStorm && s.outflowMinutes > 0 && o.speedKt > 0
  const remaining = Math.max(0, o.arrivalMin - s.outflowMinutes)
  return (
    <>
      <rect width={W} height={H} fill="url(#storm)" />
      <Sea y={groundY} />
      {hasStorm ? (
        <g>
          {/* Anvil and tower */}
          <ellipse cx={stormX - 30} cy={62} rx={200} ry={24} fill="#f1f5f9" />
          <ellipse cx={stormX - 110} cy={70} rx={110} ry={16} fill="#e2e8f0" />
          <path d={`M${stormX - 70},${groundY - 110} Q${stormX - 95},180 ${stormX - 60},80 L${stormX + 70},80 Q${stormX + 100},190 ${stormX + 80},${groundY - 110} Z`} fill="#e2e8f0" />
          <Cumulus x={stormX} y={groundY - 100} w={96} h={70} shade={0.6} />
          <ellipse cx={stormX + 2} cy={groundY - 104} rx={92} ry={11} fill="#475569" />
          {Array.from({ length: 14 }, (_, i) => (
            <line key={i} x1={stormX - 62 + i * 10} y1={groundY - 96} x2={stormX - 74 + i * 10} y2={groundY - 2} stroke="rgba(226,232,240,0.85)" strokeWidth={1.5} className="anim-rain" />
          ))}
          {/* Downdraft: air dragged down by the rain, cooling as rain evaporates into it (orange = still warm, blue = chilled), then turning outward at the surface. */}
          {[-1, 1].map((side) => {
            const x = stormX + side * 30
            const d = `M${x},${baseY + 4} L${x},${groundY - 52} Q${x},${groundY - 15} ${x + side * 44},${groundY - 15} L${x + side * 78},${groundY - 15}`
            const tip = x + side * 92
            return (
              <g key={side}>
                <path d={d} fill="none" stroke="rgba(6,12,30,0.75)" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
                <path d={d} fill="none" stroke="url(#downdraft)" strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" />
                <path d={d} fill="none" className="anim-flow" stroke="rgba(255,255,255,0.9)" strokeWidth={2.5} strokeLinecap="round" />
                <polygon points={`${tip},${groundY - 15} ${tip - side * 15},${groundY - 24} ${tip - side * 15},${groundY - 6}`} fill="#3b82f6" stroke="rgba(6,12,30,0.75)" strokeWidth={1} />
              </g>
            )
          })}
          <Arrow x1={stormX} y1={baseY + 6} x2={stormX} y2={groundY - 30} color="url(#downdraft)" width={5} head={0} flow />
          <polygon points={`${stormX},${groundY - 8} ${stormX - 9},${groundY - 24} ${stormX + 9},${groundY - 24}`} fill="#3b82f6" stroke="rgba(6,12,30,0.75)" strokeWidth={1} />
          <Label x={stormX} y={groundY - 124} anchor="middle" size={12.5} weight={500}>{L('rain-cooled downdraft', 'corriente descendente enfriada por la lluvia')}</Label>
          <g transform="translate(20 78)">
            <line x1={0} x2={26} y1={0} y2={0} stroke="#fb923c" strokeWidth={6} strokeLinecap="round" />
            <Label x={34} y={4} size={12} weight={500} color="#fed7aa">{L('downdraft still warm, at cloud level', 'corriente descendente aún cálida, a nivel de la nube')}</Label>
            <line x1={0} x2={26} y1={18} y2={18} stroke="#3b82f6" strokeWidth={6} strokeLinecap="round" />
            <Label x={34} y={22} size={12} weight={500} color="#bfdbfe">{L('chilled by evaporating rain, spreading out at the surface', 'enfriada por la lluvia que se evapora, extendiéndose en la superficie')}</Label>
          </g>
        </g>
      ) : (
        <g>
          <Cumulus x={stormX} y={groundY - 150} w={70} h={44} />
          <Label x={stormX} y={groundY - 120} anchor="middle" size={13}>{result.storm.cloudName}{L(': no storm, no outflow', ': sin tormenta, sin flujo de salida')}</Label>
        </g>
      )}
      {started && (
        <g>
          {/* Cold pool: a shallow layer spreading both ways, with a raised head at each gust front */}
          <path
            d={`M${frontX},${groundY} Q${frontX - 8},${groundY - 30} ${frontX + 12},${groundY - 46} Q${frontX + 30},${groundY - 58} ${frontX + 46},${groundY - 30} L${frontXR - 46},${groundY - 30} Q${frontXR - 30},${groundY - 58} ${frontXR - 12},${groundY - 46} Q${frontXR + 8},${groundY - 30} ${frontXR},${groundY} Z`}
            fill="url(#cold)" stroke="#bfdbfe" strokeWidth={2}
          />
          {/* Outflow along the surface, away from the storm on both sides */}
          {frontX + 120 < stormX - 130 && <Arrow x1={frontX + 120} y1={groundY - 15} x2={frontX + 24} y2={groundY - 15} color="#60a5fa" width={6} head={14} flow />}
          {frontXR - 120 > stormX + 130 && <Arrow x1={frontXR - 120} y1={groundY - 15} x2={frontXR - 24} y2={groundY - 15} color="#60a5fa" width={6} head={14} flow />}
          <Label x={frontX + 20} y={groundY - 68} anchor="middle" size={14}>{L('gust front', 'frente de ráfagas')} {fmtWindSpeed(o.speedKt, windUnit)}</Label>
          {frontXR < W - 40 && <Label x={frontXR - 20} y={groundY - 68} anchor="middle" size={12.5} weight={500}>{L('other gust front', 'otro frente de ráfagas')}</Label>}
        </g>
      )}
      <Boat x={boatX} y={groundY + 4} />
      <Label x={boatX} y={groundY + 34} anchor="middle" size={13}>{L('you', 'tú')}</Label>
      {/* Distance scale */}
      <line x1={boatX} x2={stormX} y1={groundY + 52} y2={groundY + 52} stroke="rgba(255,255,255,0.7)" strokeWidth={1.5} />
      <line x1={boatX} x2={boatX} y1={groundY + 46} y2={groundY + 58} stroke="rgba(255,255,255,0.7)" strokeWidth={1.5} />
      <line x1={stormX} x2={stormX} y1={groundY + 46} y2={groundY + 58} stroke="rgba(255,255,255,0.7)" strokeWidth={1.5} />
      <Label x={(boatX + stormX) / 2} y={groundY + 72} anchor="middle" size={13} weight={500}>
        {units === 'us' ? `${(s.stormDistanceKm * 0.5399568).toFixed(1)} ${L('nautical miles', 'millas náuticas')}` : `${s.stormDistanceKm.toFixed(1)} km`}
      </Label>
      {hasStorm && (
        <Label x={20} y={60} size={17} color={o.arrived ? '#fdba74' : '#fff'}>
          {o.arrived
            ? L('Gust front has arrived — cold wind from the storm, rain still behind', 'Llegó el frente de ráfagas: viento frío de la tormenta, la lluvia todavía detrás')
            : o.speedKt <= 0
              ? L('No cold outflow', 'Sin flujo de salida frío')
              : s.outflowMinutes <= 0
                ? L(`Gust front will take ${o.arrivalMin.toFixed(0)} min to reach you`, `El frente de ráfagas tardará ${o.arrivalMin.toFixed(0)} min en llegarte`)
                : L(`${s.outflowMinutes.toFixed(0)} min elapsed · arrives in ${remaining.toFixed(0)} min`, `${s.outflowMinutes.toFixed(0)} min transcurridos · llega en ${remaining.toFixed(0)} min`)}
        </Label>
      )}
      <Label x={14} y={24} size={13} weight={500} color="#e2e8f0">{L('Side view · storm to the right', 'Vista lateral · tormenta a la derecha')}</Label>
    </>
  )
}

export function WindScene(props: Props) {
  const { scene, result } = props
  const label =
    scene === 'pressure'
      ? `${L('Pressure map. Surface wind', 'Mapa de presión. Viento en superficie')} ${fmtWind(result.pressure.surface.speedKt, result.pressure.surface.fromDeg, props.windUnit)}.`
      : scene === 'breeze'
        ? `${L('Coast cross-section.', 'Corte de la costa.')} ${result.breeze.kind === 'none' ? L('No local breeze', 'Sin brisa local') : result.breeze.kind === 'sea-breeze' ? L('sea breeze', 'brisa marina') : L('land breeze', 'brisa terrestre')}.`
        : scene === 'front'
          ? L(`Cold front, ${result.state.frontHour.toFixed(1)} hours relative to passage.`, `Frente frío, ${result.state.frontHour.toFixed(1)} horas respecto a su paso.`)
          : `${L('Thunderstorm outflow. Gust front', 'Flujo de salida de la tormenta. Frente de ráfagas')} ${fmtWindSpeed(result.outflow.speedKt, props.windUnit)}.`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full rounded-lg" preserveAspectRatio="xMidYMid meet">
      <Defs />
      <defs>
        <pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path d="M80,0 L0,0 L0,80" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        </pattern>
        <clipPath id="frame"><rect width={W} height={H} rx={8} /></clipPath>
      </defs>
      <g clipPath="url(#frame)">
        {scene === 'pressure' && <PressureMap {...props} />}
        {scene === 'breeze' && <BreezeView {...props} />}
        {scene === 'front' && <FrontView {...props} />}
        {(scene === 'outflow' || scene === 'storm') && <OutflowView {...props} />}
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- Cold front, seen from above
/**
 * Top-down map of the same cold front (north up). Here the true motion is
 * shown: the boat stays where it is and the front sweeps south-east over it.
 * Each wind arrow is the conceptual wind for that spot's own time relative to
 * the front, so the wind shift along the front is visible across the map.
 */
export function FrontMap({ result, windUnit }: { result: WindResult; windUnit: WindUnit }) {
  const s = result.state
  const f = result.front
  const MW = 800
  const MH = 400
  const cx = 400
  const cy = 215
  const PX_PER_HOUR = 20
  // Unit vector pointing the way the front travels (toward the south-east) and one along the front.
  const nx = Math.SQRT1_2
  const ny = Math.SQRT1_2
  const ax = Math.SQRT1_2
  const ay = -Math.SQRT1_2
  const d = frontPositionRelativeToObserver(s.frontHour, PX_PER_HOUR)
  const fx = cx + nx * d
  const fy = cy + ny * d
  const LEN = 900
  const p1 = [fx - ax * LEN, fy - ay * LEN]
  const p2 = [fx + ax * LEN, fy + ay * LEN]
  // Hours relative to the front's passage at any point on the map.
  const hoursAt = (x: number, y: number): number => -(((x - cx) * nx + (y - cy) * ny - d) / PX_PER_HOUR)
  const arrows: Array<{ x: number; y: number; from: number; kt: number; cold: boolean }> = []
  for (let gx = 70; gx < MW; gx += 110) {
    for (let gy = 60; gy < MH; gy += 85) {
      if (Math.hypot(gx - cx, gy - cy) < 55 || Math.hypot(gx - 748, gy - 52) < 60) continue
      const h = hoursAt(gx, gy)
      if (Math.abs(h) < 0.9) continue // inside the squall line
      const w = coldFrontState(h, s.frontStrength).wind
      arrows.push({ x: gx, y: gy, from: w.fromDeg, kt: w.speedKt, cold: h > 0 })
    }
  }
  const arrow = (x: number, y: number, fromDeg: number, kt: number, color: string, width: number, key?: string) => {
    const b = rad(fromDeg + 180)
    const len = 12 + Math.min(26, kt * 0.9)
    return (
      <Arrow key={key} x1={x - Math.sin(b) * len} y1={y + Math.cos(b) * len} x2={x + Math.sin(b) * len} y2={y - Math.cos(b) * len} color={color} width={width} head={width + 6} />
    )
  }
  const along = Array.from({ length: 23 }, (_, i) => (i - 11) * 78)
  // Keep the air-mass captions clear of the boat and its label.
  const clear = (x: number, y: number, dy: number): [number, number] => (Math.abs(x - cx) < 185 && Math.abs(y - cy) < 100 ? [x, cy + dy] : [x, y])
  const [coldX, coldY] = clear(Math.max(120, Math.min(fx - nx * 150 - 40, 560)), Math.max(120, Math.min(fy - ny * 150, 330)), -78)
  const [warmX, warmY] = clear(Math.max(240, Math.min(fx + nx * 190, 700)), Math.max(60, Math.min(fy + ny * 190, 340)), 112)
  return (
    <svg viewBox={`0 0 ${MW} ${MH}`} role="img" aria-label={L(`Map of the cold front, ${s.frontHour.toFixed(1)} hours relative to its passage over the boat.`, `Mapa del frente frío, ${s.frontHour.toFixed(1)} horas respecto a su paso sobre el barco.`)} className="block h-auto w-full rounded-lg" preserveAspectRatio="xMidYMid meet">
      <defs>
        <clipPath id="mapframe"><rect width={MW} height={MH} rx={8} /></clipPath>
        <pattern id="mapgrid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path d="M80,0 L0,0 L0,80" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        </pattern>
        <linearGradient id="land2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5d8a4a" /><stop offset="1" stopColor="#c9b27c" /></linearGradient>
      </defs>
      <g clipPath="url(#mapframe)">
        <rect width={MW} height={MH} fill="#1583a8" />
        {/* Warm air ahead of the front, cold air behind it */}
        <polygon points={`${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p2[0] + nx * 1400},${p2[1] + ny * 1400} ${p1[0] + nx * 1400},${p1[1] + ny * 1400}`} fill="rgba(253,186,116,0.16)" />
        <polygon points={`${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p2[0] - nx * 1400},${p2[1] - ny * 1400} ${p1[0] - nx * 1400},${p1[1] - ny * 1400}`} fill="rgba(59,130,246,0.34)" />
        <rect width={MW} height={MH} fill="url(#mapgrid)" />
        {/* The Texas coast across the north-west corner */}
        <path d="M-10,250 C90,215 130,150 215,118 C290,90 330,40 400,-10 L-10,-10 Z" fill="url(#land2)" stroke="#27456f" strokeWidth={2} />
        <Label x={70} y={70} size={13} color="#fffbeb">{L('Texas coast', 'Costa de Texas')}</Label>
        <Label x={650} y={372} size={13} color="#e0f2fe" anchor="middle">{L('Gulf of Mexico', 'Golfo de México')}</Label>
        {/* High cloud well ahead of the front */}
        {[150, 215].map((off, i) => (
          <line key={off} x1={fx + nx * off - ax * 620} y1={fy + ny * off - ay * 620} x2={fx + nx * off + ax * 620} y2={fy + ny * off + ay * 620} stroke={`rgba(255,255,255,${0.2 - i * 0.07})`} strokeWidth={34} strokeLinecap="round" />
        ))}
        {/* Wind field */}
        {arrows.map((a) => arrow(a.x, a.y, a.from, a.kt, a.cold ? '#bfdbfe' : '#fed7aa', 3, `${a.x}-${a.y}`))}
        {/* Line of storms along the front, with rain */}
        {along.map((u, i) => {
          const bx = fx + ax * u + nx * 6
          const by = fy + ay * u + ny * 6
          return (
            <g key={u} className="anim-float" style={{ animationDelay: `${-(i % 5)}s` }}>
              <circle cx={bx} cy={by} r={24} fill="#27456f" />
              <circle cx={bx + 14} cy={by - 12} r={17} fill="#27456f" />
              <circle cx={bx} cy={by} r={21.5} fill="#f1f5f9" />
              <circle cx={bx + 14} cy={by - 12} r={14.5} fill="#ffffff" />
              <circle cx={bx - 7} cy={by + 6} r={11} fill="#cbd5e1" />
            </g>
          )
        })}
        {/* Cold-front symbol: a blue line with teeth pointing the way it moves */}
        <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="#1d4ed8" strokeWidth={5} />
        {along.map((u) => {
          const tx = fx + ax * (u + 39)
          const ty = fy + ay * (u + 39)
          return <polygon key={u} points={`${tx - ax * 13},${ty - ay * 13} ${tx + ax * 13},${ty + ay * 13} ${tx + nx * 17},${ty + ny * 17}`} fill="#1d4ed8" stroke="#dbeafe" strokeWidth={1} />
        })}
        {/* Your boat, with the wind it feels */}
        <circle cx={cx} cy={cy} r={44} fill="rgba(7,13,28,0.45)" stroke="rgba(255,255,255,0.6)" strokeDasharray="4 5" />
        {arrow(cx, cy - 4, f.wind.fromDeg, f.wind.speedKt, '#fb923c', 6)}
        <Boat x={cx} y={cy + 18} scale={0.75} />
        <Label x={cx} y={cy + 66} anchor="middle" size={13}>{L('you', 'tú')}: {compassPoint(f.wind.fromDeg)} {fmtWindSpeed(f.wind.speedKt, windUnit)}</Label>
        {/* Captions */}
        <Label x={coldX} y={coldY} anchor="middle" size={14} color="#dbeafe">{L('cold, dry air', 'aire frío y seco')}</Label>
        <Label x={warmX} y={warmY} anchor="middle" size={14} color="#fff7ed">{L('warm, humid air', 'aire cálido y húmedo')}</Label>
        <Label x={14} y={MH - 14} size={12.5} weight={500} color="#e2e8f0">{L('Top-down map, north up · the front travels south-east →', 'Mapa visto desde arriba, norte arriba · el frente avanza hacia el sureste →')}</Label>
        <g transform="translate(748 52)">
          <circle r={28} fill="rgba(7,13,28,0.7)" stroke="rgba(255,255,255,0.5)" />
          <path d="M0,-22 L6,0 L0,-5 L-6,0 Z" fill="#f87171" />
          <path d="M0,22 L6,0 L0,5 L-6,0 Z" fill="#e2e8f0" />
          <text y={-32} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">N</text>
        </g>
      </g>
    </svg>
  )
}
