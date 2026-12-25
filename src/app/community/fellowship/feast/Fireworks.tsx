'use client'

import { useEffect, useRef } from 'react'

const LAUNCH_MS = 7000
const COLORS = ['#f2b632', '#e0605e', '#4caf50', '#4a7fd1', '#8e6cc9', '#ee8a3c']

type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string }

/** 화면 전체에 몇 초 동안 터지는 폭죽. 누르는 것을 막지 않고, 움직임 줄이기 설정이면 나오지 않는다. */
export function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    let sparks: Spark[] = []
    let elapsed = 0
    let nextBurst = 0
    let last = performance.now()
    let frame = 0

    const burst = () => {
      const x = canvas.width * (0.15 + Math.random() * 0.7)
      const y = canvas.height * (0.12 + Math.random() * 0.4)
      const color = COLORS[Math.floor(Math.random() * COLORS.length)]
      const power = 140 + Math.random() * 140
      for (let i = 0; i < 70; i++) {
        const angle = Math.random() * Math.PI * 2
        const speed = power * (0.35 + Math.random() * 0.65)
        sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color })
      }
    }

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      elapsed += dt * 1000
      if (elapsed < LAUNCH_MS && elapsed >= nextBurst) {
        burst()
        nextBurst = elapsed + 250 + Math.random() * 350
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      for (const s of sparks) {
        s.life -= dt / 1.5
        s.vx *= 1 - dt
        s.vy = s.vy * (1 - dt) + 130 * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        ctx.globalAlpha = Math.max(0, s.life)
        ctx.fillStyle = s.color
        ctx.beginPath()
        ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      sparks = sparks.filter((s) => s.life > 0)
      if (elapsed < LAUNCH_MS || sparks.length) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />
}
