import { useEffect, useRef } from 'react'

const COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#7cc0ff', '#ffffff', '#fb923c']

/** A short burst of confetti over the whole window. Purely celebratory. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const w = (canvas.width = window.innerWidth)
    const h = (canvas.height = window.innerHeight)
    const pieces = Array.from({ length: 130 }, (_, i) => {
      const fromLeft = i % 2 === 0
      const angle = (fromLeft ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9
      const speed = 520 + Math.random() * 520
      return {
        x: fromLeft ? 0 : w,
        y: h * 0.75,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * 14,
        size: 5 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
      }
    })
    let raf = 0
    let last = performance.now()
    const start = last
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const age = (now - start) / 1000
      ctx.clearRect(0, 0, w, h)
      for (const p of pieces) {
        p.vy += 900 * dt
        p.vx *= 1 - dt * 0.9
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.spin * dt
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.6) / 1.2)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        ctx.restore()
      }
      if (age < 2.8) raf = requestAnimationFrame(tick)
      else ctx.clearRect(0, 0, w, h)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-50" />
}
