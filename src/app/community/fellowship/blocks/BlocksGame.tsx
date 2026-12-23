'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  COLS,
  GARBAGE,
  HIDDEN,
  LINES_PER_LEVEL,
  MAX_LEVEL,
  PIECES,
  ROWS,
  SHAPES,
  createPlayer,
  ghost,
  hardDrop,
  incomingTotal,
  move,
  pieceCells,
  rotate,
  sendAttack,
  syncLevels,
  tick,
  type Piece,
  type Player,
} from '@/lib/blocks'

/**
 * 한 키보드로 두 사람이 겨룬다. 1P 방향키, 2P WASD.
 * 좌우는 꾹 누르면 반복해서 움직인다. 브라우저의 키 반복은 마지막에 누른 키 하나만
 * 반복하므로(상대가 키를 누르면 내 반복이 멈춘다) 반복은 여기서 직접 잰다.
 */

type Side = 0 | 1
type Phase = 'ready' | 'countdown' | 'playing' | 'paused' | 'over'

const KEYS: Record<string, { side: Side; action: 'left' | 'right' | 'rotate' | 'drop' }> = {
  ArrowLeft: { side: 0, action: 'left' },
  ArrowRight: { side: 0, action: 'right' },
  ArrowUp: { side: 0, action: 'rotate' },
  ArrowDown: { side: 0, action: 'drop' },
  KeyA: { side: 1, action: 'left' },
  KeyD: { side: 1, action: 'right' },
  KeyW: { side: 1, action: 'rotate' },
  KeyS: { side: 1, action: 'drop' },
}

/** 꾹 눌렀을 때 반복이 시작되기까지, 그리고 반복 간격(ms) */
const REPEAT_DELAY = 170
const REPEAT_EVERY = 50
const COUNTDOWN_MS = 3000

const CELL = 26
const METER = 10
const GAP = 10
const SIDE = 92
const BOARD_W = COLS * CELL
const BOARD_H = ROWS * CELL
const CANVAS_W = METER + GAP + BOARD_W + GAP + SIDE
const CANVAS_H = BOARD_H

/** 칸 값별 색: 1~7 블록, 8 공격 줄 */
const COLORS = ['', '#26a69a', '#f2b632', '#8e6cc9', '#5aae5f', '#e0605e', '#4a7fd1', '#ee8a3c', '#8a8f86']

type Held = { dir: -1 | 0 | 1; since: number; last: number; left: boolean; right: boolean }

const freshHeld = (): Held => ({ dir: 0, since: 0, last: 0, left: false, right: false })

export function BlocksGame() {
  const [phase, setPhase] = useState<Phase>('ready')
  const [winner, setWinner] = useState<Side | 'draw' | null>(null)
  const [countdown, setCountdown] = useState(3)
  const [wins, setWins] = useState<[number, number]>([0, 0])

  const players = useRef<[Player, Player] | null>(null)
  const held = useRef<[Held, Held]>([freshHeld(), freshHeld()])
  const phaseRef = useRef<Phase>('ready')
  const canvases = useRef<[HTMLCanvasElement | null, HTMLCanvasElement | null]>([null, null])

  const go = (p: Phase) => {
    phaseRef.current = p
    setPhase(p)
  }

  const draw = useCallback(() => {
    const ps = players.current
    ;([0, 1] as const).forEach((side) => {
      const canvas = canvases.current[side]
      const ctx = canvas?.getContext('2d')
      if (ctx) drawPlayer(ctx, ps?.[side] ?? null, ps?.[1 - side] ?? null, side)
    })
  }, [])

  const start = () => {
    const seed = Math.floor(Math.random() * 2 ** 32)
    players.current = [createPlayer(seed, seed ^ 0x1234567), createPlayer(seed, seed ^ 0x7654321)]
    held.current = [freshHeld(), freshHeld()]
    setWinner(null)
    setCountdown(3)
    go('countdown')
    draw()
  }

  // 시작 전 빈 판
  useEffect(() => {
    draw()
  }, [draw])

  // 카운트다운
  useEffect(() => {
    if (phase !== 'countdown') return
    const t0 = performance.now()
    const id = window.setInterval(() => {
      const left = COUNTDOWN_MS - (performance.now() - t0)
      if (left <= 0) {
        window.clearInterval(id)
        go('playing')
      } else setCountdown(Math.ceil(left / 1000))
    }, 50)
    return () => window.clearInterval(id)
  }, [phase])

  // 게임 루프
  useEffect(() => {
    if (phase !== 'playing') return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(now - last, 100)
      last = now
      const ps = players.current!
      syncLevels(ps[0], ps[1])
      ;([0, 1] as const).forEach((side) => {
        const p = ps[side]
        const h = held.current[side]
        if (h.dir !== 0 && now - h.since >= REPEAT_DELAY) {
          while (now - h.last >= REPEAT_EVERY) {
            h.last += REPEAT_EVERY
            if (!move(p, h.dir)) {
              h.last = now
              break
            }
          }
        }
        sendAttack(ps[1 - side], tick(p, dt))
      })
      draw()
      const [a, b] = ps
      if (a.over || b.over) {
        const w: Side | 'draw' = a.over && b.over ? 'draw' : a.over ? 1 : 0
        setWinner(w)
        if (w !== 'draw') setWins((s) => (w === 0 ? [s[0] + 1, s[1]] : [s[0], s[1] + 1]))
        go('over')
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, draw])

  // 키 입력
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phaseRef.current === 'playing') go('paused')
        else if (phaseRef.current === 'paused') go('playing')
        else return
        held.current = [freshHeld(), freshHeld()]
        e.preventDefault()
        return
      }
      const k = KEYS[e.code]
      if (!k) return
      const active = phaseRef.current === 'playing' || phaseRef.current === 'countdown'
      if (!active) return
      e.preventDefault()
      if (e.repeat) return
      const h = held.current[k.side]
      const now = performance.now()
      if (k.action === 'left' || k.action === 'right') {
        const dir = k.action === 'left' ? -1 : 1
        if (dir < 0) h.left = true
        else h.right = true
        h.dir = dir
        h.since = now
        h.last = now + REPEAT_DELAY - REPEAT_EVERY
      }
      if (phaseRef.current !== 'playing') return
      const ps = players.current!
      const p = ps[k.side]
      if (k.action === 'left') move(p, -1)
      else if (k.action === 'right') move(p, 1)
      else if (k.action === 'rotate') rotate(p)
      else sendAttack(ps[1 - k.side], hardDrop(p))
      syncLevels(ps[0], ps[1])
      draw()
    }
    const onUp = (e: KeyboardEvent) => {
      const k = KEYS[e.code]
      if (!k || (k.action !== 'left' && k.action !== 'right')) return
      const h = held.current[k.side]
      if (k.action === 'left') h.left = false
      else h.right = false
      const still: -1 | 0 | 1 = h.left ? -1 : h.right ? 1 : 0
      if (still !== h.dir) {
        h.dir = still
        const now = performance.now()
        h.since = now
        h.last = now + REPEAT_DELAY - REPEAT_EVERY
      }
    }
    const onBlur = () => {
      held.current = [freshHeld(), freshHeld()]
      if (phaseRef.current === 'playing') go('paused')
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [draw])

  const overlay =
    phase === 'ready' ? (
      <div className="text-center">
        <p className="display text-2xl text-white">두 사람이 한 키보드로</p>
        <p className="mt-3 text-sm text-white/80">1P 방향키 · 2P WASD</p>
        <button className="btn btn-primary mt-6" onClick={start}>
          시작
        </button>
      </div>
    ) : phase === 'countdown' ? (
      <p className="display text-7xl text-white">{countdown}</p>
    ) : phase === 'paused' ? (
      <div className="text-center">
        <p className="display text-3xl text-white">잠시 멈춤</p>
        <button className="btn btn-primary mt-6" onClick={() => go('playing')}>
          계속하기
        </button>
        <p className="mt-3 text-xs text-white/70">Esc 또는 P 로도 계속할 수 있어요</p>
      </div>
    ) : phase === 'over' ? (
      <div className="text-center">
        <p className="display text-3xl text-white">{winner === 'draw' ? '무승부' : `${winner === 0 ? '1P' : '2P'} 승리!`}</p>
        <button className="btn btn-primary mt-6" onClick={start}>
          다시 하기
        </button>
      </div>
    ) : null

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-center gap-6 text-sm text-ink-muted">
        <span>
          1P <strong className="text-lg text-ink">{wins[0]}</strong>
        </span>
        <span aria-hidden>:</span>
        <span>
          <strong className="text-lg text-ink">{wins[1]}</strong> 2P
        </span>
      </div>

      <div className="relative overflow-x-auto rounded-[var(--radius-card)] bg-[#1d2a1f] p-4 md:p-6">
        <div className="flex min-w-max justify-center gap-6 md:gap-10">
          {/* 2P(WASD)는 키보드 왼쪽에 앉으니 화면도 왼쪽 */}
          {([1, 0] as const).map((side) => (
            <div key={side}>
              <div className="mb-2 flex items-baseline justify-between px-1 text-white">
                <span className="display text-lg">{side === 0 ? '1P' : '2P'}</span>
                <span className="text-xs text-white/60">
                  {side === 0 ? '← → 이동 · ↑ 회전 · ↓ 내리기' : 'A D 이동 · W 회전 · S 내리기'}
                </span>
              </div>
              <canvas
                ref={(el) => {
                  canvases.current[side] = el
                }}
                width={CANVAS_W}
                height={CANVAS_H}
                className="block"
                style={{ width: CANVAS_W, height: CANVAS_H }}
              />
            </div>
          ))}
        </div>
        {overlay && (
          <div className="absolute inset-0 flex items-center justify-center rounded-[var(--radius-card)] bg-black/55">
            {overlay}
          </div>
        )}
      </div>

      <p className="mt-3 text-center text-xs text-ink-muted">
        키보드가 있는 컴퓨터에서 즐길 수 있어요. Esc 또는 P 로 잠시 멈춥니다.
      </p>
    </div>
  )
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: Player | null, rival: Player | null, side: Side) {
  const bx = METER + GAP
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)

  // 판 바탕과 격자
  ctx.fillStyle = '#0f1711'
  ctx.fillRect(bx, 0, BOARD_W, BOARD_H)
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 1
  for (let x = 1; x < COLS; x++) {
    ctx.beginPath()
    ctx.moveTo(bx + x * CELL + 0.5, 0)
    ctx.lineTo(bx + x * CELL + 0.5, BOARD_H)
    ctx.stroke()
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.beginPath()
    ctx.moveTo(bx, y * CELL + 0.5)
    ctx.lineTo(bx + BOARD_W, y * CELL + 0.5)
    ctx.stroke()
  }

  // 받을 공격 막대
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(0, 0, METER, BOARD_H)
  if (p) {
    const n = Math.min(incomingTotal(p), ROWS)
    ctx.fillStyle = '#e0605e'
    ctx.fillRect(0, BOARD_H - n * CELL, METER, n * CELL)
  }

  if (!p) return

  // 쌓인 칸
  for (let y = HIDDEN; y < HIDDEN + ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const v = p.board[y][x]
      if (v) drawCell(ctx, bx + x * CELL, (y - HIDDEN) * CELL, COLORS[v], v === GARBAGE)
    }
  }

  // 그림자와 지금 블록
  const g = ghost(p)
  if (g && p.piece) {
    const color = COLORS[PIECES.indexOf(p.piece.type) + 1]
    for (const [x, y] of pieceCells(g)) {
      if (y < HIDDEN) continue
      ctx.strokeStyle = color
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 2
      ctx.strokeRect(bx + x * CELL + 2, (y - HIDDEN) * CELL + 2, CELL - 4, CELL - 4)
      ctx.globalAlpha = 1
    }
    for (const [x, y] of pieceCells(p.piece)) {
      if (y < HIDDEN) continue
      drawCell(ctx, bx + x * CELL, (y - HIDDEN) * CELL, color, false)
    }
  }

  if (p.over) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(bx, 0, BOARD_W, BOARD_H)
  }

  // 옆 칸: 다음 블록과 기록
  const sx = bx + BOARD_W + GAP
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.font = '600 11px system-ui, sans-serif'
  ctx.textBaseline = 'top'
  ctx.fillText('다음', sx, 0)
  p.queue.slice(0, 3).forEach((t, i) => drawMini(ctx, t, sx, 18 + i * 62, i === 0 ? 1 : 0.75))

  const stats: [string, string][] = [
    ['단계', `${p.level}`],
    ['지운 줄', `${p.lines}`],
    ['빨라지기까지 (상대)', p.level >= MAX_LEVEL ? '최고' : `${p.level * LINES_PER_LEVEL - (rival?.lines ?? 0)}줄`],
    ['보낸 공격', `${p.sent}`],
  ]
  let y = 230
  for (const [label, value] of stats) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.font = '500 11px system-ui, sans-serif'
    ctx.fillText(label, sx, y)
    ctx.fillStyle = '#fff'
    ctx.font = '700 22px system-ui, sans-serif'
    ctx.fillText(value, sx, y + 15)
    y += 54
  }

  // 단계 막대
  ctx.fillStyle = 'rgba(255,255,255,0.1)'
  ctx.fillRect(sx, BOARD_H - 8, SIDE, 8)
  ctx.fillStyle = side === 0 ? '#5aae5f' : '#4a7fd1'
  ctx.fillRect(sx, BOARD_H - 8, (SIDE * p.level) / MAX_LEVEL, 8)
}

function drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, garbage: boolean) {
  ctx.fillStyle = color
  ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
  if (garbage) return
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.fillRect(x + 1, y + 1, CELL - 2, 4)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(x + 1, y + CELL - 5, CELL - 2, 4)
}

function drawMini(ctx: CanvasRenderingContext2D, type: Piece['type'], x: number, y: number, alpha: number) {
  const s = 16
  const cells = SHAPES[type][0]
  const xs = cells.map(([cx]) => cx)
  const ys = cells.map(([, cy]) => cy)
  const w = (Math.max(...xs) - Math.min(...xs) + 1) * s
  const h = (Math.max(...ys) - Math.min(...ys) + 1) * s
  const ox = x + (SIDE - w) / 2 - Math.min(...xs) * s
  const oy = y + (52 - h) / 2 - Math.min(...ys) * s
  ctx.globalAlpha = alpha
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.fillRect(x, y, SIDE, 52)
  ctx.fillStyle = COLORS[PIECES.indexOf(type) + 1]
  for (const [cx, cy] of cells) ctx.fillRect(ox + cx * s + 1, oy + cy * s + 1, s - 2, s - 2)
  ctx.globalAlpha = 1
}
