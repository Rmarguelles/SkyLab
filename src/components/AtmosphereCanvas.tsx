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
import type { CloudDiagnosis, CloudType } from '../physics/clouds'
import { KELVIN } from '../physics/constants'
import type { ModelResult } from '../physics/model'
import { parcelAt } from '../physics/model'
import { mToFt } from '../physics/units'
import { fmtAlt, fmtPercent, fmtTemp, fmtTempDelta, fmtWind, type UnitSystem, type WindUnit } from '../ui/format'
import { windAt } from '../ui/wind'

interface Props {
  model: ModelResult
  cloud: CloudDiagnosis
  parcelZM: number
  units: UnitSystem
  windUnit: WindUnit
  /** Show up to 30 km instead of 16 km. */
  expanded: boolean
  ariaLabel: string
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

const TOWER_TYPES: CloudType[] = ['cumulus', 'towering-cumulus', 'cumulonimbus']

interface Smooth {
  baseM: number
  topM: number
  alpha: number
  type: CloudType
  anvil: number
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

    let width = 0
    let height = 0
    let dpr = 1
    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = Math.max(260, rect.width)
      height = Math.max(260, rect.height)
      for (const c of [canvas, layer]) {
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
    }
    let zMaxSmooth = latest.current.expanded ? 30000 : 16000
    let raf = 0
    let last = performance.now()

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const t = now / 1000
      const { model, cloud, parcelZM, units, windUnit, expanded } = latest.current
      const s = model.scenario
      const env = model.env

      // Ease view height and cloud geometry so changes glide instead of jumping.
      const ease = 1 - Math.exp(-dt * 7)
      zMaxSmooth += ((expanded ? 30000 : 16000) - zMaxSmooth) * ease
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

      const narrow = width < 520
      const padL = narrow ? 40 : 52
      const padR = narrow ? 54 : 66
      const padT = 10
      const groundH = narrow ? 38 : 46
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

      // ---------- Environment temperature strip (left edge) ----------
      const stripW = 7
      const strip = ctx.createLinearGradient(0, groundY, 0, padT)
      const stripSteps = 40
      for (let i = 0; i <= stripSteps; i++) {
        const z = (zMax * i) / stripSteps
        strip.addColorStop(i / stripSteps, css(rampColor(TEMP_STOPS, env.temperatureC(z))))
      }
      ctx.fillStyle = strip
      ctx.fillRect(padL, padT, stripW, groundY - padT)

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
        if (km > 0 && y > padT + 8) {
          text(fmtTemp(env.temperatureC(km * 1000), units, 0), padL + stripW + 5, y - 8, {
            color: 'rgba(255,255,255,0.92)', size: 10.5,
          })
        }
      }

      // ---------- Inversion band ----------
      const inv = env.inversion
      if (inv) {
        const y0 = yOf(inv.baseM + inv.thicknessM)
        const y1 = yOf(inv.baseM)
        ctx.fillStyle = 'rgba(251,146,60,0.30)'
        ctx.fillRect(padL + stripW, y0, plotW - stripW, Math.max(2, y1 - y0))
      }

      // ---------- Ground: Gulf and land ----------
      const coastX = padL + plotW * 0.5
      const sea = ctx.createLinearGradient(0, groundY, 0, height)
      sea.addColorStop(0, '#1583a8')
      sea.addColorStop(1, '#0a3a5c')
      ctx.fillStyle = sea
      ctx.fillRect(padL, groundY, plotW, groundH)
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 1
      for (let row = 0; row < 3; row++) {
        ctx.beginPath()
        const yy = groundY + 6 + row * 9
        for (let x = padL; x <= coastX; x += 4) {
          const yw = yy + Math.sin(x * 0.09 + t * (1.2 + row * 0.3) + row) * 1.3
          if (x === padL) ctx.moveTo(x, yw)
          else ctx.lineTo(x, yw)
        }
        ctx.stroke()
      }
      const land = ctx.createLinearGradient(0, groundY - 5, 0, height)
      land.addColorStop(0, '#6f9a52')
      land.addColorStop(0.25, '#c9b27c')
      land.addColorStop(1, '#8a744a')
      ctx.fillStyle = land
      ctx.beginPath()
      ctx.moveTo(coastX - 16, height)
      ctx.lineTo(coastX - 16, groundY + 8)
      ctx.quadraticCurveTo(coastX + 6, groundY - 5, coastX + 34, groundY - 4)
      ctx.lineTo(padL + plotW, groundY - 4)
      ctx.lineTo(padL + plotW, height)
      ctx.closePath()
      ctx.fill()
      // A small sailboat for scale-free charm.
      const boatX = padL + plotW * 0.17
      const boatY = groundY + 5 + Math.sin(t * 1.3) * 1
      ctx.fillStyle = '#f8fafc'
      ctx.beginPath()
      ctx.moveTo(boatX, boatY - 15)
      ctx.lineTo(boatX + 9, boatY - 2)
      ctx.lineTo(boatX, boatY - 2)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#1e293b'
      ctx.beginPath()
      ctx.moveTo(boatX - 8, boatY)
      ctx.lineTo(boatX + 11, boatY)
      ctx.lineTo(boatX + 7, boatY + 4)
      ctx.lineTo(boatX - 5, boatY + 4)
      ctx.closePath()
      ctx.fill()
      text('Gulf of Mexico', padL + plotW * 0.27, height - 11, { color: '#e0f2fe', size: narrow ? 10 : 11.5, align: 'center' })
      text('Galveston coast', padL + plotW * 0.76, height - 11, { color: '#fffbeb', size: narrow ? 10 : 11.5, align: 'center' })

      // ---------- Cloud ----------
      const cx = padL + plotW * 0.6
      if (smooth.alpha > 0.01) {
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        lctx.clearRect(0, 0, width, height)
        const yBase = yOf(smooth.baseM)
        const depthM = Math.max(0, smooth.topM - smooth.baseM)
        const yTop = yOf(smooth.topM)
        const h = Math.max(0, yBase - yTop)
        const puff = (x: number, y: number, r: number) => {
          const g = lctx.createRadialGradient(x, y, r * 0.62, x, y, r)
          g.addColorStop(0, 'rgba(255,255,255,1)')
          g.addColorStop(1, 'rgba(255,255,255,0)')
          lctx.fillStyle = g
          lctx.beginPath()
          lctx.arc(x, y, r, 0, Math.PI * 2)
          lctx.fill()
        }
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
          const baseHalf = Math.min(plotW * 0.2, 20 + depthKm * 16)
          const anvilHalf = Math.min(plotW * 0.4, baseHalf * 2.6)
          // The anvil occupies roughly the top 1.5 km of a deep cloud.
          const anvilStart = 1 - Math.min(0.3, 1500 / Math.max(depthM, 1))
          const halfAt = (f: number): number => {
            const tower = baseHalf * (1 - 0.4 * Math.pow(f, 1.5))
            const spread = smooth.anvil * Math.max(0, Math.min(1, (f - anvilStart) / ((1 - anvilStart) * 0.45)))
            return tower + (anvilHalf - tower) * spread * spread * (3 - 2 * spread)
          }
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
            const rowGap = 6
            const rows = Math.floor(h / rowGap) + 1
            for (let k = 0; k < rows; k++) {
              const hp = k * rowGap
              const f = Math.min(1, hp / h)
              const half = halfAt(f)
              const inAnvil = smooth.anvil > 0.3 && f > anvilStart + (1 - anvilStart) * 0.3
              const rBase = inAnvil ? 9 : Math.max(8, Math.min(half * 0.5, 22))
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
          // Layer cloud: spreads sideways across the view.
          const lumpy = smooth.type === 'stratocumulus'
          const thin = smooth.type === 'cirrostratus'
          const x0 = padL + stripW + 6
          const x1 = padL + plotW - 6
          const thickness = Math.max(h, 5)
          const yMid = yBase - thickness / 2
          shadeTop = yBase - thickness
          lctx.save()
          lctx.beginPath()
          lctx.rect(0, 0, width, yBase + (lumpy ? 0 : 2))
          lctx.clip()
          const count = Math.ceil((x1 - x0) / (lumpy ? 17 : 13))
          for (let i = 0; i <= count; i++) {
            const p = PUFFS[i % PUFFS.length]
            const x = x0 + ((x1 - x0) * i) / count + Math.sin(t * 0.3 + p.phase) * 2
            if (lumpy) {
              if (p.r < 0.12) continue // breaks between cloud elements
              const r = Math.max(6, thickness * (0.55 + p.r * 0.5))
              puff(x, Math.max(yBase - r * 0.35, yTop + r * 0.75), r)
            } else {
              const r = Math.max(7, thickness * 0.62)
              puff(x, yMid + (p.r - 0.5) * 2, r)
              if (thickness > 26) {
                puff(x + 5, yBase - thickness * 0.2, r * 0.8)
                puff(x - 4, yBase - thickness * 0.82, r * 0.7)
              }
            }
          }
          lctx.restore()
          if (thin) baseDarkness = 0.05
        }

        // Shade the cloud: bright sunlit top, darker base for deeper cloud.
        lctx.globalCompositeOperation = 'source-atop'
        const shade = lctx.createLinearGradient(0, shadeTop, 0, shadeBottom + 1)
        shade.addColorStop(0, 'rgba(70,82,104,0)')
        shade.addColorStop(0.45, 'rgba(70,82,104,0.04)')
        shade.addColorStop(0.85, `rgba(66,78,100,${baseDarkness * 0.6})`)
        shade.addColorStop(1, `rgba(60,70,92,${baseDarkness})`)
        lctx.fillStyle = shade
        lctx.fillRect(0, 0, width, height)
        lctx.globalCompositeOperation = 'source-over'

        ctx.save()
        ctx.beginPath()
        ctx.rect(padL + stripW, padT, plotW - stripW, height - padT)
        ctx.clip()
        ctx.globalAlpha = smooth.alpha * (smooth.type === 'cirrostratus' ? 0.6 : 0.96)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.drawImage(layer, 0, 0)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.restore()
      }

      // ---------- Reference levels ----------
      interface LevelLine { zM: number; label: string; color: string; dash: number[] }
      const lines: LevelLine[] = []
      if (model.lclM !== null && model.lclM > 30 && model.lclM < zMax) {
        lines.push({ zM: model.lclM, label: `Condensation level (LCL) ${fmtAlt(model.lclM, units)}`, color: '#ffffff', dash: [6, 4] })
      }
      if (model.freezingLevelM !== null && model.freezingLevelM < zMax) {
        lines.push({ zM: model.freezingLevelM, label: `Freezing level ${fmtAlt(model.freezingLevelM, units)}`, color: '#a5f3fc', dash: [2, 4] })
      }
      if (model.tropopauseM < zMax) {
        lines.push({ zM: model.tropopauseM, label: `Tropopause ${fmtAlt(model.tropopauseM, units)}`, color: '#ddd6fe', dash: [10, 4, 2, 4] })
      }
      if (inv && inv.baseM < zMax) {
        lines.push({ zM: inv.baseM + inv.thicknessM, label: `Inversion: ${fmtTempDelta(inv.strengthC, units)} warmer above ${fmtAlt(inv.baseM, units)}`, color: '#fed7aa', dash: [] })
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
      if (zMax > model.tropopauseM + 2500) {
        text('STRATOSPHERE', padL + plotW * 0.5, yOf(model.tropopauseM) - 30, { color: 'rgba(221,214,254,0.75)', size: 10, weight: 600, align: 'center' })
      }

      // ---------- Wind arrows (user-set) ----------
      const windX = padL + plotW - (narrow ? 22 : 30)
      const windLevels = zMax > 20000 ? [200, 5000, 10000, 15000, 20000, 25000] : [200, 2000, 4000, 6000, 8000, 10000, 12000, 14000]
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
      text('WIND', windX, padT + 9, { align: 'center', size: 9.5, weight: 700, color: 'rgba(255,255,255,0.9)' })
      text('set by you', windX, padT + 20, { align: 'center', size: 8.5, color: 'rgba(255,255,255,0.8)' })

      // ---------- Parcel ----------
      const lv = parcelAt(model, parcelZM)
      const surface = model.levels[0]
      const py = yOf(parcelZM)
      // Radius follows the calculated volume change: V ∝ T / p.
      const expansion = Math.cbrt(((lv.tempC + KELVIN) / lv.pressureHpa) / ((surface.tempC + KELVIN) / surface.pressureHpa))
      const r = Math.min(34, (narrow ? 9 : 11) * expansion)
      const buoyant = lv.virtualExcessC > 0.05
      const heavy = lv.virtualExcessC < -0.05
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
      const glow = ctx.createRadialGradient(cx, py, r * 0.2, cx, py, r)
      glow.addColorStop(0, css(core, lv.saturated ? 0.5 : 0.6))
      glow.addColorStop(1, css(core, 0.22))
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, py, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(6,12,30,0.85)'
      ctx.lineWidth = 3.5
      ctx.stroke()
      ctx.strokeStyle = css(core)
      ctx.lineWidth = 2
      ctx.stroke()

      if (lv.saturated) {
        // Droplets: more of them as more water has condensed.
        const n = Math.min(DROPS.length, 6 + Math.round(lv.liquidGKg * 4))
        ctx.fillStyle = 'rgba(255,255,255,0.95)'
        for (let i = 0; i < n; i++) {
          const d = DROPS[i]
          const a = d.a + t * d.s * 0.8
          const rr = d.d * (r - 3)
          ctx.beginPath()
          ctx.arc(cx + Math.cos(a) * rr, py + Math.sin(a * 1.3) * rr * 0.9, 1.3, 0, Math.PI * 2)
          ctx.fill()
        }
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
      const l1 = `Parcel ${fmtTemp(lv.tempC, units)}  ·  RH ${fmtPercent(lv.rh)}`
      const l2 = `Air here ${fmtTemp(lv.envTempC, units)}  ·  ${buoyant ? 'buoyant ↑' : heavy ? 'denser ↓' : 'neutral'}`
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
        text('lifted by force', cx, py + r + 30, { align: 'center', size: 9.5, color: 'rgba(255,255,255,0.95)' })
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
    }
  }, [])

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden rounded-lg">
      <canvas ref={canvasRef} role="img" aria-label={props.ariaLabel} className="block" />
    </div>
  )
}
