'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  NEIGHBORS,
  PIECES,
  POINTS,
  QUIET_LIMIT,
  afterStep,
  applyMove,
  countOn,
  initialState,
  isFlying,
  isPlacing,
  millsThrough,
  needsRemoval,
  other,
  outcome,
  pointName,
  removable,
  steps,
  type Move,
  type Outcome,
  type Player,
  type State,
} from '@/lib/morris'
import { chooseMove } from '@/lib/morrisBot'

/**
 * 두 가지 방식.
 * - 봇과 대결: 봇은 '쉬움' 한 단계(morrisBot.ts). 내 차례에 한 수 무르기 가능.
 * - 둘이서: 한 기기로 번갈아 둔다. 숨길 정보가 없어서 기기 넘기기 화면은 없다.
 */

type Config = { mode: 'local'; names: [string, string] } | { mode: 'bot'; name: string }

const BOT_NAME = '봇'
const BOT_THINK_MS = 700
const STONE = ['흑', '백'] as const

type LogEntry = { player: Player; move: Move }

type Snapshot = { state: State; result: Outcome; last: LogEntry | null; log: LogEntry[] }

type Game = {
  config: Config
  /** 봇이 쥔 돌. 둘이서 할 때는 null */
  bot: Player | null
  names: [string, string] // [흑, 백]
  state: State
  result: Outcome
  last: LogEntry | null
  log: LogEntry[]
  /** 사람이 마지막으로 두기 직전 상태. 무르면 여기로 돌아간다(봇 대결에서만, 한 번) */
  undo: Snapshot | null
}

/** 흑·백을 무작위로 정해 새 게임을 만든다. 흑이 먼저 둔다. */
function newGame(config: Config): Game {
  const flip = Math.random() < 0.5
  let names: [string, string]
  let bot: Player | null = null
  if (config.mode === 'local') {
    names = flip ? [config.names[1], config.names[0]] : config.names
  } else {
    bot = flip ? 0 : 1
    names = bot === 0 ? [BOT_NAME, config.name] : [config.name, BOT_NAME]
  }
  const state = initialState()
  return { config, bot, names, state, result: outcome(state), last: null, log: [], undo: null }
}

/** 수를 둔 뒤의 게임. 사람이 둔 수면 무르기 지점을 남긴다. */
function play(game: Game, move: Move): Game {
  const player = game.state.turn
  const state = applyMove(game.state, move)
  const entry = { player, move }
  const byHuman = game.bot !== null && player !== game.bot
  return {
    ...game,
    state,
    result: outcome(state),
    last: entry,
    log: [...game.log, entry],
    undo: byHuman ? { state: game.state, result: game.result, last: game.last, log: game.log } : game.undo,
  }
}

export function MorrisGame() {
  const [game, setGame] = useState<Game | null>(null)
  if (!game) return <Setup onStart={setGame} />
  return <GameView game={game} setGame={setGame} />
}

function GameView({ game, setGame }: { game: Game; setGame: (g: Game | null) => void }) {
  const s = game.state
  const over = game.result.kind !== 'playing'
  const botTurn = !over && s.turn === game.bot

  // 내 차례에 고르는 중인 것: 옮길 말, 그리고 밀을 만든 뒤 뺄 말을 고르는 중인 걸음
  const [selected, setSelected] = useState<number | null>(null)
  const [pending, setPending] = useState<{ from: number | null; to: number } | null>(null)

  // 상태가 바뀌면(수를 두거나 무르면) 고르던 것은 지운다
  const [seenState, setSeenState] = useState(s)
  if (seenState !== s) {
    setSeenState(s)
    setSelected(null)
    setPending(null)
  }

  // 봇 차례면 잠깐 생각하는 척하고 둔다
  useEffect(() => {
    if (!botTurn) return
    const t = setTimeout(() => setGame(play(game, chooseMove(game.state))), BOT_THINK_MS)
    return () => clearTimeout(t)
  }, [botTurn, game, setGame])

  const commit = (move: Move) => setGame(play(game, move))

  // ── 지금 누를 수 있는 점 ────────────────────────────────

  const all = over || botTurn ? [] : steps(s)
  const placing = isPlacing(s)
  const flying = isFlying(s)
  const pendingBoard = pending ? afterStep(s.board, s.turn, pending.from, pending.to) : null
  const removeTargets = pendingBoard ? removable(pendingBoard, other(s.turn)) : []
  const movable = new Set(all.filter((x) => x.from !== null).map((x) => x.from as number))
  const targets = pending
    ? []
    : placing
      ? all.map((x) => x.to)
      : selected !== null
        ? all.filter((x) => x.from === selected).map((x) => x.to)
        : []

  const step = (from: number | null, to: number) => {
    if (needsRemoval(s.board, s.turn, from, to)) setPending({ from, to })
    else commit({ from, to, remove: null })
  }

  const onPoint = (i: number) => {
    if (pending) {
      if (removeTargets.includes(i)) commit({ ...pending, remove: i })
      return
    }
    if (placing) {
      if (targets.includes(i)) step(null, i)
      return
    }
    if (selected !== null && targets.includes(i)) {
      step(selected, i)
      return
    }
    if (movable.has(i)) setSelected(selected === i ? null : i)
  }

  // ── 판에 그릴 것 ───────────────────────────────────────

  const shownBoard = pendingBoard ?? s.board
  const millLines = pendingBoard
    ? millsThrough(pendingBoard, pending!.to)
    : game.last?.move.remove != null
      ? millsThrough(s.board, game.last.move.to)
      : []
  const winner = game.result.kind === 'win' ? game.result.winner : null

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div>
        <StatusBar game={game} />
        <Board
          board={shownBoard}
          selected={selected}
          targets={targets}
          removeTargets={removeTargets}
          movable={!pending && !placing && selected === null ? movable : new Set()}
          clickable={
            new Set(pending ? removeTargets : placing ? targets : [...targets, ...movable])
          }
          last={pending ? null : game.last}
          ghost={pending}
          millLines={millLines}
          onPoint={over || botTurn ? undefined : onPoint}
        />
        <Hint
          text={
            over
              ? null
              : botTurn
                ? '봇이 생각하고 있어요…'
                : pending
                  ? '밀 완성! 뺄 상대 말을 누르세요.'
                  : placing
                    ? '빈 점을 눌러 말을 놓으세요.'
                    : selected === null
                      ? flying
                        ? '말이 3개라 날 수 있어요. 옮길 말을 누르세요.'
                        : '옮길 말을 누르세요.'
                      : flying
                        ? '아무 빈 점으로나 옮길 수 있어요.'
                        : '표시된 점으로 옮기세요. 다른 말을 눌러 바꿀 수 있어요.'
          }
        />
      </div>

      <aside className="card p-6">
        {over ? (
          <OverPanel
            game={game}
            winner={winner}
            onRestart={() => setGame(newGame(game.config))}
            onSetup={() => setGame(null)}
          />
        ) : (
          <PlayPanel
            game={game}
            pending={pending !== null}
            onCancel={() => setPending(null)}
            onUndo={game.undo && !botTurn ? () => setGame({ ...game, ...game.undo!, undo: null }) : undefined}
          />
        )}
        <MoveLog game={game} />
      </aside>
    </div>
  )
}

// ── 시작 화면 ──────────────────────────────────────────────

const inputClass =
  'rounded-lg border border-line bg-cream-50 px-4 py-3 text-sm outline-none focus:border-brand-500'

function Setup({ onStart }: { onStart: (game: Game) => void }) {
  const [mode, setMode] = useState<Config['mode']>('bot')
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [drawn, setDrawn] = useState<Game | null>(null)

  const start = () => {
    const first = a.trim() || (mode === 'bot' ? '나' : '플레이어 1')
    setDrawn(
      newGame(mode === 'bot' ? { mode, name: first } : { mode, names: [first, b.trim() || '플레이어 2'] }),
    )
  }

  if (drawn) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="eyebrow">Colors</p>
        <h2 className="display mt-3 text-xl">말 색이 정해졌어요</h2>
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
        <button className="btn btn-primary mt-10 w-full" onClick={() => onStart(drawn)}>
          게임 시작
        </button>
      </div>
    )
  }

  return (
    <div className="card mx-auto max-w-md p-8">
      <div role="tablist" aria-label="게임 방식" className="grid grid-cols-2 gap-1 rounded-full bg-brand-50 p-1">
        {(
          [
            ['bot', '봇과 대결'],
            ['local', '둘이서 · 한 기기'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-full py-2.5 text-sm transition ${
              mode === m ? 'bg-white font-medium text-brand-700 shadow-[var(--shadow-soft)]' : 'text-ink-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <h2 className="display mt-8 text-xl">
        {mode === 'bot' ? '이름을 적어 주세요' : '두 사람의 이름을 적어 주세요'}
      </h2>
      <p className="mt-2 text-sm text-ink-muted">
        {mode === 'bot'
          ? '봇은 쉬움 난이도입니다. 내 차례에 한 수 무르기를 할 수 있어요. 흑·백은 무작위입니다.'
          : '흑·백은 무작위로 정해지고, 흑이 먼저 둡니다. 한 기기를 번갈아 쥐고 두세요.'}
      </p>
      <div className="mt-6 grid gap-3">
        <input
          className={inputClass}
          placeholder={mode === 'bot' ? '나' : '플레이어 1'}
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
        말 색 정하기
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
            <span className="text-xs tabular-nums text-ink-muted">
              {s.hand[p] > 0 && `손 ${s.hand[p]} · `}판 {countOn(s.board, p)}
            </span>
            {isFlying(s, p) && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">날기</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Hint({ text }: { text: string | null }) {
  return (
    <p aria-live="polite" className="mt-4 min-h-5 text-center text-sm text-ink-muted">
      {text}
    </p>
  )
}

// ── 판 ────────────────────────────────────────────────────

/** 판 좌표(0~6, 아래가 0) → 판 안의 % 위치 */
const pctX = (x: number) => `${(x / 6) * 100}%`
const pctY = (y: number) => `${((6 - y) / 6) * 100}%`

function Board({
  board,
  selected,
  targets,
  removeTargets,
  movable,
  last,
  ghost,
  millLines,
  clickable,
  onPoint,
}: {
  board: State['board']
  selected: number | null
  targets: number[]
  removeTargets: number[]
  movable: Set<number>
  last: LogEntry | null
  ghost: { from: number | null; to: number } | null
  millLines: number[][]
  clickable: Set<number>
  onPoint?: (i: number) => void
}) {
  const target = new Set(targets)
  const removeSet = new Set(removeTargets)
  const millSet = new Set(millLines.flat())
  const edges = NEIGHBORS.flatMap((ns, a) => ns.filter((b) => b > a).map((b) => [a, b] as const))

  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[34rem] rounded-xl shadow-[var(--shadow-card)]"
      style={{ background: 'linear-gradient(135deg, #e8c98f 0%, #dcb676 100%)', padding: '8% 8% 13% 13%' }}
    >
      <div className="relative h-full w-full">
        {/* 좌표 라벨: 아래쪽 a~g, 왼쪽 1~7(아래가 1) */}
        {'abcdefg'.split('').map((l, x) => (
          <span
            key={l}
            aria-hidden
            className="absolute top-full mt-[8%] -translate-x-1/2 text-[clamp(9px,2.2vw,12px)] font-semibold text-[#6b4f22]"
            style={{ left: pctX(x) }}
          >
            {l}
          </span>
        ))}
        {Array.from({ length: 7 }, (_, y) => (
          <span
            key={y}
            aria-hidden
            className="absolute right-full mr-[8%] -translate-y-1/2 text-[clamp(9px,2.2vw,12px)] font-semibold tabular-nums text-[#6b4f22]"
            style={{ top: pctY(y) }}
          >
            {y + 1}
          </span>
        ))}

        {/* 선 */}
        <svg viewBox="0 0 6 6" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          {edges.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={POINTS[a][0]}
              y1={6 - POINTS[a][1]}
              x2={POINTS[b][0]}
              y2={6 - POINTS[b][1]}
              stroke="#6b4f22"
              strokeOpacity="0.75"
              strokeWidth="0.05"
              strokeLinecap="round"
            />
          ))}
          {millLines.map((m) => {
            const [a, , c] = m
            return (
              <line
                key={m.join('-')}
                x1={POINTS[a][0]}
                y1={6 - POINTS[a][1]}
                x2={POINTS[c][0]}
                y2={6 - POINTS[c][1]}
                stroke="#dc2626"
                strokeOpacity="0.55"
                strokeWidth="0.16"
                strokeLinecap="round"
              />
            )
          })}
        </svg>

        {/* 점과 말 */}
        {POINTS.map(([x, y], i) => {
          const cell = board[i]
          const isLastTo = last?.move.to === i
          const isLastFrom = last?.move.from === i && cell === 0
          const isLastRemoved = last?.move.remove === i && cell === 0
          const isGhostFrom = ghost?.from === i
          return (
            <button
              key={i}
              type="button"
              aria-label={`${pointName(i)}${cell ? ` ${STONE[cell - 1]}` : ''}`}
              disabled={!onPoint || !clickable.has(i)}
              onClick={() => onPoint?.(i)}
              className="absolute size-[13%] -translate-x-1/2 -translate-y-1/2 rounded-full disabled:cursor-default"
              style={{ left: pctX(x), top: pctY(y) }}
            >
              {/* 빈 점 표시 */}
              <span
                aria-hidden
                className="absolute left-1/2 top-1/2 size-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6b4f22]"
              />
              {isLastFrom && (
                <span aria-hidden className="absolute inset-[18%] rounded-full border-2 border-dashed border-[#6b4f22]/60" />
              )}
              {isGhostFrom && (
                <span aria-hidden className="absolute inset-[18%] rounded-full border-2 border-dashed border-brand-600" />
              )}
              {isLastRemoved && (
                <span aria-hidden className="absolute inset-0 flex items-center justify-center text-[clamp(14px,4vw,24px)] font-bold text-red-600/80">
                  ×
                </span>
              )}

              {cell !== 0 && (
                <Stone
                  player={(cell - 1) as Player}
                  className={`absolute inset-[8%] transition-transform ${selected === i ? '-translate-y-[8%] scale-110' : ''} ${
                    isLastTo || (ghost && ghost.to === i) ? 'animate-rise' : ''
                  }`}
                />
              )}

              {/* 고른 말, 옮길 수 있는 말, 마지막 수 */}
              {selected === i && (
                <span aria-hidden className="absolute -inset-[4%] rounded-full border-[3px] border-brand-600" />
              )}
              {movable.has(i) && (
                <span aria-hidden className="absolute inset-[2%] rounded-full border-2 border-brand-500/60" />
              )}
              {isLastTo && cell !== 0 && !millSet.has(i) && (
                <span aria-hidden className="absolute left-1/2 top-1/2 size-[18%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
              )}

              {/* 놓거나 옮길 수 있는 빈 점 */}
              {target.has(i) && (
                <span aria-hidden className="absolute inset-[24%] rounded-full border-2 border-brand-600 bg-brand-100/80" />
              )}
              {/* 뺄 수 있는 상대 말 */}
              {removeSet.has(i) && (
                <span aria-hidden className="absolute -inset-[4%] animate-pulse rounded-full border-[3px] border-red-500" />
              )}
            </button>
          )
        })}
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

const phaseLabel = (s: State) => (isPlacing(s) ? '말 놓기' : isFlying(s) ? '날기' : '말 옮기기')

function PlayPanel({
  game,
  pending,
  onCancel,
  onUndo,
}: {
  game: Game
  pending: boolean
  onCancel: () => void
  onUndo?: () => void
}) {
  const s = game.state
  const p = s.turn
  const allPlaced = s.hand[0] === 0 && s.hand[1] === 0
  return (
    <>
      <PanelTitle player={p} name={game.names[p]}>
        {pending ? '상대 말 빼기' : phaseLabel(s)}
      </PanelTitle>

      <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-brand-50 p-4 text-center">
        {([0, 1] as Player[]).map((q) => (
          <div key={q}>
            <dt className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
              <Stone player={q} className="size-3" />
              {game.names[q]}
            </dt>
            <dd className="mt-1 text-sm tabular-nums">
              <span className="text-2xl font-semibold text-brand-700">{s.hand[q] + countOn(s.board, q)}</span>
              <span className="text-ink-muted"> / {PIECES}</span>
            </dd>
          </div>
        ))}
      </dl>

      {allPlaced && s.quiet >= QUIET_LIMIT - 10 && (
        <p className="mt-4 text-xs text-amber-700">
          {QUIET_LIMIT - s.quiet}수 안에 아무도 말을 빼지 못하면 무승부입니다.
        </p>
      )}

      {pending && (
        <button className="btn btn-outline mt-5 w-full" onClick={onCancel}>
          방금 걸음 취소
        </button>
      )}

      {game.bot !== null && (
        <button
          className="btn btn-outline mt-5 w-full disabled:pointer-events-none disabled:opacity-40"
          disabled={!onUndo || pending}
          onClick={onUndo}
        >
          한 수 무르기
        </button>
      )}
    </>
  )
}

const DRAW_TEXT = {
  repetition: '같은 판이 세 번 나와서',
  quiet: `${QUIET_LIMIT}수 동안 아무도 말을 빼지 못해서`,
} as const

function OverPanel({
  game,
  winner,
  onRestart,
  onSetup,
}: {
  game: Game
  winner: Player | null
  onRestart: () => void
  onSetup: () => void
}) {
  const r = game.result
  const loser = winner === null ? null : other(winner)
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
        {r.kind === 'draw' && `${DRAW_TEXT[r.reason]} 무승부예요.`}
        {r.kind === 'win' &&
          loser !== null &&
          (r.reason === 'pieces'
            ? `${game.names[loser]} 님의 말이 2개만 남았어요.`
            : `${game.names[loser]} 님이 더 움직일 수 없어요.`)}
        {` ${game.log.length}수 만에 끝났어요.`}
      </p>
      <div className="mt-6 grid gap-2">
        <button className="btn btn-primary w-full" onClick={onRestart}>
          {game.bot === null ? '같은 사람끼리 다시' : '봇과 다시 한 판'}
        </button>
        <button className="btn btn-outline w-full" onClick={onSetup}>
          이름 바꾸기
        </button>
      </div>
    </>
  )
}

/** 기보: d1, d1-d2, d2-d3 ×a7 같은 식 */
const moveText = (m: Move) =>
  `${m.from === null ? '' : `${pointName(m.from)}–`}${pointName(m.to)}${m.remove === null ? '' : ` ×${pointName(m.remove)}`}`

function MoveLog({ game }: { game: Game }) {
  if (game.log.length === 0) return null
  // 흑·백 한 쌍씩 한 줄
  const rows: LogEntry[][] = []
  game.log.forEach((e, k) => (k % 2 === 0 ? rows.push([e]) : rows[rows.length - 1].push(e)))
  return (
    <details className="mt-6 border-t border-line pt-4 text-sm">
      <summary className="cursor-pointer font-medium">기보 ({game.log.length}수)</summary>
      <ol className="mt-3 max-h-60 overflow-y-auto text-xs tabular-nums">
        {rows.map((pair, k) => (
          <li key={k} className="grid grid-cols-[2rem_1fr_1fr] gap-2 py-0.5">
            <span className="text-ink-muted">{k + 1}.</span>
            {pair.map((e, j) => (
              <span key={j} className={e.move.remove !== null ? 'font-semibold text-brand-700' : ''}>
                {moveText(e.move)}
              </span>
            ))}
          </li>
        ))}
      </ol>
    </details>
  )
}
