'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  COL_LABELS,
  SIZE,
  applyMove,
  cellName,
  colOf,
  forbiddenPoints,
  initialState,
  longestRun,
  outcome,
  rowOf,
  type Outcome,
  type Player,
  type Rule,
  type State,
} from '@/lib/omok'
import { chooseMove } from '@/lib/omokBot'

/**
 * 세 가지 방식.
 * - 봇과 대결(보통 오목): 흑·백 무작위. 봇은 '쉬움'. 내 차례에 한 수 무르기 가능.
 * - 블라인드 오목(데블스 플랜 방송 규칙): 사람이 흑, 봇이 백. 판 위 돌은 흑백 대신 색으로만 보인다.
 *   사람은 매 수 색을 고르고, 봇은 사람이 방금 둔 돌과 같은 색으로 둔다. 자유 규칙, 무르기 없음.
 * - 둘이서 · 한 기기(보통 오목): 숨길 정보가 없어서 기기 넘기기 화면은 없다.
 */

type Mode = 'bot' | 'blind' | 'local'
type Config = { mode: 'local'; names: [string, string] } | { mode: 'bot' | 'blind'; name: string }

const BOT_NAME = '봇'
const BOT_THINK_MS = 800
const STONE = ['흑', '백'] as const

/** 블라인드 오목의 돌 색(방송: 빨강·주황·노랑·초록·파랑·보라·분홍) */
const COLORS = [
  { name: '빨강', base: '#dc2626', light: '#f87171' },
  { name: '주황', base: '#ea580c', light: '#fb923c' },
  { name: '노랑', base: '#eab308', light: '#fde047' },
  { name: '초록', base: '#16a34a', light: '#4ade80' },
  { name: '파랑', base: '#2563eb', light: '#60a5fa' },
  { name: '보라', base: '#7c3aed', light: '#a78bfa' },
  { name: '분홍', base: '#db2777', light: '#f472b6' },
] as const

const STAR_POINTS = new Set([3, 11].flatMap((r) => [3, 11].map((c) => r * SIZE + c)).concat(7 * SIZE + 7))
/** 판 확대 배율. 휴대폰(390px)에서 한 칸이 약 21 → 34 → 47px */
const ZOOMS = [1, 1.6, 2.2]
/** 판 여백(판 폭 대비). 위·왼쪽은 좌표 라벨 자리라 더 넓다 */
const PAD_START = 0.06
const PAD_END = 0.02
const ROW_LABELS = Array.from({ length: SIZE }, (_, r) => String(r + 1))

type Snapshot = { state: State; result: Outcome; colors: number[] }

type Game = {
  config: Config
  rule: Rule
  /** 봇이 쥔 돌. 둘이서 할 때는 null */
  bot: Player | null
  names: [string, string] // [흑, 백]
  state: State
  result: Outcome
  /** 블라인드: 칸마다 보이는 색(COLORS 번호), 빈칸은 -1 */
  colors: number[]
  /** 사람이 마지막으로 두기 직전 상태. 무르면 여기로 돌아간다(보통 오목 봇 대결에서만, 한 번) */
  undo: Snapshot | null
}

const blindOf = (g: Game) => g.config.mode === 'blind'

function newGame(config: Config): Game {
  let names: [string, string]
  let bot: Player | null = null
  if (config.mode === 'local') {
    names = Math.random() < 0.5 ? [config.names[1], config.names[0]] : config.names
  } else {
    // 블라인드는 방송처럼 도전자가 흑(선공)
    bot = config.mode === 'blind' ? 1 : Math.random() < 0.5 ? 0 : 1
    names = bot === 0 ? [BOT_NAME, config.name] : [config.name, BOT_NAME]
  }
  const rule: Rule = config.mode === 'blind' ? 'free' : 'standard'
  const state = initialState()
  return {
    config,
    rule,
    bot,
    names,
    state,
    result: outcome(state, rule),
    colors: Array(SIZE * SIZE).fill(-1),
    undo: null,
  }
}

/** i 에 둔 뒤의 게임. color 는 블라인드에서 사람이 고른 색. */
function play(game: Game, i: number, color: number): Game {
  const player = game.state.turn
  const byHuman = game.bot !== null && player !== game.bot
  const state = applyMove(game.state, i)
  const colors = [...game.colors]
  if (blindOf(game)) {
    // 봇은 사람이 직전에 둔 돌과 같은 색으로 둔다
    const prev = game.state.moves[game.state.moves.length - 1]
    colors[i] = byHuman || prev === undefined ? Math.max(color, 0) : game.colors[prev]
  }
  return {
    ...game,
    state,
    colors,
    result: outcome(state, game.rule),
    undo:
      byHuman && !blindOf(game) ? { state: game.state, result: game.result, colors: game.colors } : game.undo,
  }
}

export function OmokGame() {
  const [game, setGame] = useState<Game | null>(null)
  if (!game) return <Setup onStart={setGame} />
  return <GameView game={game} setGame={setGame} />
}

function GameView({ game, setGame }: { game: Game; setGame: (g: Game | null) => void }) {
  const s = game.state
  const blind = blindOf(game)
  const over = game.result.kind !== 'playing'
  const botTurn = !over && s.turn === game.bot
  const humanTurn = !over && !botTurn

  const [color, setColor] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  // 블라인드가 끝난 뒤 '흑백으로 보기' / '색으로 보기'
  const [showColors, setShowColors] = useState(false)

  // 수를 두거나 무르면 안내를 지운다
  const [seenState, setSeenState] = useState(s)
  if (seenState !== s) {
    setSeenState(s)
    setMessage(null)
    setShowColors(false)
  }

  // 봇 차례면 잠깐 생각하는 척하고 둔다
  useEffect(() => {
    if (!botTurn) return
    // 봇의 색은 play() 가 사람이 직전에 둔 돌에서 가져온다
    const t = setTimeout(() => setGame(play(game, chooseMove(game.state, game.rule), -1)), BOT_THINK_MS)
    return () => clearTimeout(t)
  }, [botTurn, game, setGame])

  // 사람이 흑일 때만 3·3 금지 자리를 표시한다
  const forbidden = useMemo(
    () => (humanTurn && s.turn === 0 ? new Set(forbiddenPoints(s.board, game.rule)) : new Set<number>()),
    [humanTurn, s, game.rule],
  )

  const onCell = (i: number) => {
    if (s.board[i] !== 0) return
    if (forbidden.has(i)) {
      setMessage(`${cellName(i)}: 흑은 3·3(열린 3이 두 개 생기는 자리)에 둘 수 없어요.`)
      return
    }
    setGame(play(game, i, color))
  }

  const last = s.moves[s.moves.length - 1] ?? null
  const overline = game.rule === 'standard' && !over && last !== null && longestRun(s.board, last) >= 6
  const winLine = game.result.kind === 'win' ? game.result.line : []
  const hideOwners = blind && (!over || showColors)

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div>
        <StatusBar game={game} />
        <Board
          board={s.board}
          colors={hideOwners ? game.colors : null}
          last={last}
          winLine={winLine}
          forbidden={forbidden}
          onCell={humanTurn ? onCell : undefined}
        />
        <Hint
          text={
            over
              ? null
              : botTurn
                ? '봇이 생각하고 있어요…'
                : (message ??
                  (overline
                    ? '6목 이상은 승리가 아니에요. 계속 두세요.'
                    : blind
                      ? '색을 고르고 빈 곳을 누르세요. 어느 돌이 내 돌인지는 기억해야 해요.'
                      : forbidden.size > 0
                        ? '빈 곳을 눌러 두세요. × 는 흑이 둘 수 없는 3·3 자리예요.'
                        : '빈 곳을 눌러 두세요.'))
          }
          warn={message !== null}
        />
      </div>

      <aside className="card p-6">
        {over ? (
          <OverPanel
            game={game}
            showColors={showColors}
            onToggleColors={blind ? () => setShowColors(!showColors) : undefined}
            onRestart={() => setGame(newGame(game.config))}
            onSetup={() => setGame(null)}
          />
        ) : (
          <PlayPanel
            game={game}
            color={color}
            onColor={blind ? setColor : undefined}
            onUndo={
              game.undo && humanTurn ? () => setGame({ ...game, ...game.undo!, undo: null }) : undefined
            }
          />
        )}
        {(!blind || over) && <MoveLog game={game} />}
      </aside>
    </div>
  )
}

// ── 시작 화면 ──────────────────────────────────────────────

const inputClass =
  'rounded-lg border border-line bg-cream-50 px-4 py-3 text-sm outline-none focus:border-brand-500'

/** [방식, 탭 글자, 좁은 화면에서 붙는 뒷부분] */
const MODES: [Mode, string, string][] = [
  ['bot', '봇과 대결', ''],
  ['blind', '블라인드', ''],
  ['local', '둘이서', ' · 한 기기'],
]

const MODE_TEXT: Record<Mode, string> = {
  bot: '보통 오목입니다. 봇은 쉬움 난이도이고, 내 차례에 한 수 무르기를 할 수 있어요. 흑·백은 무작위입니다.',
  blind:
    '데블스 플랜에 나온 블라인드 오목입니다. 판 위의 돌이 흑백 대신 색으로만 보여서, 내 돌이 어디 있는지 기억하며 두어야 해요. 내가 흑으로 먼저 둡니다.',
  local: '보통 오목입니다. 흑·백은 무작위로 정해지고, 흑이 먼저 둡니다. 한 기기를 번갈아 쥐고 두세요.',
}

function Setup({ onStart }: { onStart: (game: Game) => void }) {
  const [mode, setMode] = useState<Mode>('bot')
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [drawn, setDrawn] = useState<Game | null>(null)

  const start = () => {
    const first = a.trim() || (mode === 'local' ? '플레이어 1' : '나')
    setDrawn(
      newGame(mode === 'local' ? { mode, names: [first, b.trim() || '플레이어 2'] } : { mode, name: first }),
    )
  }

  if (drawn) {
    const blind = blindOf(drawn)
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="eyebrow">{blind ? 'Blind Gomoku' : 'Colors'}</p>
        <h2 className="display mt-3 text-xl">{blind ? '준비됐나요?' : '돌 색이 정해졌어요'}</h2>
        <div className="mt-8 flex justify-center gap-10">
          {([0, 1] as Player[]).map((p) => (
            <div key={p} className="flex flex-col items-center gap-3">
              <Stone player={p} className="size-12" />
              <p className="text-sm font-medium">{drawn.names[p]}</p>
              <p className="text-xs text-ink-muted">
                {STONE[p]}
                {p === 0 && ' · 먼저 둡니다'}
              </p>
            </div>
          ))}
        </div>
        {blind && (
          <p className="mt-8 rounded-xl bg-brand-50 p-4 text-left text-sm leading-relaxed text-ink-soft">
            판에서는 흑백이 보이지 않아요. 돌을 둘 때마다 색을 고를 수 있고, 봇은 내가 방금 둔 색과 같은
            색으로 둡니다. 색을 기억의 실마리로 써 보세요.
          </p>
        )}
        <button className="btn btn-primary mt-8 w-full" onClick={() => onStart(drawn)}>
          게임 시작
        </button>
      </div>
    )
  }

  return (
    <div className="card mx-auto max-w-md p-8">
      <div
        role="tablist"
        aria-label="게임 방식"
        className="grid grid-cols-3 gap-1 rounded-full bg-brand-50 p-1"
      >
        {MODES.map(([m, label, more]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-full px-1 py-2.5 text-xs transition sm:text-sm ${
              mode === m
                ? 'bg-white font-medium text-brand-700 shadow-[var(--shadow-soft)]'
                : 'text-ink-muted'
            }`}
          >
            {label}
            {more && <span className="hidden sm:inline">{more}</span>}
          </button>
        ))}
      </div>

      <h2 className="display mt-8 text-xl">
        {mode === 'local' ? '두 사람의 이름을 적어 주세요' : '이름을 적어 주세요'}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{MODE_TEXT[mode]}</p>
      <div className="mt-6 grid gap-3">
        <input
          className={inputClass}
          placeholder={mode === 'local' ? '플레이어 1' : '나'}
          maxLength={10}
          value={a}
          onChange={(e) => setA(e.target.value)}
        />
        {mode === 'local' && (
          <input
            className={inputClass}
            placeholder="플레이어 2"
            maxLength={10}
            value={b}
            onChange={(e) => setB(e.target.value)}
          />
        )}
      </div>
      <button className="btn btn-primary mt-8 w-full" onClick={start}>
        {mode === 'blind' ? '다음' : '돌 색 정하기'}
      </button>
    </div>
  )
}

// ── 상단 상태 ──────────────────────────────────────────────

function StatusBar({ game }: { game: Game }) {
  const s = game.state
  const over = game.result.kind !== 'playing'
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      {([0, 1] as Player[]).map((p) => {
        const active = !over && s.turn === p
        return (
          <div
            key={p}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 transition ${
              active ? 'bg-brand-100 text-brand-800' : 'text-ink-soft'
            }`}
          >
            <Stone player={p} className="size-4" />
            <span className="font-medium">{game.names[p]}</span>
            {active && <span className="text-xs text-ink-muted">차례</span>}
          </div>
        )
      })}
    </div>
  )
}

function Hint({ text, warn }: { text: string | null; warn: boolean }) {
  return (
    <p
      aria-live="polite"
      className={`mt-4 min-h-5 text-center text-sm ${warn ? 'font-medium text-red-600' : 'text-ink-muted'}`}
    >
      {text}
    </p>
  )
}

// ── 판 ────────────────────────────────────────────────────

function Board({
  board,
  colors,
  last,
  winLine,
  forbidden,
  onCell,
}: {
  board: State['board']
  /** 블라인드: 흑백 대신 이 색으로 그린다. null 이면 흑백 */
  colors: number[] | null
  last: number | null
  winLine: number[]
  forbidden: Set<number>
  onCell?: (i: number) => void
}) {
  const win = new Set(winLine)
  const [zoomStep, setZoomStep] = useState(0)
  const zoom = ZOOMS[zoomStep]
  const viewport = useRef<HTMLDivElement>(null)
  // 글자 크기도 판과 함께 키운다
  const fs = (min: number, vw: number, max: number) =>
    `clamp(${min * zoom}px, ${vw * zoom}vw, ${max * zoom}px)`

  // 확대한 상태에서 마지막 수가 화면 밖이면 그 자리가 가운데 오게 옮긴다(블라인드에서 봇 수를 놓치지 않게)
  useEffect(() => {
    const v = viewport.current
    if (!v || zoom === 1 || last === null) return
    const w = v.clientWidth * zoom
    const cell = (w * (1 - PAD_START - PAD_END)) / SIZE
    const x = w * PAD_START + (colOf(last) + 0.5) * cell
    const y = w * PAD_START + (rowOf(last) + 0.5) * cell
    const margin = cell
    const inX = x > v.scrollLeft + margin && x < v.scrollLeft + v.clientWidth - margin
    const inY = y > v.scrollTop + margin && y < v.scrollTop + v.clientHeight - margin
    if (inX && inY) return
    v.scrollTo({ left: x - v.clientWidth / 2, top: y - v.clientHeight / 2, behavior: 'smooth' })
  }, [last, zoom])

  const changeZoom = (next: number) => {
    const v = viewport.current
    if (v) {
      // 보던 곳의 가운데를 유지한다
      const cx = (v.scrollLeft + v.clientWidth / 2) / zoom
      const cy = (v.scrollTop + v.clientHeight / 2) / zoom
      const z = ZOOMS[next]
      requestAnimationFrame(() => {
        v.scrollLeft = cx * z - v.clientWidth / 2
        v.scrollTop = cy * z - v.clientHeight / 2
      })
    }
    setZoomStep(next)
  }

  return (
    <div className="mx-auto w-full max-w-[38rem]">
      <div
        ref={viewport}
        className={`aspect-square w-full rounded-xl shadow-[var(--shadow-card)] ${zoom > 1 ? 'overflow-auto overscroll-contain' : 'overflow-hidden'}`}
      >
        <div
          className="relative aspect-square"
          // 위·왼쪽은 좌표 라벨 자리라 더 넓게. 판이 정사각형이라 % 여백도 가로세로가 같다.
          style={{
            width: `${zoom * 100}%`,
            background: 'linear-gradient(135deg, #e8c98f 0%, #dcb676 100%)',
            padding: `${PAD_START * 100}% ${PAD_END * 100}% ${PAD_END * 100}% ${PAD_START * 100}%`,
          }}
        >
          <div className="relative h-full w-full">
            {/* 좌표 라벨: 위쪽 알파벳, 왼쪽 숫자(위가 1) */}
            <div
              aria-hidden
              className="absolute bottom-full left-0 right-0 grid h-[5%] items-center text-center font-semibold text-[#6b4f22]"
              style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)`, fontSize: fs(7, 2, 11) }}
            >
              {COL_LABELS.split('').map((l) => (
                <span key={l}>{l}</span>
              ))}
            </div>
            <div
              aria-hidden
              className="absolute bottom-0 right-full top-0 grid w-[5%] items-center text-center font-semibold tabular-nums text-[#6b4f22]"
              style={{ gridTemplateRows: `repeat(${SIZE}, 1fr)`, fontSize: fs(7, 2, 11) }}
            >
              {ROW_LABELS.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </div>
            <div className="grid h-full w-full" style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)` }}>
              {board.map((cell, i) => {
                const r = rowOf(i)
                const c = colOf(i)
                const isForbidden = forbidden.has(i)
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${cellName(i)}${cell ? (colors ? ' 돌' : ` ${STONE[cell - 1]}`) : isForbidden ? ' 금지' : ''}`}
                    disabled={!onCell || cell !== 0}
                    onClick={() => onCell?.(i)}
                    className="relative cursor-pointer touch-manipulation disabled:cursor-default"
                  >
                    {/* 격자선: 가장자리 칸은 안쪽으로만 뻗는다 */}
                    <span
                      aria-hidden
                      className="absolute top-1/2 h-px bg-[#6b4f22]/70"
                      style={{ left: c === 0 ? '50%' : 0, right: c === SIZE - 1 ? '50%' : 0 }}
                    />
                    <span
                      aria-hidden
                      className="absolute left-1/2 w-px bg-[#6b4f22]/70"
                      style={{ top: r === 0 ? '50%' : 0, bottom: r === SIZE - 1 ? '50%' : 0 }}
                    />
                    {STAR_POINTS.has(i) && (
                      <span
                        aria-hidden
                        className="absolute left-1/2 top-1/2 size-[18%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6b4f22]"
                      />
                    )}

                    {cell !== 0 &&
                      (colors ? (
                        <ColorStone
                          color={colors[i]}
                          className={`absolute inset-[6%] ${i === last ? 'animate-rise' : ''}`}
                        />
                      ) : (
                        <Stone
                          player={(cell - 1) as 0 | 1}
                          className={`absolute inset-[6%] ${i === last ? 'animate-rise' : ''}`}
                        />
                      ))}
                    {i === last && !win.has(i) && (
                      <span
                        aria-hidden
                        className={`absolute left-1/2 top-1/2 size-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full ${
                          colors ? 'bg-white ring-1 ring-black/40' : 'bg-red-500'
                        }`}
                      />
                    )}
                    {win.has(i) && (
                      <span
                        aria-hidden
                        className="absolute inset-0 rounded-full border-[3px] border-red-500"
                      />
                    )}
                    {isForbidden && (
                      <span
                        aria-hidden
                        className="absolute inset-0 flex items-center justify-center font-bold leading-none text-red-600/75"
                        style={{ fontSize: fs(10, 3, 18) }}
                      >
                        ×
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 확대·축소 */}
      <div className="mt-3 flex items-center justify-end gap-3">
        {zoom > 1 && <p className="text-xs text-ink-muted">판을 손가락으로 밀어 움직일 수 있어요.</p>}
        <div className="flex overflow-hidden rounded-full border border-line bg-white text-ink-soft">
          <button
            type="button"
            aria-label="판 축소"
            disabled={zoomStep === 0}
            onClick={() => changeZoom(zoomStep - 1)}
            className="flex size-9 items-center justify-center text-lg leading-none disabled:opacity-30"
          >
            −
          </button>
          <span className="flex min-w-10 items-center justify-center border-x border-line text-[11px] tabular-nums">
            {zoom}×
          </span>
          <button
            type="button"
            aria-label="판 확대"
            disabled={zoomStep === ZOOMS.length - 1}
            onClick={() => changeZoom(zoomStep + 1)}
            className="flex size-9 items-center justify-center text-lg leading-none disabled:opacity-30"
          >
            +
          </button>
        </div>
      </div>
    </div>
  )
}

function Stone({ player, className = '' }: { player: Player; className?: string }) {
  return (
    <span
      aria-hidden
      className={`block rounded-full ${className}`}
      style={{
        background:
          player === 0
            ? 'radial-gradient(circle at 35% 30%, #5a5a5a 0%, #111 55%, #000 100%)'
            : 'radial-gradient(circle at 35% 30%, #fff 0%, #f2f2ee 55%, #cfcfc8 100%)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.35)',
      }}
    />
  )
}

function ColorStone({ color, className = '' }: { color: number; className?: string }) {
  const c = COLORS[color] ?? COLORS[0]
  return (
    <span
      aria-hidden
      className={`block rounded-full ${className}`}
      style={{
        background: `radial-gradient(circle at 35% 30%, ${c.light} 0%, ${c.base} 60%, ${c.base} 100%)`,
        boxShadow: '0 1px 3px rgba(0,0,0,0.35)',
      }}
    />
  )
}

// ── 오른쪽 패널 ────────────────────────────────────────────

function PanelTitle({ player, name, children }: { player: Player; name: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Stone player={player} className="size-8 shrink-0" />
      <div>
        <p className="text-xs text-ink-muted">{name}</p>
        <h3 className="display text-lg">{children}</h3>
      </div>
    </div>
  )
}

function PlayPanel({
  game,
  color,
  onColor,
  onUndo,
}: {
  game: Game
  color: number
  /** 블라인드에서만 */
  onColor?: (c: number) => void
  onUndo?: () => void
}) {
  const s = game.state
  const p = s.turn
  return (
    <>
      <PanelTitle player={p} name={game.names[p]}>
        {p === game.bot ? '봇 차례' : `${STONE[p]} 차례`}
      </PanelTitle>
      <p className="mt-4 text-sm text-ink-muted">
        {s.moves.length + 1}번째 수 ·{' '}
        {game.rule === 'free' ? '자유 규칙(금지 수 없음, 5목 이상 승리)' : '흑만 3·3 금지, 정확히 5목 승리'}
      </p>

      {onColor && (
        <div className="mt-5 rounded-xl bg-brand-50 p-4">
          <p className="text-xs font-medium text-ink-soft">내가 둘 돌의 색</p>
          <div role="radiogroup" aria-label="돌 색" className="mt-3 flex flex-wrap gap-2">
            {COLORS.map((c, k) => (
              <button
                key={c.name}
                type="button"
                role="radio"
                aria-checked={color === k}
                aria-label={c.name}
                title={c.name}
                onClick={() => onColor(k)}
                className={`rounded-full p-0.5 transition ${
                  color === k ? 'ring-2 ring-brand-700 ring-offset-2 ring-offset-brand-50' : ''
                }`}
              >
                <ColorStone color={k} className="size-7" />
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            봇은 내가 방금 둔 돌과 같은 색으로 둡니다. 흰 점은 마지막에 놓인 돌이에요.
          </p>
        </div>
      )}

      {game.bot !== null && !onColor && (
        <button
          className="btn btn-outline mt-5 w-full disabled:pointer-events-none disabled:opacity-40"
          disabled={!onUndo}
          onClick={onUndo}
        >
          한 수 무르기
        </button>
      )}
    </>
  )
}

function OverPanel({
  game,
  showColors,
  onToggleColors,
  onRestart,
  onSetup,
}: {
  game: Game
  showColors: boolean
  onToggleColors?: () => void
  onRestart: () => void
  onSetup: () => void
}) {
  const r = game.result
  const winner = r.kind === 'win' ? r.winner : null
  return (
    <>
      <p className="eyebrow">Game over</p>
      {winner === null ? (
        <h3 className="display mt-2 text-xl">무승부</h3>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <Stone player={winner} className="size-9" />
          <h3 className="display text-xl">
            {winner === game.bot ? '봇 승리! 다시 도전해 보세요' : `${game.names[winner]} 님 승리!`}
          </h3>
        </div>
      )}
      <p className="mt-2 text-sm text-ink-muted">
        {r.kind === 'win' ? `${r.line.length}목 완성.` : '더 둘 자리가 없어요.'}
        {` ${game.state.moves.length}수 만에 끝났어요.`}
        {onToggleColors && !showColors && ' 판에서 흑백을 공개했어요.'}
      </p>
      <div className="mt-6 grid gap-2">
        {onToggleColors && (
          <button className="btn btn-outline w-full" onClick={onToggleColors}>
            {showColors ? '흑백으로 보기' : '색으로 보기'}
          </button>
        )}
        <button className="btn btn-primary w-full" onClick={onRestart}>
          {game.bot === null ? '같은 사람끼리 다시' : '봇과 다시 한 판'}
        </button>
        <button className="btn btn-outline w-full" onClick={onSetup}>
          방식·이름 바꾸기
        </button>
      </div>
    </>
  )
}

function MoveLog({ game }: { game: Game }) {
  const moves = game.state.moves
  if (moves.length === 0) return null
  // 흑·백 한 쌍씩 한 줄
  const rows: number[][] = []
  moves.forEach((m, k) => (k % 2 === 0 ? rows.push([m]) : rows[rows.length - 1].push(m)))
  return (
    <details className="mt-6 border-t border-line pt-4 text-sm">
      <summary className="cursor-pointer font-medium">기보 ({moves.length}수)</summary>
      <ol className="mt-3 max-h-60 overflow-y-auto text-xs tabular-nums">
        {rows.map((pair, k) => (
          <li key={k} className="grid grid-cols-[2rem_1fr_1fr] gap-2 py-0.5">
            <span className="text-ink-muted">{k + 1}.</span>
            {pair.map((m, j) => (
              <span key={j}>{cellName(m)}</span>
            ))}
          </li>
        ))}
      </ol>
    </details>
  )
}
