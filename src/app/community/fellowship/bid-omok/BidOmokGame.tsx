'use client'

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  CELLS_PER_ROUND,
  ROUND_POINTS,
  SIZE,
  colOf,
  emptyBoard,
  isValidTriple,
  nextBudget,
  resolveRound,
  rowOf,
  validBids,
  type Cell,
  type Player,
} from '@/lib/bidOmok'
import { chooseTriple, placeBids } from '@/lib/bidOmokBot'

/**
 * 두 가지 방식.
 * - 둘이서: 한 기기를 번갈아 쥔다. 입찰은 서로 못 보게, 차례마다 "기기 넘기기" 화면을 사이에 둔다.
 * - 봇과 대결: 봇이 칸을 고르고 입찰한다. 봇은 사람이 건 점수를 보지 않는다(bidOmokBot.ts).
 * 판과 돌은 공개, 건 점수·남은 점수는 끝날 때까지 비공개.
 */

type Config = { mode: 'local'; names: [string, string] } | { mode: 'bot'; name: string }

const BOT_NAME = '봇'
const BOT_THINK_MS = 900

type Phase = 'setup' | 'choose' | 'pass' | 'bid' | 'result' | 'over'

type RoundLog = {
  round: number
  chooser: Player
  cells: number[]
  bids: [number[], number[]]
  takers: Player[]
}

type Game = {
  config: Config
  /** 봇이 쥔 돌. 둘이서 할 때는 null */
  bot: Player | null
  names: [string, string] // [흑, 백]
  board: Cell[]
  round: number
  chooser: Player
  budgets: [number, number]
  selection: number[]
  bids: [number[] | null, number[] | null]
  bidder: Player
  phase: Phase
  lastTakers: Player[]
  winner: Player | 'draw' | null
  winLines: number[]
  log: RoundLog[]
}

const STONE = ['흑', '백'] as const
const STAR_POINTS = new Set([3 * SIZE + 3, 3 * SIZE + 9, 6 * SIZE + 6, 9 * SIZE + 3, 9 * SIZE + 9])
// 좌표: 가로는 왼쪽부터 A~M, 세로는 위에서부터 1~13. 정중앙이 G7.
const COL_LABELS = 'ABCDEFGHIJKLM'
const ROW_LABELS = Array.from({ length: SIZE }, (_, r) => String(r + 1))
const cellName = (i: number) => `${COL_LABELS[colOf(i)]}${rowOf(i) + 1}`

/** 흑·백을 무작위로 정해 새 게임을 만든다. */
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
  return { ...initialGame(names), config, bot }
}

const initialGame = (names: [string, string]): Omit<Game, 'config' | 'bot'> => ({
  names,
  board: emptyBoard(),
  round: 1,
  chooser: 0,
  budgets: [ROUND_POINTS, ROUND_POINTS],
  selection: [],
  bids: [null, null],
  bidder: 0,
  phase: 'choose',
  lastTakers: [],
  winner: null,
  winLines: [],
  log: [],
})

export function BidOmokGame() {
  const [game, setGame] = useState<Game | null>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  // 폰에서는 패널이 판 아래에 있다. 단계가 바뀌면 지금 손댈 곳으로 화면을 옮긴다.
  const phase = game?.phase
  useEffect(() => {
    if (!phase || phase === 'setup') return
    const target = phase === 'choose' || phase === 'pass' ? topRef.current : panelRef.current
    target?.scrollIntoView({ behavior: 'smooth', block: phase === 'pass' ? 'center' : 'start' })
  }, [phase, game?.bidder])

  if (!game) return <Setup onStart={setGame} />

  return (
    <div ref={topRef} className="scroll-mt-32">
      <GameView game={game} setGame={setGame} panelRef={panelRef} />
    </div>
  )
}

function GameView({
  game,
  setGame,
  panelRef,
}: {
  game: Game
  setGame: (g: Game | null) => void
  panelRef: RefObject<HTMLElement | null>
}) {
  const name = (p: Player) => game.names[p]
  const update = (patch: Partial<Game>) => setGame({ ...game, ...patch })
  const human = game.bot === null ? null : ((1 - game.bot) as Player)
  const botChoosing = game.phase === 'choose' && game.chooser === game.bot

  // 봇이 선택자면 잠깐 생각하는 척하고 칸을 고른 뒤, 바로 사람의 입찰로 넘어간다
  useEffect(() => {
    if (!botChoosing || game.bot === null) return
    const t = setTimeout(() => {
      const cells = chooseTriple(game.board, game.bot!).sort((a, b) => a - b)
      setGame({ ...game, selection: cells, bidder: human!, phase: 'bid' })
    }, BOT_THINK_MS)
    return () => clearTimeout(t)
  }, [botChoosing, game, human, setGame])

  // ── 단계별 처리 ──────────────────────────────────────────

  const toggleCell = (i: number) => {
    if (game.board[i] !== 0) return
    const has = game.selection.includes(i)
    if (!has && game.selection.length >= CELLS_PER_ROUND) return
    update({ selection: has ? game.selection.filter((c) => c !== i) : [...game.selection, i] })
  }

  const confirmSelection = () => {
    // 칸 번호를 판 위 순서(위→아래, 왼→오)로 맞춰 둔다
    const sorted = [...game.selection].sort((a, b) => a - b)
    // 봇과 할 때는 넘겨줄 사람이 없으니 바로 입찰
    update({ selection: sorted, bidder: game.chooser, phase: human === null ? 'pass' : 'bid' })
  }

  const submitBids = (bids: number[]) => {
    const all: Game['bids'] = [...game.bids]
    all[game.bidder] = bids
    const other = (1 - game.bidder) as Player
    if (other === game.bot) {
      // 봇의 입찰은 사람의 입찰을 보지 않고 판과 자기 점수만으로 정한다
      all[other] = placeBids(game.board, game.selection, game.chooser, other, game.budgets[other], game.round)
    }
    if (!all[other]) {
      update({ bids: all, bidder: other, phase: 'pass' })
      return
    }

    const final = all as [number[], number[]]
    const res = resolveRound(game.board, game.selection, final, game.budgets, game.chooser)
    const log = [
      ...game.log,
      { round: game.round, chooser: game.chooser, cells: game.selection, bids: final, takers: res.takers },
    ]
    const base = { board: res.board, budgets: res.budgets, bids: all, lastTakers: res.takers, log }

    if (res.outcome.kind === 'win') {
      update({ ...base, phase: 'over', winner: res.outcome.winner, winLines: res.outcome.lines.flat() })
    } else if (res.outcome.kind === 'draw') {
      update({ ...base, phase: 'over', winner: 'draw' })
    } else {
      update({ ...base, phase: 'result' })
    }
  }

  const nextRound = () =>
    update({
      round: game.round + 1,
      chooser: (1 - game.chooser) as Player,
      selection: [],
      bids: [null, null],
      lastTakers: [],
      phase: 'choose',
    })

  // ── 화면 ────────────────────────────────────────────────

  if (game.phase === 'pass') {
    return (
      <PassScreen
        player={game.bidder}
        name={name(game.bidder)}
        onReady={() => update({ phase: 'bid' })}
      />
    )
  }

  const selectionValid = isValidTriple(game.board, game.selection)
  const showMarkers = game.phase === 'choose' || game.phase === 'bid' || game.phase === 'result'

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div>
        <StatusBar game={game} />
        <Board
          board={game.board}
          selection={showMarkers ? game.selection : []}
          highlight={game.phase === 'result' ? game.selection : []}
          winLines={game.winLines}
          onCell={game.phase === 'choose' && !botChoosing ? toggleCell : undefined}
        />
      </div>

      <aside ref={panelRef} className="card scroll-mt-32 p-6">
        {botChoosing && (
          <PanelTitle player={game.chooser} name={BOT_NAME}>
            <span className="animate-pulse">칸을 고르고 있어요…</span>
          </PanelTitle>
        )}

        {game.phase === 'choose' && !botChoosing && (
          <ChoosePanel
            name={name(game.chooser)}
            player={game.chooser}
            count={game.selection.length}
            valid={selectionValid}
            onClear={() => update({ selection: [] })}
            onConfirm={confirmSelection}
          />
        )}

        {game.phase === 'bid' && (
          <BidPanel
            key={`${game.round}-${game.bidder}`}
            name={name(game.bidder)}
            player={game.bidder}
            isChooser={game.bidder === game.chooser}
            budget={game.budgets[game.bidder]}
            cells={game.selection}
            onSubmit={submitBids}
          />
        )}

        {game.phase === 'result' && (
          <ResultPanel game={game} onNext={nextRound} />
        )}

        {game.phase === 'over' && (
          <OverPanel game={game} onRestart={() => setGame(newGame(game.config))} onSetup={() => setGame(null)} />
        )}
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
    const names = drawn.names
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="eyebrow">Colors</p>
        <h2 className="display mt-3 text-xl">돌 색이 정해졌어요</h2>
        <div className="mt-8 flex justify-center gap-10">
          {([0, 1] as Player[]).map((p) => (
            <div key={p} className="flex flex-col items-center gap-3">
              <Stone player={p} className="size-12" />
              <p className="text-sm font-medium">{names[p]}</p>
              <p className="text-xs text-ink-muted">{STONE[p]}{p === 0 && ' · 첫 선택자'}</p>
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
          ? '봇은 당신이 건 점수를 보지 않고, 판만 보고 둡니다. 흑·백은 무작위입니다.'
          : '흑·백은 무작위로 정해집니다. 입찰할 때는 기기를 넘겨 서로 못 보게 합니다.'}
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
        돌 색 정하기
      </button>
    </div>
  )
}

// ── 기기 넘기기 ────────────────────────────────────────────

function PassScreen({ player, name, onReady }: { player: Player; name: string; onReady: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-[var(--radius-card)] bg-brand-800 px-8 py-16 text-center text-white shadow-[var(--shadow-card)]">
      <Stone player={player} className="mx-auto size-14" />
      <p className="eyebrow eyebrow-on-dark mt-8">Secret bid</p>
      <h2 className="display mt-3 text-2xl">{name} 님 차례예요</h2>
      <p className="mt-4 text-sm leading-relaxed text-brand-100">
        기기를 {name} 님에게 넘겨 주세요.
        <br />
        상대는 화면을 보지 않습니다.
      </p>
      <button className="btn btn-ghost-light mt-10" onClick={onReady}>
        제가 {name}입니다 · 입찰하기
      </button>
    </div>
  )
}

// ── 상단 상태 ──────────────────────────────────────────────

function StatusBar({ game }: { game: Game }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 text-sm">
      <p className="font-medium text-ink">
        <span className="eyebrow mr-2">Round</span>
        {game.round}
      </p>
      <div className="flex items-center gap-4">
        {([0, 1] as Player[]).map((p) => (
          <span key={p} className="flex items-center gap-1.5 text-ink-soft">
            <Stone player={p} className="size-4" />
            {game.names[p]}
            {game.chooser === p && game.phase !== 'over' && (
              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] text-brand-700">선택자</span>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}

// ── 판 ────────────────────────────────────────────────────

function Board({
  board,
  selection,
  highlight,
  winLines,
  onCell,
}: {
  board: Cell[]
  selection: number[]
  highlight: number[]
  winLines: number[]
  onCell?: (i: number) => void
}) {
  const win = new Set(winLines)
  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[36rem] rounded-xl shadow-[var(--shadow-card)]"
      // 위·왼쪽은 좌표 라벨 자리라 더 넓게. 판이 정사각형이라 % 여백도 가로세로가 같다.
      style={{ background: 'linear-gradient(135deg, #e8c98f 0%, #dcb676 100%)', padding: '7% 3% 3% 7%' }}
    >
      <div className="relative h-full w-full">
      {/* 좌표 라벨: 위쪽 알파벳, 왼쪽 숫자 */}
      <div
        aria-hidden
        className="absolute bottom-full left-0 right-0 grid h-[5.5%] items-center text-center text-[clamp(8px,2.2vw,12px)] font-semibold text-[#6b4f22]"
        style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)` }}
      >
        {COL_LABELS.split('').map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <div
        aria-hidden
        className="absolute bottom-0 right-full top-0 grid w-[5.5%] items-center text-center text-[clamp(8px,2.2vw,12px)] font-semibold tabular-nums text-[#6b4f22]"
        style={{ gridTemplateRows: `repeat(${SIZE}, 1fr)` }}
      >
        {ROW_LABELS.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <div className="grid h-full w-full" style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)` }}>
        {board.map((cell, i) => {
          const r = rowOf(i)
          const c = colOf(i)
          const order = selection.indexOf(i)
          return (
            <button
              key={i}
              type="button"
              aria-label={cellName(i)}
              disabled={!onCell || cell !== 0}
              onClick={() => onCell?.(i)}
              className="relative cursor-pointer disabled:cursor-default"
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
                <span aria-hidden className="absolute left-1/2 top-1/2 size-[18%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6b4f22]" />
              )}

              {cell !== 0 && (
                <Stone
                  player={(cell - 1) as Player}
                  className={`absolute inset-[7%] ${highlight.includes(i) ? 'animate-rise' : ''}`}
                />
              )}
              {win.has(i) && (
                <span aria-hidden className="absolute inset-[2%] rounded-full border-[3px] border-red-500" />
              )}

              {order >= 0 && cell === 0 && (
                <span className="absolute inset-[12%] flex items-center justify-center rounded-full border-2 border-brand-600 bg-brand-100/90 text-[clamp(9px,2.4vw,14px)] font-bold text-brand-700">
                  {order + 1}
                </span>
              )}
              {order >= 0 && cell !== 0 && highlight.includes(i) && (
                <span className="absolute -right-[10%] -top-[10%] z-10 flex size-[45%] items-center justify-center rounded-full bg-brand-600 text-[clamp(8px,1.8vw,11px)] font-bold text-white">
                  {order + 1}
                </span>
              )}
            </button>
          )
        })}
      </div>
      </div>
    </div>
  )
}

function Stone({ player, className = '' }: { player: Player; className?: string }) {
  return (
    <span
      aria-label={STONE[player]}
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

// ── 오른쪽 패널들 ───────────────────────────────────────────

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

function ChoosePanel({
  name,
  player,
  count,
  valid,
  onClear,
  onConfirm,
}: {
  name: string
  player: Player
  count: number
  valid: boolean
  onClear: () => void
  onConfirm: () => void
}) {
  return (
    <>
      <PanelTitle player={player} name={name}>
        칸 3개를 고르세요
      </PanelTitle>
      <p className="mt-4 text-sm leading-relaxed text-ink-muted">
        가로·세로·대각선으로 <b className="text-ink">붙어 있는 빈칸 3개</b>를 누르세요. 다시 누르면 취소됩니다.
      </p>
      <p className="mt-4 text-sm">
        {count}/3 선택
        {count === 3 && !valid && <span className="ml-2 text-red-600">한 줄로 붙어 있지 않아요</span>}
      </p>
      <div className="mt-6 flex gap-2">
        <button className="btn btn-outline flex-1 px-4" onClick={onClear} disabled={count === 0}>
          지우기
        </button>
        <button
          className="btn btn-primary flex-1 px-4 disabled:pointer-events-none disabled:opacity-40"
          onClick={onConfirm}
          disabled={!valid}
        >
          확정
        </button>
      </div>
      <p className="mt-6 text-xs leading-relaxed text-ink-muted">
        입찰이 같으면 <b>선택자가 아닌 쪽</b>이 칸을 가져갑니다.
      </p>
    </>
  )
}

function BidPanel({
  name,
  player,
  isChooser,
  budget,
  cells,
  onSubmit,
}: {
  name: string
  player: Player
  isChooser: boolean
  budget: number
  cells: number[]
  onSubmit: (bids: number[]) => void
}) {
  const [bids, setBids] = useState<number[]>(() => Array(CELLS_PER_ROUND).fill(1))
  const spent = bids.reduce((s, b) => s + b, 0)
  const left = budget - spent
  const set = (k: number, v: number) => setBids(bids.map((b, j) => (j === k ? v : b)))

  return (
    <>
      <PanelTitle player={player} name={name}>
        몰래 입찰하세요
      </PanelTitle>

      <div className="mt-5 rounded-xl bg-brand-50 p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-ink-muted">이번 라운드 점수</span>
          <span className="text-2xl font-semibold text-brand-700">{budget}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between text-xs text-ink-muted">
          <span>남는 점수 {left}</span>
          <span>다음 라운드 {nextBudget(budget, spent)}점</span>
        </div>
      </div>

      <ul className="mt-5 grid gap-3">
        {cells.map((cell, k) => (
          <li key={cell} className="flex items-center gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
              {k + 1}
            </span>
            <span className="w-8 text-xs text-ink-muted">{cellName(cell)}</span>
            <div className="ml-auto flex items-center gap-2">
              <StepButton label="−" onClick={() => set(k, bids[k] - 1)} disabled={bids[k] <= 1} />
              <span className="w-8 text-center text-lg font-semibold tabular-nums">{bids[k]}</span>
              <StepButton label="+" onClick={() => set(k, bids[k] + 1)} disabled={left <= 0} />
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-xs leading-relaxed text-ink-muted">
        칸마다 최소 1점. 건 점수는 이기든 지든 사라지고, 안 쓴 점수는 절반만 넘어갑니다.
        {isChooser ? ' 당신은 선택자라 동점이면 집니다.' : ' 당신은 선택자가 아니라 동점이면 이깁니다.'}
      </p>

      <button
        className="btn btn-primary mt-6 w-full disabled:pointer-events-none disabled:opacity-40"
        disabled={!validBids(bids, budget)}
        onClick={() => onSubmit(bids)}
      >
        입찰 확정
      </button>
    </>
  )
}

function StepButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex size-9 items-center justify-center rounded-full border border-line bg-white text-lg text-ink transition hover:border-brand-600 hover:text-brand-600 disabled:opacity-30"
    >
      {label}
    </button>
  )
}

function ResultPanel({ game, onNext }: { game: Game; onNext: () => void }) {
  const counts = [0, 1].map((p) => game.lastTakers.filter((t) => t === p).length)
  return (
    <>
      <p className="eyebrow">Round {game.round} result</p>
      <h3 className="display mt-2 text-lg">돌이 놓였습니다</h3>
      <ul className="mt-5 grid gap-2 text-sm">
        {game.lastTakers.map((t, k) => (
          <li key={k} className="flex items-center gap-3">
            <span className="flex size-6 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
              {k + 1}
            </span>
            <Stone player={t} className="size-5" />
            <span>{game.names[t]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-ink-muted">
        {STONE[0]} {counts[0]}칸 · {STONE[1]} {counts[1]}칸. 얼마를 걸었는지는 끝날 때까지 비밀이에요.
      </p>
      <button className="btn btn-primary mt-6 w-full" onClick={onNext}>
        다음 라운드 · {game.names[(1 - game.chooser) as Player]} 선택
      </button>
    </>
  )
}

function OverPanel({ game, onRestart, onSetup }: { game: Game; onRestart: () => void; onSetup: () => void }) {
  return (
    <>
      <p className="eyebrow">Game over</p>
      {game.winner === 'draw' ? (
        <h3 className="display mt-2 text-xl">무승부</h3>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <Stone player={game.winner as Player} className="size-9" />
          <h3 className="display text-xl">
            {game.winner === game.bot ? '봇 승리! 다시 도전해 보세요' : `${game.names[game.winner as Player]} 님 승리!`}
          </h3>
        </div>
      )}
      <p className="mt-2 text-sm text-ink-muted">{game.round}라운드 만에 끝났어요.</p>

      <details className="mt-6 text-sm" open>
        <summary className="cursor-pointer font-medium">입찰 기록 공개</summary>
        <div className="mt-3 max-h-72 overflow-y-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="text-ink-muted">
              <tr>
                <th className="py-1 text-left font-normal">R</th>
                <th className="py-1 text-left font-normal">칸</th>
                <th className="py-1 text-right font-normal">흑</th>
                <th className="py-1 text-right font-normal">백</th>
              </tr>
            </thead>
            <tbody>
              {game.log.flatMap((l) =>
                l.cells.map((cell, k) => (
                  <tr key={`${l.round}-${k}`} className={k === 0 ? 'border-t border-line' : ''}>
                    <td className="py-1">{k === 0 ? l.round : ''}</td>
                    <td className="py-1">{cellName(cell)}</td>
                    {([0, 1] as Player[]).map((p) => (
                      <td
                        key={p}
                        className={`py-1 text-right ${l.takers[k] === p ? 'font-bold text-brand-700' : 'text-ink-muted'}`}
                      >
                        {l.bids[p][k]}
                      </td>
                    ))}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </details>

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
