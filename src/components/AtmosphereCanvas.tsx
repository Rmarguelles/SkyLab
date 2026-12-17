/**
 * Animated cross-section of the atmosphere.
 *
 * What is tied to the model: every vertical position (parcel height, cloud
 * base and top, condensation level, freezing level, inversion, tropopause),
 * the parcel's size (its calculated expansion), its colour (buoyancy) and the
 * presence of droplets (saturation).
 *
 * What is illustration: cloud shapes and widths, the horizontal scale, the
 * coastline, and the wind arrows (which are user-set, not calculated).
 */
import { useEffect, useRef } from 'react'
import type { HudKey } from '../learn/levels'
import type { CloudDiagnosis, CloudType } from '../physics/clouds'
import { KELVIN } from '../physics/constants'
import type { ModelResult } from '../physics/model'
import { parcelAt } from '../physics/model'
import { NEUTRAL_BAND_C } from '../physics/parcel'
import { mToFt } from '../physics/units'
import { fmtAlt, fmtPercent, fmtTemp, fmtTempDelta, fmtWind, type UnitSystem, type WindUnit } from '../ui/format'
import { windAt } from '../ui/wind'
import { L } from '../i18n'

interface Props {
  model: ModelResult
  cloud: CloudDiagnosis
  parcelZM: number
  units: UnitSystem
  windUnit: WindUnit
  /** Show up to 30 km instead of 16 km. */
  expanded: boolean
  ariaLabel: string
  /** Which overlays have been introduced so far (everything in the Free Lab). */
  hud: Set<HudKey>
}

type Rgb = [number, number, number]

const SKY_STOPS: Array<[number, Rgb]> = [
  [0, [164, 211, 240]],
  [3000, [112, 178, 230]],
  [8000, [62, 126, 200]],
  [16000, [22, 56, 120]],
  [30000, [5, 10, 34]],
]

const TEMP_STOPS: Array<[number, Rgb]> = [
  [-80, [30, 58, 138]],
  [-40, [59, 130, 246]],
  [0, [226, 232, 240]],
  [20, [251, 146, 60]],
  [42, [220, 38, 38]],
]

function rampColor(stops: Array<[number, Rgb]>, x: number): Rgb {
  if (x <= stops[0][0]) return stops[0][1]
  for (let i = 0; i < stops.length - 1; i++) {
    const [x0, c0] = stops[i]
    const [x1, c1] = stops[i + 1]
    if (x <= x1) {
      const f = (x - x0) / (x1 - x0)
      return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f]
    }
  }
  return stops[stops.length - 1][1]
}
const css = (c: Rgb, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

/** Deterministic pseudo-random numbers so clouds keep their shape between frames. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20240607)
const PUFFS = Array.from({ length: 900 }, () => ({ x: rand() * 2 - 1, r: rand(), phase: rand() * Math.PI * 2 }))
const DROPS = Array.from({ length: 28 }, () => ({ a: rand() * Math.PI * 2, d: Math.sqrt(rand()), s: 0.4 + rand() }))

const STARS = Array.from({ length: 70 }, () => ({ x: rand(), z: 10500 + rand() * 19500, phase: rand() * Math.PI * 2, size: 0.6 + rand() * 1.1 }))
const OUTLINE = '#27456f'

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number }

const TOWER_TYPES: CloudType[] = ['cumulus', 'towering-cumulus', 'cumulonimbus']

interface Smooth {
  baseM: number
  topM: number
  alpha: number
  type: CloudType
  anvil: number
  /** 0 = a narrow buoyant heap, 1 = a sheet across the whole view. */
  spread: number
}

export function AtmosphereCanvas(props: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const latest = useRef<Props>(props)
  latest.current = props

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const layer = document.createElement('canvas')
    const lctx = layer.getContext('2d')
    if (!lctx) return
    // A copy of the cloud layer, darkened, used as its cut-out shadow.
    const shadowLayer = document.createElement('canvas')
    const sctx = shadowLayer.getContext('2d')
    if (!sctx) return
    // One lit sphere, drawn once and stamped for every puff (far cheaper than a gradient per puff).
    const SPRITE = 96
    const sprite = document.createElement('canvas')
    sprite.width = SPRITE
    sprite.height = SPRITE
    const spr = sprite.getContext('2d')
    if (!spr) return
    {
      const c = SPRITE / 2
      const g = spr.createRadialGradient(c - c * 0.38, c - c * 0.42, c * 0.08, c, c, c)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.62, '#fbfdff')
      g.addColorStop(1, '#d3deee')
      spr.fillStyle = g
      spr.beginPath()
      spr.arc(c, c, c - 0.5, 0, Math.PI * 2)
      spr.fill()
    }

    let width = 0
    let height = 0
    let dpr = 1
    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = Math.max(260, rect.width)
      height = Math.max(260, rect.height)
      for (const c of [canvas, layer, shadowLayer]) {
        c.width = Math.round(width * dpr)
        c.height = Math.round(height * dpr)
      }
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)

    const smooth: Smooth = {
      baseM: latest.current.cloud.baseM,
      topM: latest.current.cloud.topM,
      alpha: latest.current.cloud.type === 'none' ? 0 : 1,
      type: latest.current.cloud.type,
      anvil: 0,
      spread: 0,
    }
    let zMaxSmooth = latest.current.expanded ? 30000 : 16000
    // Purely decorative animation state (never feeds back into the model).
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const sparks: Spark[] = []
    // Parallax: depth layers slide sideways with the pointer and a slow sway.
    // The measurement plane (parcel, cloud face, level lines) never moves.
    let parTarget = 0
    let par = 0
    // Fraction of recent frames that ran slowly; above half, the costliest depth effects are skipped.
    let slowness = 0
    const onPointer = (e: PointerEvent) => {
      const rect = wrap.getBoundingClientRect()
      parTarget = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1))
    }
    const onLeave = () => {
      parTarget = 0
    }
    wrap.addEventListener('pointermove', onPointer)
    wrap.addEventListener('pointerleave', onLeave)
    let lastZ = latest.current.parcelZM
    let stretch = 0
    let raf = 0
    let last = performance.now()

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const t = now / 1000
      const { model, cloud, parcelZM, units, windUnit, expanded, hud } = latest.current
      const s = model.scenario
      const env = model.env

      // Ease view height and cloud geometry so changes glide instead of jumping.
      const ease = 1 - Math.exp(-dt * 7)
      zMaxSmooth += ((expanded ? 30000 : 16000) - zMaxSmooth) * ease
      slowness = slowness * 0.96 + (dt > 0.03 ? 0.04 : 0)
      const lowDetail = slowness > 0.5
      par += ((calm ? 0 : parTarget + Math.sin(t * 0.22) * 0.3) - par) * Math.min(1, dt * 4)
      const zMax = zMaxSmooth
      if (cloud.type !== 'none') {
        if (smooth.alpha < 0.02) {
          smooth.baseM = cloud.baseM
          smooth.topM = cloud.topM
        }
        smooth.type = cloud.type
        smooth.baseM += (cloud.baseM - smooth.baseM) * ease
        smooth.topM += (cloud.topM - smooth.topM) * ease
      }
      smooth.alpha += ((cloud.type === 'none' ? 0 : 1) - smooth.alpha) * ease
      smooth.anvil += ((cloud.anvil ? 1 : 0) - smooth.anvil) * (1 - Math.exp(-dt * 2.5))
      // How far the cloud spreads sideways follows how buoyant it is: strongly buoyant air
      // goes up as a narrow heap, barely buoyant air bulges, non-buoyant air lies flat.
      if (cloud.type !== 'none') {
        const k = Math.max(0, Math.min(1, (0.8 - cloud.meanExcessC) / 1.6))
        const target = cloud.type === 'fog' || cloud.type === 'stratocumulus' ? 1 : k * k * (3 - 2 * k)
        smooth.spread += (target - smooth.spread) * (1 - Math.exp(-dt * 4))
      }

      const narrow = width < 520
      const padL = narrow ? 40 : 52
      const padR = narrow ? 54 : 66
      const padT = 10
      const groundH = narrow ? 48 : 68
      const groundY = height - groundH
      const plotW = width - padL - padR
      const yOf = (zM: number): number => groundY - (zM / zMax) * (groundY - padT)
      const font = (px: number, weight = 500): string =>
        `${weight} ${px}px Inter, ui-sans-serif, system-ui, sans-serif`
      const text = (
        str: string,
        x: number,
        y: number,
        opts: { align?: CanvasTextAlign; color?: string; size?: number; weight?: number; halo?: boolean } = {},
      ) => {
        ctx.font = font(opts.size ?? 11, opts.weight ?? 500)
        ctx.textAlign = opts.align ?? 'left'
        ctx.textBaseline = 'middle'
        if (opts.halo !== false) {
          ctx.lineWidth = 3
          ctx.lineJoin = 'round'
          ctx.strokeStyle = 'rgba(6,12,30,0.8)'
          ctx.strokeText(str, x, y)
        }
        ctx.fillStyle = opts.color ?? '#ffffff'
        ctx.fillText(str, x, y)
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // ---------- Margins ----------
      ctx.fillStyle = '#0b1426'
      ctx.fillRect(0, 0, width, height)

      // ---------- Sky ----------
      const sky = ctx.createLinearGradient(0, groundY, 0, padT)
      for (const [z] of SKY_STOPS) {
        if (z < zMax) sky.addColorStop(z / zMax, css(rampColor(SKY_STOPS, z)))
      }
      sky.addColorStop(1, css(rampColor(SKY_STOPS, zMax)))
      ctx.fillStyle = sky
      ctx.fillRect(padL, padT, plotW, groundY - padT)

      // Stars where the sky is thin and dark (decoration).
      for (const st of STARS) {
        if (st.z > zMax) continue
        const depth = Math.min(1, (st.z - 10000) / 7000)
        const twinkle = calm ? 0.8 : 0.55 + 0.45 * Math.sin(t * 2.2 + st.phase)
        ctx.fillStyle = `rgba(255,255,255,${0.85 * depth * twinkle})`
        ctx.beginPath()
        ctx.arc(padL + 12 + st.x * (plotW - 24) + par * 2, yOf(st.z), st.size, 0, Math.PI * 2)
        ctx.fill()
      }
      // A stylised sun with slowly turning rays (decoration).
      {
        const sx = padL + plotW * 0.4 + par * 4
        const sy = yOf(zMax * 0.64)
        const sr = narrow ? 11 : 15
        const halo = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 3.2)
        halo.addColorStop(0, 'rgba(255,236,150,0.55)')
        halo.addColorStop(1, 'rgba(255,236,150,0)')
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(sx, sy, sr * 3.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,226,120,0.9)'
        ctx.lineWidth = 2.5
        ctx.lineCap = 'round'
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + (calm ? 0 : t * 0.25)
          const pulse = calm ? 0 : Math.sin(t * 2 + i) * 1.5
          ctx.beginPath()
          ctx.moveTo(sx + Math.cos(a) * (sr + 5), sy + Math.sin(a) * (sr + 5))
          ctx.lineTo(sx + Math.cos(a) * (sr + 11 + pulse), sy + Math.sin(a) * (sr + 11 + pulse))
          ctx.stroke()
        }
        ctx.lineCap = 'butt'
        ctx.fillStyle = '#ffe066'
        ctx.strokeStyle = '#f59e0b'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(sx, sy, sr, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // ---------- Environment temperature strip (left edge) ----------
      const stripW = 7
      const strip = ctx.createLinearGradient(0, groundY, 0, padT)
      const stripSteps = 40
      for (let i = 0; i <= stripSteps; i++) {
        const z = (zMax * i) / stripSteps
        strip.addColorStop(i / stripSteps, css(rampColor(TEMP_STOPS, env.temperatureC(z))))
      }
      if (hud.has('envTemp')) {
        ctx.fillStyle = strip
        ctx.fillRect(padL, padT, stripW, groundY - padT)
      }

      // ---------- Altitude grid ----------
      const gridKm = zMax > 20000 ? 5 : 2
      for (let km = 0; km * 1000 <= zMax + 1; km += gridKm) {
        const y = yOf(km * 1000)
        if (y < padT - 1) break
        if (km > 0) {
          ctx.strokeStyle = 'rgba(255,255,255,0.14)'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(padL + stripW, y + 0.5)
          ctx.lineTo(padL + plotW, y + 0.5)
          ctx.stroke()
        }
        text(`${km} km`, padL - 6, y, { align: 'right', color: '#cbd5e1', size: 11, halo: false })
        const ft = Math.round(mToFt(km * 1000) / 100) * 100
        text(km === 0 ? '0 ft' : `${ft.toLocaleString('en-US')} ft`, padL + plotW + 6, y, {
          color: '#cbd5e1', size: narrow ? 9.5 : 10.5, halo: false,
        })
        if (hud.has('envTemp') && km > 0 && y > padT + 8) {
          text(fmtTemp(env.temperatureC(km * 1000), units, 0), padL + stripW + 5, y - 8, {
            color: 'rgba(255,255,255,0.92)', size: 10.5,
          })
        }
      }

      // ---------- Inversion band ----------
      const inv = hud.has('inversion') ? env.inversion : null
      if (inv) {
        const y0 = yOf(inv.baseM + inv.thicknessM)
        const y1 = yOf(inv.baseM)
        ctx.fillStyle = 'rgba(251,146,60,0.30)'
        ctx.fillRect(padL + stripW, y0, plotW - stripW, Math.max(2, y1 - y0))
      }

      // ---------- Ground: a small stage set receding toward the horizon (decoration, except the heat shimmer) ----------
      const coastX = padL + plotW * 0.5
      const hz = groundY // horizon = the surface at the measurement plane
      ctx.save()
      ctx.beginPath()
      ctx.rect(padL, padT, plotW, height - padT)
      ctx.clip()

      // Far layer: haze, a distant skyline and an offshore platform, well behind the parcel.
      const haze = ctx.createLinearGradient(0, hz - 52, 0, hz)
      haze.addColorStop(0, 'rgba(255,255,255,0)')
      haze.addColorStop(1, 'rgba(255,255,255,0.34)')
      ctx.fillStyle = haze
      ctx.fillRect(padL, hz - 52, plotW, 52)
      const far = par * 6
      ctx.fillStyle = 'rgba(70,104,150,0.5)'
      for (let i = 0; i < 16; i++) {
        const q = PUFFS[i * 7]
        const bw = 7 + q.r * 9
        const bh = 3 + ((q.x + 1) / 2) * (i % 5 === 0 ? 13 : 7)
        ctx.fillRect(coastX + 46 + i * ((plotW * 0.5 - 56) / 16) + far, hz - 4 - bh, bw, bh)
      }
      {
        const ox = padL + plotW * 0.33 + far
        ctx.fillRect(ox - 7, hz - 7, 14, 3)
        ctx.fillRect(ox - 6, hz - 4, 1.5, 4)
        ctx.fillRect(ox + 4.5, hz - 4, 1.5, 4)
        ctx.fillRect(ox - 1, hz - 15, 2, 8)
      }

      // Sea: lighter at the horizon, darker and choppier toward the viewer.
      const sea = ctx.createLinearGradient(0, hz, 0, height)
      sea.addColorStop(0, '#6fd0e6')
      sea.addColorStop(0.3, '#229ec6')
      sea.addColorStop(1, '#0a3f66')
      ctx.fillStyle = sea
      ctx.fillRect(padL, hz, plotW, groundH)
      const swell = (row: number, x: number): number =>
        Math.sin(x * (0.12 - row * 0.02) + t * (1.5 - row * 0.2) + row * 1.7) * (0.8 + row * 0.75) + Math.sin(x * 0.11 - t * 0.9 + row) * (0.3 + row * 0.2)
      const rowY = [0.07, 0.2, 0.38, 0.6, 0.86]
      const waveColors = ['#4fbfdc', '#2aa5cb', '#1787b0', '#0f6a92', '#0b5078']
      for (let row = 0; row < rowY.length; row++) {
        const yy = hz + rowY[row] * groundH
        const slide = -par * (2 + row * 4)
        ctx.fillStyle = waveColors[row]
        ctx.beginPath()
        ctx.moveTo(padL, height)
        for (let x = padL; x <= padL + plotW; x += 4) ctx.lineTo(x, yy + (calm ? 0 : swell(row, x + slide)))
        ctx.lineTo(padL + plotW, height)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = `rgba(255,255,255,${0.3 + row * 0.09})`
        ctx.lineWidth = 0.8 + row * 0.25
        ctx.beginPath()
        for (let x = padL; x <= padL + plotW; x += 4) {
          const yw = yy + (calm ? 0 : swell(row, x + slide))
          if (x === padL) ctx.moveTo(x, yw)
          else ctx.lineTo(x, yw)
        }
        ctx.stroke()
      }
      // Sun glitter on the water.
      for (let i = 0; i < 12; i++) {
        const gx = padL + plotW * 0.4 + Math.sin(i * 12.9) * (10 + i * 5) - par * i
        const gy = hz + 4 + (i / 12) * (groundH - 10)
        const a = calm ? 0.35 : 0.2 + 0.4 * Math.max(0, Math.sin(t * 3.1 + i * 2.3))
        ctx.fillStyle = `rgba(255,244,190,${a})`
        ctx.fillRect(gx, gy, 5 + i * 0.9, 1.3)
      }

      // Sailboat with its reflection, bobbing on the swell.
      {
        const bx0 = padL + plotW * 0.17 - par * 5
        const by0 = hz + groundH * 0.3 + (calm ? 0 : swell(1, bx0))
        const tilt = calm ? 0 : Math.sin(t * 1.4) * 0.07
        const drawBoat = (flip: number, alpha: number) => {
          ctx.save()
          ctx.globalAlpha = alpha
          ctx.translate(bx0, by0)
          ctx.scale(1.15, 1.15 * flip)
          ctx.rotate(tilt * flip)
          ctx.strokeStyle = OUTLINE
          ctx.lineWidth = 1.2
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.moveTo(1, -22)
          ctx.lineTo(13, -3)
          ctx.lineTo(1, -3)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = '#ffd166'
          ctx.beginPath()
          ctx.moveTo(-1, -18)
          ctx.lineTo(-9, -3)
          ctx.lineTo(-1, -3)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
          const hull = ctx.createLinearGradient(0, -1, 0, 5)
          hull.addColorStop(0, '#ff6b8b')
          hull.addColorStop(1, '#b8284c')
          ctx.fillStyle = hull
          ctx.beginPath()
          ctx.moveTo(-12, -1)
          ctx.lineTo(15, -1)
          ctx.lineTo(10, 5)
          ctx.lineTo(-8, 5)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
          ctx.restore()
        }
        ctx.save()
        ctx.translate(0, 9)
        drawBoat(-1, 0.22)
        ctx.restore()
        drawBoat(1, 1)
      }

      // Land: a sandy shelf that comes forward, with its own shadow on the water.
      const landShift = -par * 3
      const shore = (ctx2: CanvasRenderingContext2D, dx: number, dy: number) => {
        ctx2.beginPath()
        ctx2.moveTo(coastX - 60 + landShift * 2 + dx, height + dy)
        ctx2.quadraticCurveTo(coastX - 34 + landShift + dx, hz + groundH * 0.45 + dy, coastX - 6 + dx, hz + 7 + dy)
        ctx2.quadraticCurveTo(coastX + 10 + dx, hz - 5 + dy, coastX + 36 + dx, hz - 4 + dy)
        ctx2.lineTo(padL + plotW + dx, hz - 4 + dy)
        ctx2.lineTo(padL + plotW + dx, height + dy)
        ctx2.closePath()
      }
      ctx.fillStyle = 'rgba(6,28,56,0.35)'
      shore(ctx, -7, 4)
      ctx.fill()
      const land = ctx.createLinearGradient(0, hz - 5, 0, height)
      land.addColorStop(0, '#8cc264')
      land.addColorStop(0.14, '#6fa551')
      land.addColorStop(0.2, '#f0d79a')
      land.addColorStop(1, '#b98f52')
      ctx.fillStyle = land
      shore(ctx, 0, 0)
      ctx.fill()
      // Lit edge along the top of the shelf.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(coastX - 6, hz + 7)
      ctx.quadraticCurveTo(coastX + 10, hz - 5, coastX + 36, hz - 4)
      ctx.lineTo(padL + plotW, hz - 4)
      ctx.stroke()
      // Wet sand and foam where the swell meets the beach.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = 2
      ctx.beginPath()
      const lap = calm ? 0 : Math.sin(t * 1.3) * 2.5
      ctx.moveTo(coastX - 60 + landShift * 2 - 3 + lap, height)
      ctx.quadraticCurveTo(coastX - 36 + landShift + lap, hz + groundH * 0.45, coastX - 9 + lap * 0.4, hz + 9)
      ctx.stroke()

      // Stilt houses in the middle distance.
      const house = (hx: number, hy: number, sc: number, color: string) => {
        ctx.save()
        ctx.translate(hx - par * 2, hy)
        ctx.scale(sc, sc)
        ctx.fillStyle = 'rgba(40,30,20,0.25)'
        ctx.beginPath()
        ctx.ellipse(6, 1, 13, 2.5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#6b4a2b'
        ctx.lineWidth = 1.2
        for (const lx of [-6, 0, 6]) {
          ctx.beginPath()
          ctx.moveTo(lx, 0)
          ctx.lineTo(lx, -6)
          ctx.stroke()
        }
        ctx.fillStyle = color
        ctx.fillRect(-8, -14, 16, 8)
        ctx.fillStyle = 'rgba(0,0,0,0.18)'
        ctx.fillRect(4, -14, 4, 8)
        ctx.fillStyle = '#8a4b3a'
        ctx.beginPath()
        ctx.moveTo(-10, -14)
        ctx.lineTo(0, -21)
        ctx.lineTo(10, -14)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      house(padL + plotW * 0.86, hz + 3, narrow ? 0.7 : 0.9, '#f7b267')
      house(padL + plotW * 0.92, hz + 8, narrow ? 0.85 : 1.1, '#9ad1d4')

      // Palm trees at two depths.
      const palm = (px: number, baseY: number, hgt: number, phase: number, depth: number) => {
        const sway = calm ? 0 : Math.sin(t * 1.1 + phase) * 3
        const bx = px - par * depth
        const topX = bx + 4 + sway
        const topY = baseY - hgt
        ctx.fillStyle = 'rgba(40,30,20,0.28)'
        ctx.beginPath()
        ctx.ellipse(bx + hgt * 0.35, baseY + 1.5, hgt * 0.5, 2.5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#7a5631'
        ctx.lineWidth = Math.max(2.5, hgt * 0.13)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(bx, baseY)
        ctx.quadraticCurveTo(bx + 1, baseY - hgt * 0.5, topX, topY)
        ctx.stroke()
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI * 0.98 + (i / 5) * Math.PI * 0.96 + sway * 0.03
          const len = hgt * 0.6
          ctx.strokeStyle = i % 2 === 0 ? '#2f8a43' : '#3fa857'
          ctx.lineWidth = Math.max(2, hgt * 0.11)
          ctx.beginPath()
          ctx.moveTo(topX, topY)
          ctx.quadraticCurveTo(topX + Math.cos(a) * len * 0.6, topY + Math.sin(a) * len * 0.6 - 3, topX + Math.cos(a) * len, topY + Math.sin(a) * len * 0.5 + 3)
          ctx.stroke()
        }
        ctx.lineCap = 'butt'
      }
      palm(padL + plotW * 0.7, hz - 3, narrow ? 13 : 17, 0, 2)
      palm(padL + plotW * 0.79, hz + groundH * 0.3, narrow ? 22 : 31, 1.7, 7)

      // Heat shimmer over the land: stronger when the surface is heating the parcel (model input).
      if (s.heatingExcessC > 0.05 && !calm) {
        const hx = padL + plotW * 0.6
        ctx.lineWidth = 1.5
        for (let i = -2; i <= 2; i++) {
          const rise = (t * 22 + i * 13) % 34
          ctx.strokeStyle = `rgba(255,214,150,${Math.min(0.75, 0.2 + s.heatingExcessC * 0.15) * (1 - rise / 34)})`
          ctx.beginPath()
          for (let k = 0; k <= 10; k++) {
            const yy = groundY - 8 - rise - k * 1.6
            const xx = hx + i * 11 + Math.sin(k * 0.9 + t * 5 + i) * 2.2
            if (k === 0) ctx.moveTo(xx, yy)
            else ctx.lineTo(xx, yy)
          }
          ctx.stroke()
        }
      }
      // Gulls gliding over the water.
      if (!calm) {
        for (let i = 0; i < 2; i++) {
          const span = coastX - padL - 30
          const gx = padL + 15 + ((t * (9 + i * 4) + i * 160) % span)
          const gy = groundY - 26 - i * 16 + Math.sin(t * 0.8 + i * 2) * 4
          const flap = Math.sin(t * 6 + i * 1.3) * 3
          ctx.strokeStyle = 'rgba(255,255,255,0.95)'
          ctx.lineWidth = 1.6
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(gx - 6, gy - flap)
          ctx.quadraticCurveTo(gx - 3, gy - 3, gx, gy)
          ctx.quadraticCurveTo(gx + 3, gy - 3, gx + 6, gy - flap)
          ctx.stroke()
          ctx.lineCap = 'butt'
        }
      }
      // Foreground dune grass, closest to the viewer.
      for (let i = 0; i < 9; i++) {
        const q = PUFFS[i * 11 + 3]
        const gx = padL + plotW * (0.62 + i * 0.045) - par * 13
        const sway = calm ? 0 : Math.sin(t * 1.8 + q.phase) * 3
        ctx.strokeStyle = i % 2 === 0 ? '#4d8f3f' : '#6aa84f'
        ctx.lineWidth = 1.6
        ctx.lineCap = 'round'
        for (let b = -1; b <= 1; b++) {
          const hgt = 9 + q.r * 9
          ctx.beginPath()
          ctx.moveTo(gx + b * 2, height)
          ctx.quadraticCurveTo(gx + b * 3, height - hgt * 0.6, gx + b * 5 + sway, height - hgt)
          ctx.stroke()
        }
        ctx.lineCap = 'butt'
      }
      ctx.restore()
      text(L('Gulf of Mexico', 'Golfo de México'), padL + plotW * 0.27, height - 11, { color: '#e0f2fe', size: narrow ? 10 : 11.5, align: 'center' })
      text(L('Galveston coast', 'Costa de Galveston'), padL + plotW * 0.76, height - 11, { color: '#fffbeb', size: narrow ? 10 : 11.5, align: 'center' })

      // ---------- Cloud ----------
      const cx = padL + plotW * 0.6
      if (smooth.alpha > 0.01) {
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        lctx.clearRect(0, 0, width, height)
        const yBase = yOf(smooth.baseM)
        const depthM = Math.max(0, smooth.topM - smooth.baseM)
        const yTop = yOf(smooth.topM)
        const h = Math.max(0, yBase - yTop)
        // Puffs are collected first, then drawn in two passes (outline, then fill)
        // so the cloud reads as one bold shape.
        const pending: Array<[number, number, number]> = []
        let clipY: number | null = null
        // Solid body of a layer cloud, painted over the puffs so no outlines show through it.
        let slab: { x: number; y: number; w: number; h: number } | null = null as { x: number; y: number; w: number; h: number } | null
        const puff = (x: number, y: number, r: number) => {
          pending.push([x, y, r])
        }
        const cartoon = smooth.type !== 'fog' && smooth.type !== 'cirrostratus'
        let shadeTop = yTop
        let shadeBottom = yBase
        let baseDarkness = Math.min(0.5, 0.14 + (depthM / 1000) * 0.04)

        if (smooth.type === 'fog') {
          // Fog: cloud resting on the surface. Depth is at least an illustrative ~120 m.
          const fogTop = Math.min(yOf(Math.max(smooth.topM, 120)), groundY - 7)
          const g = lctx.createLinearGradient(0, fogTop - 8, 0, groundY + 6)
          g.addColorStop(0, 'rgba(255,255,255,0)')
          g.addColorStop(0.45, 'rgba(240,244,248,0.8)')
          g.addColorStop(1, 'rgba(232,238,244,0.92)')
          lctx.fillStyle = g
          lctx.fillRect(padL + stripW, fogTop - 8, plotW - stripW, groundY + 6 - (fogTop - 8))
          for (let i = 0; i < 26; i++) {
            const p = PUFFS[i]
            const x = padL + ((i + 0.5) / 26) * plotW + Math.sin(t * 0.25 + p.phase) * 6
            puff(x, fogTop + 2 + p.r * 4, 12 + p.r * 9)
          }
          baseDarkness = 0
        } else if (TOWER_TYPES.includes(smooth.type)) {
          // Convective tower: flat base at the condensation level, lumpy sides and top.
          const depthKm = depthM / 1000
          const narrowHalf = Math.min(plotW * 0.2, 20 + depthKm * 16)
          const baseHalf = narrowHalf + (plotW * 0.47 - narrowHalf) * smooth.spread * smooth.spread
          const anvilHalf = Math.max(baseHalf, Math.min(plotW * 0.4, narrowHalf * 2.6))
          // The anvil occupies roughly the top 1.5 km of a deep cloud.
          const anvilStart = 1 - Math.min(0.3, 1500 / Math.max(depthM, 1))
          const halfAt = (f: number): number => {
            const tower = baseHalf * (1 - 0.4 * Math.pow(f, 1.5))
            const spread = smooth.anvil * Math.max(0, Math.min(1, (f - anvilStart) / ((1 - anvilStart) * 0.45)))
            return tower + (anvilHalf - tower) * spread * spread * (3 - 2 * spread)
          }
          clipY = yBase
          lctx.save()
          lctx.beginPath()
          lctx.rect(0, 0, width, yBase)
          lctx.clip()
          if (h < 5) {
            lctx.fillStyle = 'rgba(255,255,255,0.9)'
            lctx.beginPath()
            lctx.ellipse(cx, yBase, baseHalf * 0.7, Math.max(1.5, h), 0, Math.PI, 0)
            lctx.fill()
          } else {
            const rowGap = 8
            const rows = Math.floor(h / rowGap) + 1
            for (let k = 0; k < rows; k++) {
              const hp = k * rowGap
              const f = Math.min(1, hp / h)
              const half = halfAt(f)
              const inAnvil = smooth.anvil > 0.3 && f > anvilStart + (1 - anvilStart) * 0.3
              const rBase = inAnvil ? 13 : Math.max(9, Math.min(half * 0.5, 24))
              // Enough overlapping puffs to fill the row solidly, edge to edge.
              const n = Math.max(2, Math.ceil((2 * half) / (rBase * 0.8)))
              for (let j = 0; j < n; j++) {
                const p = PUFFS[(k * 37 + j * 11) % PUFFS.length]
                const r = Math.min(rBase * (0.75 + p.r * 0.55), h * 0.6 + 5)
                const span = Math.max(0, half - r * 0.6)
                const x = cx + (n === 1 ? 0 : -span + (2 * span * j) / (n - 1)) + p.x * rBase * 0.35 + Math.sin(t * 0.5 + p.phase) * 1.2
                // Keep each puff inside the calculated cloud top.
                const y = Math.max(yBase - hp + (p.r - 0.5) * 3, yTop + r * 0.82)
                puff(x, y, r)
              }
            }
          }
          lctx.restore()
        } else {
          // Layer cloud: spreads sideways. Its width grows continuously as the air becomes less buoyant.
          const lumpy = smooth.type === 'stratocumulus'
          const thin = smooth.type === 'cirrostratus'
          const left = padL + stripW + 6
          const right = padL + plotW - 6
          const narrowHalf = Math.min(plotW * 0.2, 20 + (depthM / 1000) * 16)
          const sp = smooth.spread * smooth.spread
          const half = narrowHalf + (plotW * 0.47 - narrowHalf) * sp
          const centre = cx + (padL + plotW / 2 - cx) * sp
          const x0 = Math.max(left, centre - half)
          const x1 = Math.min(right, centre + half)
          const thickness = Math.max(h, 5)
          const yMid = yBase - thickness / 2
          shadeTop = yBase - thickness
          clipY = yBase + (lumpy ? 0 : 2)
          lctx.save()
          lctx.beginPath()
          lctx.rect(0, 0, width, yBase + (lumpy ? 0 : 2))
          lctx.clip()
          if (lumpy || thickness < 16) {
            const count = Math.max(2, Math.ceil((x1 - x0) / (lumpy ? 17 : 13)))
            for (let i = 0; i <= count; i++) {
              const p = PUFFS[i % PUFFS.length]
              const x = x0 + ((x1 - x0) * i) / count + Math.sin(t * 0.3 + p.phase) * 2
              if (lumpy) {
                if (p.r < 0.12) continue // breaks between cloud elements
                const r = Math.max(6, thickness * (0.55 + p.r * 0.5))
                puff(x, Math.max(yBase - r * 0.35, yTop + r * 0.75), r)
              } else {
                puff(x, yMid + (p.r - 0.5) * 2, Math.max(7, thickness * 0.62))
              }
            }
          } else {
            // A smooth slab with a softly rolling top: featureless, as stable cloud is.
            const r = Math.max(7, Math.min(18, thickness * 0.34))
            const count = Math.max(2, Math.ceil((x1 - x0) / (r * 1.15)))
            for (let i = 0; i <= count; i++) {
              const p = PUFFS[i % PUFFS.length]
              const x = x0 + r + ((x1 - x0 - 2 * r) * i) / count + Math.sin(t * 0.3 + p.phase) * 2
              puff(x, yTop + r * (0.86 + p.r * 0.2), r)
            }
            // Rounded ends.
            for (let y = yTop + r * 1.6; y < yBase + r * 0.3; y += r * 0.9) {
              puff(x0 + r, y, r)
              puff(x1 - r, y, r)
            }
            slab = { x: x0 + r, y: yTop + r * 0.9, w: x1 - x0 - 2 * r, h: yBase + 2 - (yTop + r * 0.9) }
          }
          lctx.restore()
          if (thin) baseDarkness = 0.05
        }

        if (pending.length > 0) {
          const billow = (x: number, y: number): number => (calm ? 1 : 1 + 0.06 * Math.sin(t * 1.5 + x * 0.07 + y * 0.05))
          lctx.save()
          if (clipY !== null) {
            lctx.beginPath()
            lctx.rect(0, 0, width, clipY)
            lctx.clip()
          }
          if (cartoon) {
            // Back layer: the far side of the cloud, peeking out with the parallax.
            const bx = 6 + par * 6
            lctx.fillStyle = '#93a9c9'
            for (const [x, y, r] of lowDetail ? [] : pending) {
              lctx.beginPath()
              lctx.arc(x + bx, y - 5, r * billow(x, y) * 1.05, 0, Math.PI * 2)
              lctx.fill()
            }
            // Soft rim so the near face separates from the back layer.
            lctx.fillStyle = 'rgba(39,69,111,0.85)'
            for (const [x, y, r] of pending) {
              lctx.beginPath()
              lctx.arc(x, y, r * billow(x, y) + 1.5, 0, Math.PI * 2)
              lctx.fill()
            }
            // Near face: every puff is a small lit sphere, light from the upper left.
            for (const [x, y, r] of pending) {
              const rr = r * billow(x, y)
              lctx.drawImage(sprite, x - rr, y - rr, rr * 2, rr * 2)
            }
          } else {
            for (const [x, y, r] of pending) {
              const g = lctx.createRadialGradient(x, y, r * 0.5, x, y, r)
              g.addColorStop(0, 'rgba(255,255,255,1)')
              g.addColorStop(1, 'rgba(255,255,255,0)')
              lctx.fillStyle = g
              lctx.beginPath()
              lctx.arc(x, y, r, 0, Math.PI * 2)
              lctx.fill()
            }
          }
          if (slab) {
            const g = lctx.createLinearGradient(0, slab.y, 0, slab.y + slab.h)
            g.addColorStop(0, '#fbfdff')
            g.addColorStop(1, '#e3eaf4')
            lctx.fillStyle = g
            lctx.fillRect(slab.x, slab.y, slab.w, slab.h)
          }
          lctx.restore()
        }

        // Shade the underside: clouds are darker where less light gets through.
        lctx.globalCompositeOperation = 'source-atop'
        if (cartoon) shadeTop = Math.max(shadeTop, shadeBottom - 230)
        const shade = lctx.createLinearGradient(0, shadeTop, 0, shadeBottom + 1)
        shade.addColorStop(0, 'rgba(70,92,134,0)')
        shade.addColorStop(0.5, 'rgba(70,92,134,0)')
        shade.addColorStop(1, `rgba(62,82,122,${Math.min(0.62, baseDarkness)})`)
        lctx.fillStyle = shade
        lctx.fillRect(0, 0, width, height)
        lctx.globalCompositeOperation = 'source-over'

        ctx.save()
        ctx.beginPath()
        ctx.rect(padL + stripW, padT, plotW - stripW, height - padT)
        ctx.clip()
        if (cartoon && pending.length > 0) {
          // Shadow the cloud casts on the surface, down-sun of it.
          let lo = Infinity
          let hi = -Infinity
          for (const [x, , r] of pending) {
            lo = Math.min(lo, x - r)
            hi = Math.max(hi, x + r)
          }
          ctx.globalAlpha = smooth.alpha
          ctx.fillStyle = `rgba(6,22,48,${Math.min(0.34, 0.14 + depthM / 30000)})`
          ctx.beginPath()
          ctx.ellipse((lo + hi) / 2 + 16, groundY + groundH * 0.42, Math.max(8, ((hi - lo) / 2) * 0.92), Math.max(3, groundH * 0.13), 0, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.globalAlpha = smooth.alpha * (smooth.type === 'cirrostratus' ? 0.6 : 0.97)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        if (cartoon && !lowDetail) {
          // Lift the cloud off the sky like a layer of a stage set: a dark copy, offset down-sun.
          sctx.setTransform(1, 0, 0, 1, 0, 0)
          sctx.globalCompositeOperation = 'copy'
          sctx.drawImage(layer, 0, 0)
          sctx.globalCompositeOperation = 'source-in'
          sctx.fillStyle = 'rgb(8,22,56)'
          sctx.fillRect(0, 0, shadowLayer.width, shadowLayer.height)
          sctx.globalCompositeOperation = 'source-over'
          const full = ctx.globalAlpha
          ctx.globalAlpha = full * 0.26
          ctx.drawImage(shadowLayer, 9 * dpr, 12 * dpr)
          ctx.globalAlpha = full
        }
        ctx.drawImage(layer, 0, 0)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        if (cartoon && clipY !== null && pending.length > 0) {
          // Close the silhouette along the flat base.
          let minX = Infinity
          let maxX = -Infinity
          for (const [x, y, r] of pending) {
            if (y + r >= clipY - 1) {
              const half = Math.sqrt(Math.max(0, r * r - (clipY - y) * (clipY - y)))
              minX = Math.min(minX, x - half)
              maxX = Math.max(maxX, x + half)
            }
          }
          if (maxX > minX) {
            ctx.strokeStyle = OUTLINE
            ctx.lineWidth = 2.4
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.moveTo(minX, clipY)
            ctx.lineTo(maxX, clipY)
            ctx.stroke()
            ctx.lineCap = 'butt'
          }
        }
        ctx.restore()
      }

      // Say why the cloud has the shape it has (once cloud forms have been introduced).
      if (hud.has('cloudForm') && smooth.alpha > 0.6 && cloud.type !== 'none' && cloud.type !== 'fog' && cloud.depthM > 150) {
        // Worded from the average through the whole cloud, the same number that sets its width.
        const m = cloud.meanExcessC
        const note = m > 0.8 ? L('Buoyant: heaps upward', 'Flota: se amontona hacia arriba') : m > -0.3 ? L('Barely buoyant: a low, broad heap', 'Apenas flota: un montón bajo y ancho') : L('Not buoyant: spreads into a flat layer', 'No flota: se extiende en una capa plana')
        text(note, cx, Math.max(padT + 34, yOf(smooth.topM) - 46), { align: 'center', size: narrow ? 10 : 11.5, weight: 600, color: m > -0.3 ? '#fed7aa' : '#bfdbfe' })
      }

      // ---------- Reference levels ----------
      interface LevelLine { zM: number; label: string; color: string; dash: number[] }
      const lines: LevelLine[] = []
      if (hud.has('lcl') && model.lclM !== null && model.lclM > 30 && model.lclM < zMax) {
        lines.push({ zM: model.lclM, label: L(`Cloud base ${fmtAlt(model.lclM, units)}`, `Base de la nube ${fmtAlt(model.lclM, units)}`), color: '#ffffff', dash: [6, 4] })
      }
      if (hud.has('freezing') && model.freezingLevelM !== null && model.freezingLevelM < zMax) {
        lines.push({ zM: model.freezingLevelM, label: L(`Freezing level ${fmtAlt(model.freezingLevelM, units)}`, `Nivel de congelación ${fmtAlt(model.freezingLevelM, units)}`), color: '#a5f3fc', dash: [2, 4] })
      }
      if (hud.has('tropopause') && model.tropopauseM < zMax) {
        lines.push({ zM: model.tropopauseM, label: L(`Tropopause ${fmtAlt(model.tropopauseM, units)}`, `Tropopausa ${fmtAlt(model.tropopauseM, units)}`), color: '#ddd6fe', dash: [10, 4, 2, 4] })
      }
      if (inv && inv.baseM < zMax) {
        lines.push({ zM: inv.baseM + inv.thicknessM, label: L(`Inversion: ${fmtTempDelta(inv.strengthC, units)} warmer above ${fmtAlt(inv.baseM, units)}`, `Inversión: ${fmtTempDelta(inv.strengthC, units)} más cálido sobre ${fmtAlt(inv.baseM, units)}`), color: '#fed7aa', dash: [] })
      }
      lines.sort((a, b) => a.zM - b.zM)
      let lastLabelY = Infinity
      const labelX = padL + stripW + (narrow ? 44 : 58)
      for (const line of lines) {
        const y = yOf(line.zM)
        if (line.dash.length > 0) {
          ctx.strokeStyle = line.color
          ctx.globalAlpha = 0.85
          ctx.lineWidth = 1.25
          ctx.setLineDash(line.dash)
          ctx.beginPath()
          ctx.moveTo(padL + stripW, y)
          ctx.lineTo(padL + plotW, y)
          ctx.stroke()
          ctx.setLineDash([])
          ctx.globalAlpha = 1
        }
        let ly = y - 8
        if (ly > lastLabelY - 13) ly = lastLabelY - 13
        if (ly < padT + 7) ly = padT + 7
        lastLabelY = ly
        text(line.label, labelX, ly, { color: line.color, size: narrow ? 10 : 11, weight: 600 })
      }
      if (hud.has('tropopause') && zMax > model.tropopauseM + 2500) {
        text(L('STRATOSPHERE', 'ESTRATOSFERA'), padL + plotW * 0.5, yOf(model.tropopauseM) - 30, { color: 'rgba(221,214,254,0.75)', size: 10, weight: 600, align: 'center' })
      }

      // ---------- Wind arrows (user-set) ----------
      const windX = padL + plotW - (narrow ? 22 : 30)
      const showWind = hud.has('wind')
      const windLevels = !showWind ? [] : zMax > 20000 ? [200, 5000, 10000, 15000, 20000, 25000] : [200, 2000, 4000, 6000, 8000, 10000, 12000, 14000]
      for (const z of windLevels) {
        const y = yOf(z) - (z === 200 ? 24 : 0)
        if (y < padT + 24) continue
        const w = windAt(s, z)
        if (w.speedKt < 0.5) {
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(windX, y, 3.5, 0, Math.PI * 2)
          ctx.stroke()
        } else {
          // Plan view, north up: the arrow points the way the air is moving.
          const bearing = ((w.dirDeg + 180) * Math.PI) / 180
          const len = 9 + Math.min(1, w.speedKt / 120) * 15
          const dx = Math.sin(bearing)
          const dy = -Math.cos(bearing)
          const x0 = windX - (dx * len) / 2
          const y0 = y - (dy * len) / 2
          const x1 = windX + (dx * len) / 2
          const y1 = y + (dy * len) / 2
          ctx.strokeStyle = 'rgba(6,12,30,0.7)'
          ctx.lineWidth = 4
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
          ctx.stroke()
          ctx.strokeStyle = '#ffffff'
          ctx.fillStyle = '#ffffff'
          ctx.lineWidth = 1.75
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
          ctx.stroke()
          const head = 5
          ctx.beginPath()
          ctx.moveTo(x1 + dx * 2, y1 + dy * 2)
          ctx.lineTo(x1 - dx * head - dy * head * 0.6, y1 - dy * head + dx * head * 0.6)
          ctx.lineTo(x1 - dx * head + dy * head * 0.6, y1 - dy * head - dx * head * 0.6)
          ctx.closePath()
          ctx.fill()
          ctx.lineCap = 'butt'
        }
        text(fmtWind(w.speedKt, w.dirDeg, windUnit), windX, y + 17, { align: 'center', size: 9.5, color: 'rgba(255,255,255,0.95)' })
      }
      // Drifting streaks: the east–west part of the wind you set (view looks north, east is right).
      if (!calm) {
        ctx.lineCap = 'round'
        for (const z of windLevels) {
          const w = windAt(s, z)
          const u = -w.speedKt * Math.sin((w.dirDeg * Math.PI) / 180)
          if (Math.abs(u) < 1) continue
          const y = yOf(z) - (z === 200 ? 24 : 0) - 26
          if (y < padT + 30) continue
          const span = plotW - stripW - 80
          for (let k = 0; k < 3; k++) {
            const pos = (((t * u * 2.2 + k * (span / 3) + z * 0.05) % span) + span) % span
            const x = padL + stripW + 10 + pos
            const fade = Math.sin((pos / span) * Math.PI)
            const len = 10 + Math.min(26, Math.abs(u) * 0.5)
            ctx.strokeStyle = `rgba(255,255,255,${0.4 * fade})`
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(x - Math.sign(u) * len, y)
            ctx.stroke()
          }
        }
        ctx.lineCap = 'butt'
      }
      if (showWind) text(L('WIND', 'VIENTO'), windX, padT + 9, { align: 'center', size: 9.5, weight: 700, color: 'rgba(255,255,255,0.9)' })
      if (showWind) text(L('set by you', 'lo eliges tú'), windX, padT + 20, { align: 'center', size: 8.5, color: 'rgba(255,255,255,0.8)' })

      // ---------- Parcel ----------
      const lv = parcelAt(model, parcelZM)
      const surface = model.levels[0]
      const py = yOf(parcelZM)
      // Radius follows the calculated volume change: V ∝ T / p.
      const expansion = Math.cbrt(((lv.tempC + KELVIN) / lv.pressureHpa) / ((surface.tempC + KELVIN) / surface.pressureHpa))
      const r = Math.min(34, (narrow ? 9 : 11) * expansion)
      const buoyant = lv.virtualExcessC > NEUTRAL_BAND_C
      const heavy = lv.virtualExcessC < -NEUTRAL_BAND_C
      const core: Rgb = buoyant ? [249, 115, 22] : heavy ? [59, 130, 246] : [226, 232, 240]

      if (parcelZM > 20) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'
        ctx.lineWidth = 1
        ctx.setLineDash([2, 5])
        ctx.beginPath()
        ctx.moveTo(cx, groundY - 4)
        ctx.lineTo(cx, py + r)
        ctx.stroke()
        ctx.setLineDash([])
      }
      // The parcel's shadow on the surface: smaller and fainter the higher it is.
      {
        const lift = Math.min(1, parcelZM / zMax)
        ctx.fillStyle = `rgba(6,22,48,${0.34 * (1 - lift * 0.75)})`
        ctx.beginPath()
        ctx.ellipse(cx + 5 + lift * 14, groundY + groundH * 0.3, r * (1.05 - lift * 0.45), Math.max(2, r * 0.3 * (1 - lift * 0.4)), 0, 0, Math.PI * 2)
        ctx.fill()
      }
      // Squash and stretch with vertical motion (decoration; the centre stays at the calculated height).
      const vz = dt > 0 ? (parcelZM - lastZ) / dt : 0
      const targetStretch = calm ? 0 : Math.max(-0.14, Math.min(0.16, vz / 9000))
      stretch += (targetStretch - stretch) * Math.min(1, dt * 10)
      const breathe = calm ? 0 : Math.sin(t * 2.4) * 0.025
      const sxp = 1 - stretch * 0.7 + breathe
      const syp = 1 + stretch - breathe
      // A burst of droplets the moment the parcel crosses its condensation level.
      if (!calm && model.lclM !== null && model.lclM > 0 && lastZ < model.lclM && parcelZM >= model.lclM && parcelZM - lastZ < 2000) {
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2
          const sp = 30 + (i % 5) * 14
          sparks.push({ x: cx, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 12, life: 0, max: 0.7 + (i % 4) * 0.12, size: 1.6 + (i % 3) })
        }
      }
      lastZ = parcelZM

      ctx.save()
      ctx.translate(cx, py)
      ctx.scale(sxp, syp)
      const glow = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r)
      glow.addColorStop(0, css([Math.min(255, core[0] + 50), Math.min(255, core[1] + 50), Math.min(255, core[2] + 40)], 0.95))
      glow.addColorStop(1, css(core, lv.saturated ? 0.7 : 0.82))
      ctx.shadowColor = 'rgba(8,22,56,0.45)'
      ctx.shadowBlur = 12 * dpr
      ctx.shadowOffsetX = 4 * dpr
      ctx.shadowOffsetY = 7 * dpr
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = 0
      // Shaded underside so it reads as a ball.
      const under = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.5, 0, 0, r)
      under.addColorStop(0, 'rgba(10,25,60,0)')
      under.addColorStop(1, 'rgba(10,25,60,0.32)')
      ctx.fillStyle = under
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = OUTLINE
      ctx.lineWidth = 2
      ctx.stroke()
      // Glossy highlight.
      ctx.fillStyle = 'rgba(255,255,255,0.55)'
      ctx.beginPath()
      ctx.ellipse(-r * 0.38, -r * 0.45, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2)
      ctx.fill()
      // Face: looks the way it is going; cheerful when buoyant, glum when it is being dragged.
      {
        const look = Math.max(-1, Math.min(1, stretch * 9))
        const blink = !calm && (t % 4.2) < 0.13
        const ex = r * 0.34
        const ey = -r * 0.1
        const er = Math.max(2, r * 0.2)
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#ffffff'
          ctx.strokeStyle = OUTLINE
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.ellipse(side * ex, ey, er, blink ? er * 0.15 : er * 1.15, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          if (!blink) {
            ctx.fillStyle = '#10203a'
            ctx.beginPath()
            ctx.arc(side * ex, ey - look * er * 0.45, er * 0.5, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        ctx.strokeStyle = '#10203a'
        ctx.lineWidth = 1.6
        ctx.lineCap = 'round'
        ctx.beginPath()
        const my = r * 0.42
        const mw = r * 0.3
        if (buoyant) {
          ctx.moveTo(-mw, my - 1)
          ctx.quadraticCurveTo(0, my + r * 0.3, mw, my - 1)
        } else if (heavy) {
          ctx.moveTo(-mw, my + 2)
          ctx.quadraticCurveTo(0, my - r * 0.22, mw, my + 2)
        } else {
          ctx.moveTo(-mw * 0.8, my)
          ctx.lineTo(mw * 0.8, my)
        }
        ctx.stroke()
        ctx.lineCap = 'butt'
        if (buoyant) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)'
          for (const side of [-1, 1]) {
            ctx.beginPath()
            ctx.ellipse(side * r * 0.62, r * 0.22, r * 0.14, r * 0.09, 0, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
      ctx.restore()

      if (lv.saturated) {
        // Droplets circling the parcel: more of them as more water has condensed.
        const n = Math.min(DROPS.length, 5 + Math.round(lv.liquidGKg * 3))
        for (let i = 0; i < n; i++) {
          const d = DROPS[i]
          const a = d.a + (calm ? 0 : t * d.s * 1.1)
          const rr = r + 5 + d.d * 7
          const dx = cx + Math.cos(a) * rr
          const dy = py + Math.sin(a) * rr * 0.85
          ctx.fillStyle = '#e8f6ff'
          ctx.strokeStyle = OUTLINE
          ctx.lineWidth = 0.8
          ctx.beginPath()
          ctx.arc(dx, dy, 1.9, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        }
      }
      // Condensation sparkles.
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]
        sp.life += dt
        if (sp.life >= sp.max) {
          sparks.splice(i, 1)
          continue
        }
        sp.x += sp.vx * dt
        sp.y += sp.vy * dt
        sp.vx *= 1 - dt * 2
        sp.vy = sp.vy * (1 - dt * 2) + 20 * dt
        const k = 1 - sp.life / sp.max
        ctx.fillStyle = `rgba(255,255,255,${k})`
        ctx.beginPath()
        ctx.moveTo(sp.x, sp.y - sp.size * 1.8 * k)
        ctx.lineTo(sp.x + sp.size * 0.7 * k, sp.y)
        ctx.lineTo(sp.x, sp.y + sp.size * 1.8 * k)
        ctx.lineTo(sp.x - sp.size * 0.7 * k, sp.y)
        ctx.closePath()
        ctx.fill()
      }

      // Buoyancy arrow: up (lighter than surroundings) or down (denser).
      if (buoyant || heavy) {
        const dir = buoyant ? -1 : 1
        const len = 7 + Math.min(14, Math.abs(lv.virtualExcessC) * 2.5)
        const ax = cx
        const ay0 = py + dir * (r + 4)
        const ay1 = ay0 + dir * len
        for (const [color, lw] of [['rgba(6,12,30,0.85)', 5], [css(core), 2.5]] as const) {
          ctx.strokeStyle = color
          ctx.fillStyle = color
          ctx.lineWidth = lw
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(ax, ay0)
          ctx.lineTo(ax, ay1)
          ctx.stroke()
          ctx.beginPath()
          ctx.moveTo(ax, ay1 + dir * 5)
          ctx.lineTo(ax - 4.5, ay1 - dir * 1)
          ctx.lineTo(ax + 4.5, ay1 - dir * 1)
          ctx.closePath()
          ctx.fill()
          if (lw === 5) ctx.stroke()
        }
        ctx.lineCap = 'butt'
      }

      // Parcel read-out box.
      const l1 = hud.has('humidity') ? `${L('Parcel', 'Parcela')} ${fmtTemp(lv.tempC, units)}  ·  ${L('RH', 'HR')} ${fmtPercent(lv.rh)}` : `${L('Parcel', 'Parcela')} ${fmtTemp(lv.tempC, units)}`
      const l2 = `${L('Air here', 'Aire aquí')} ${fmtTemp(lv.envTempC, units)}  ·  ${buoyant ? L('buoyant ↑', 'flota ↑') : heavy ? L('denser ↓', 'más densa ↓') : L('neutral', 'neutra')}`
      ctx.font = font(11, 600)
      const boxW = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 14
      const boxH = 34
      let bx = cx - r - 12 - boxW
      if (bx < padL + stripW + 4) bx = cx + r + 12
      let by = py - boxH / 2
      if (bx + boxW > padL + plotW - 2) {
        // No room on either side (narrow screens): put the box above or below the parcel.
        bx = Math.max(padL + stripW + 2, Math.min(padL + plotW - boxW - 2, cx - boxW / 2))
        by = py - r - boxH - 26
        if (by < padT + 2) by = py + r + 26
      }
      by = Math.max(padT + 2, Math.min(groundY - boxH - 2, by))
      ctx.fillStyle = 'rgba(7,13,28,0.86)'
      ctx.strokeStyle = css(core, 0.9)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(bx, by, boxW, boxH, 5)
      ctx.fill()
      ctx.stroke()
      text(l1, bx + 7, by + 11, { size: 11, weight: 600, halo: false })
      text(l2, bx + 7, by + 24, { size: 10.5, color: '#cbd5e1', halo: false })
      if (s.liftMode === 'forced' && parcelZM > 20 && lv.buoyancy <= 0) {
        text(L('lifted by force', 'elevada a la fuerza'), cx, py + r + 30, { align: 'center', size: 9.5, color: 'rgba(255,255,255,0.95)' })
      }

      // Vignette: darker corners pull the eye into the scene.
      {
        const vg = ctx.createRadialGradient(padL + plotW / 2, (padT + height) / 2, Math.min(plotW, height) * 0.45, padL + plotW / 2, (padT + height) / 2, Math.max(plotW, height) * 0.75)
        vg.addColorStop(0, 'rgba(4,10,30,0)')
        vg.addColorStop(1, 'rgba(4,10,30,0.3)')
        ctx.fillStyle = vg
        ctx.fillRect(padL, padT, plotW, height - padT)
      }

      // Frame
      ctx.strokeStyle = 'rgba(148,163,184,0.35)'
      ctx.lineWidth = 1
      ctx.strokeRect(padL + 0.5, padT + 0.5, plotW - 1, height - padT - 1)

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      wrap.removeEventListener('pointermove', onPointer)
      wrap.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden rounded-lg">
      <canvas ref={canvasRef} role="img" aria-label={props.ariaLabel} className="block" />
    </div>
  )
}
