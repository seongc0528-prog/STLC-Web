'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  CELLS,
  MAX_GUESSES,
  checkEquation,
  glyph,
  isSolved,
  keyMarks,
  markGuess,
  symbolOf,
  type Mark,
  type Row,
} from '@/lib/hiddenEquation'
import { generateEquation } from '@/lib/hiddenEquationBot'

/**
 * 두 가지 방식.
 * - 혼자 · 봇 출제: 봇이 낸 등식을 10번 안에 맞힌다.
 * - 둘이서 · 한 기기: 각자 등식을 몰래 적고(기기 넘기기 화면을 사이에 둔다), 매 턴 둘 다 하나씩 추측한다.
 *   추측과 신호는 둘 다 보지만, 한 턴의 추측은 두 사람이 다 낸 뒤에 함께 공개한다.
 *   먼저 맞힌 쪽이 이기고, 같은 턴에 둘 다 맞히거나 10턴 안에 아무도 못 맞히면 무승부.
 */

type Player = 0 | 1
type Config = { mode: 'bot'; name: string } | { mode: 'local'; names: [string, string] }

type BotGame = {
  mode: 'bot'
  name: string
  answer: string
  rows: Row[]
  input: string
  startedAt: number
  endedAt: number | null
  status: 'playing' | 'won' | 'lost' | 'gaveup'
}

type LocalGame = {
  mode: 'local'
  names: [string, string]
  phase: 'pass-write' | 'write' | 'pass-play' | 'play' | 'over'
  /** 적는 사람(write 단계) 또는 지금 추측하는 사람(play 단계) */
  active: Player
  secrets: [string, string]
  /** rows[p]: p가 상대 등식을 맞히려고 낸 추측들 */
  rows: [Row[], Row[]]
  /** 이번 턴에 낸, 아직 공개하지 않은 추측 */
  pending: [string | null, string | null]
  input: string
  turn: number
  winner: Player | 'draw' | null
}

type Game = BotGame | LocalGame

type Attempt = { solvedIn: number | null; seconds: number }

const other = (p: Player) => (1 - p) as Player

function newGame(config: Config): Game {
  if (config.mode === 'bot') {
    return {
      mode: 'bot',
      name: config.name,
      answer: generateEquation(),
      rows: [],
      input: '',
      startedAt: Date.now(),
      endedAt: null,
      status: 'playing',
    }
  }
  return {
    mode: 'local',
    names: config.names,
    phase: 'pass-write',
    active: 0,
    secrets: ['', ''],
    rows: [[], []],
    pending: [null, null],
    input: '',
    turn: 1,
    winner: null,
  }
}

/** 키 하나를 입력 칸에 반영 */
function typeKey(input: string, key: string): string {
  if (key === 'Backspace') return input.slice(0, -1)
  if (input.length >= CELLS) return input
  return input + key
}

export function HiddenEquationGame() {
  const [game, setGame] = useState<Game | null>(null)
  const [records, setRecords] = useState<Attempt[]>([])

  if (!game) return <Setup onStart={(c) => setGame(newGame(c))} />
  if (game.mode === 'bot') {
    return (
      <BotView
        game={game}
        setGame={setGame}
        records={records}
        onFinish={(r) => setRecords((rs) => [...rs, r])}
        onSetup={() => setGame(null)}
      />
    )
  }
  return <LocalView game={game} setGame={setGame} onSetup={() => setGame(null)} />
}

/** 놀이 중 실제 키보드 입력. 입력창에 쓰는 중이면 건드리지 않는다. */
function useKeyboard(enabled: boolean, onKey: (key: string) => void) {
  useEffect(() => {
    if (!enabled) return
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.key === 'Enter' || e.key === 'Backspace') {
        // 버튼에 초점이 있을 때 Enter 가 그 버튼도 누르지 않게
        e.preventDefault()
        onKey(e.key)
        return
      }
      const s = symbolOf(e.key)
      if (s) {
        e.preventDefault()
        onKey(s)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [enabled, onKey])
}

// ── 혼자 · 봇 출제 ─────────────────────────────────────────

function BotView({
  game,
  setGame,
  records,
  onFinish,
  onSetup,
}: {
  game: BotGame
  setGame: (g: Game) => void
  records: Attempt[]
  onFinish: (r: Attempt) => void
  onSetup: () => void
}) {
  const [notice, setNotice] = useState('')
  const playing = game.status === 'playing'

  const finish = (patch: Partial<BotGame>, solvedIn: number | null) => {
    const endedAt = Date.now()
    setGame({ ...game, ...patch, endedAt })
    onFinish({ solvedIn, seconds: Math.round((endedAt - game.startedAt) / 1000) })
  }

  const submit = () => {
    if (game.input.length < CELLS) {
      setNotice(`${CELLS}칸을 모두 채워 주세요.`)
      return
    }
    const row = { guess: game.input, marks: markGuess(game.answer, game.input) }
    const rows = [...game.rows, row]
    if (isSolved(row.marks)) finish({ rows, input: '', status: 'won' }, rows.length)
    else if (rows.length >= MAX_GUESSES) finish({ rows, input: '', status: 'lost' }, null)
    else setGame({ ...game, rows, input: '' })
  }

  const onKey = (key: string) => {
    if (!playing) return
    setNotice('')
    if (key === 'Enter') submit()
    else setGame({ ...game, input: typeKey(game.input, key) })
  }
  useKeyboard(playing, onKey)

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-4 flex items-center justify-between text-sm">
          <p className="font-medium">
            <span className="eyebrow mr-2">Guess</span>
            {Math.min(game.rows.length + (playing ? 1 : 0), MAX_GUESSES)} / {MAX_GUESSES}
          </p>
          <p className="text-ink-soft">{game.name}</p>
        </div>
        <Grid rows={game.rows} input={playing ? game.input : null} fill />
        <p className="mt-3 min-h-5 text-center text-sm text-red-600" role="status">
          {notice}
        </p>
        {playing && <Keypad marks={keyMarks(game.rows)} onKey={onKey} />}
      </div>

      <aside className="card p-6">
        {playing ? (
          <>
            <p className="eyebrow">Hidden equation</p>
            <h3 className="display mt-2 text-lg">봇이 숨긴 등식을 맞혀 보세요</h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              아무 숫자·기호나 9칸을 채워 내면 칸마다 신호가 켜집니다. 계산이 맞지 않아도 낼 수 있어요.
            </p>
            <Legend />
            <button
              className="btn btn-outline mt-6 w-full"
              onClick={() => finish({ status: 'gaveup', input: '' }, null)}
            >
              포기하고 정답 보기
            </button>
          </>
        ) : (
          <BotResult game={game} />
        )}

        {!playing && (
          <div className="mt-6 grid gap-2">
            <button className="btn btn-primary w-full" onClick={() => setGame(newGame({ mode: 'bot', name: game.name }))}>
              새 등식 맞히기
            </button>
            <button className="btn btn-outline w-full" onClick={onSetup}>
              처음으로
            </button>
          </div>
        )}

        {records.length > 0 && (
          <div className="mt-6 border-t border-line pt-4">
            <p className="text-xs font-medium text-ink-muted">이번 기록</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {records.map((r, i) => (
                <li
                  key={i}
                  className={`rounded-full px-2.5 py-1 text-xs tabular-nums ${
                    r.solvedIn ? 'bg-brand-100 text-brand-700' : 'bg-cream-200 text-ink-muted'
                  }`}
                >
                  {r.solvedIn ? `${r.solvedIn}번` : '실패'}
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  )
}

function BotResult({ game }: { game: BotGame }) {
  const seconds = Math.round(((game.endedAt ?? game.startedAt) - game.startedAt) / 1000)
  const time = seconds >= 60 ? `${Math.floor(seconds / 60)}분 ${seconds % 60}초` : `${seconds}초`
  return (
    <>
      <p className="eyebrow">{game.status === 'won' ? 'Solved' : 'Answer'}</p>
      <h3 className="display mt-2 text-xl">
        {game.status === 'won'
          ? `${game.rows.length}번 만에 맞혔어요!`
          : game.status === 'lost'
            ? `${MAX_GUESSES}번 안에 못 맞혔어요`
            : '정답을 공개합니다'}
      </h3>
      <div className="mt-5">
        <EquationTiles text={game.answer} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl bg-brand-50 p-3">
          <dt className="text-xs text-ink-muted">제출</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-brand-700">{game.rows.length}번</dd>
        </div>
        <div className="rounded-xl bg-brand-50 p-3">
          <dt className="text-xs text-ink-muted">걸린 시간</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-brand-700">{time}</dd>
        </div>
      </dl>
    </>
  )
}

// ── 둘이서 · 한 기기 ───────────────────────────────────────

function LocalView({ game, setGame, onSetup }: { game: LocalGame; setGame: (g: Game) => void; onSetup: () => void }) {
  const [notice, setNotice] = useState('')
  const [viewing, setViewing] = useState<Player | null>(null)
  const name = (p: Player) => game.names[p]
  const update = (patch: Partial<LocalGame>) => setGame({ ...game, ...patch })
  const typing = game.phase === 'write' || game.phase === 'play'

  const confirmSecret = () => {
    const check = checkEquation(game.input)
    if (!check.ok) {
      setNotice(check.reason)
      return
    }
    const secrets: [string, string] = [...game.secrets]
    secrets[game.active] = game.input
    if (game.active === 0) update({ secrets, input: '', active: 1, phase: 'pass-write' })
    else update({ secrets, input: '', active: 0, phase: 'pass-play' })
  }

  const submitGuess = () => {
    if (game.input.length < CELLS) {
      setNotice(`${CELLS}칸을 모두 채워 주세요.`)
      return
    }
    const pending: LocalGame['pending'] = [...game.pending]
    pending[game.active] = game.input
    if (pending[other(game.active)] === null) {
      setViewing(null)
      update({ pending, input: '', active: other(game.active) })
      return
    }
    // 두 사람 다 냈다: 함께 공개
    const rows: LocalGame['rows'] = [[...game.rows[0]], [...game.rows[1]]]
    const solved = ([0, 1] as Player[]).map((p) => {
      const guess = pending[p]!
      const marks = markGuess(game.secrets[other(p)], guess)
      rows[p].push({ guess, marks })
      return isSolved(marks)
    })
    const base = { rows, pending: [null, null] as LocalGame['pending'], input: '' }
    setViewing(null)
    if (solved[0] && solved[1]) update({ ...base, phase: 'over', winner: 'draw' })
    else if (solved[0] || solved[1]) update({ ...base, phase: 'over', winner: solved[0] ? 0 : 1 })
    else if (game.turn >= MAX_GUESSES) update({ ...base, phase: 'over', winner: 'draw' })
    else update({ ...base, turn: game.turn + 1, active: 0 })
  }

  const onKey = (key: string) => {
    if (!typing) return
    setNotice('')
    if (key === 'Enter') {
      if (game.phase === 'write') confirmSecret()
      else submitGuess()
    } else update({ input: typeKey(game.input, key) })
  }
  useKeyboard(typing, onKey)

  if (game.phase === 'pass-write') {
    return (
      <PassScreen
        eyebrow="Secret equation"
        title={`${name(game.active)} 님 차례예요`}
        onReady={() => update({ phase: 'write' })}
        button={`제가 ${name(game.active)}입니다 · 등식 적기`}
      >
        기기를 {name(game.active)} 님에게 넘겨 주세요.
        <br />
        {name(other(game.active))} 님은 화면을 보지 않습니다.
      </PassScreen>
    )
  }

  if (game.phase === 'pass-play') {
    return (
      <PassScreen
        eyebrow="Ready"
        title="두 등식이 모두 숨겨졌어요"
        onReady={() => update({ phase: 'play' })}
        button="추측 시작"
      >
        이제 두 사람이 함께 화면을 봐도 됩니다.
        <br />
        매 턴 {name(0)} 님, {name(1)} 님 순서로 하나씩 냅니다.
      </PassScreen>
    )
  }

  if (game.phase === 'write') {
    const check = game.input.length === CELLS ? checkEquation(game.input) : null
    return (
      <div className="card mx-auto max-w-md p-6 sm:p-8">
        <p className="eyebrow">Secret equation</p>
        <h2 className="display mt-2 text-xl">{name(game.active)} 님, 등식을 몰래 적어 주세요</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {name(other(game.active))} 님이 맞힐 9칸짜리 등식입니다. = 는 하나, 계산이 맞아야 해요.
        </p>
        <div className="mt-6">
          <Grid rows={[]} input={game.input} />
        </div>
        <p className={`mt-3 min-h-5 text-center text-sm ${check?.ok ? 'text-brand-600' : 'text-red-600'}`} role="status">
          {notice || (check ? (check.ok ? '맞는 등식이에요.' : check.reason) : '')}
        </p>
        <Keypad marks={{}} onKey={onKey} enterLabel="확정" />
        <button
          className="btn btn-outline mt-4 w-full"
          onClick={() => {
            setNotice('')
            update({ input: generateEquation() })
          }}
        >
          무작위 등식으로 채우기
        </button>
      </div>
    )
  }

  // play · over
  const over = game.phase === 'over'
  // 휴대폰에서 보일 판: 고른 판 → 끝났으면 이긴 사람(무승부면 첫 사람) → 지금 추측하는 사람
  const shown: Player = viewing ?? (over ? (game.winner === 1 ? 1 : 0) : game.active)
  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div>
        <div className="mb-4 flex items-center justify-between text-sm">
          <p className="font-medium">
            <span className="eyebrow mr-2">Turn</span>
            {game.turn} / {MAX_GUESSES}
          </p>
          {!over && <p className="text-ink-soft">{name(game.active)} 님 차례</p>}
        </div>

        {/* 휴대폰: 판 하나씩, 탭으로 바꿔 본다 */}
        <div role="tablist" aria-label="누구의 판" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-brand-50 p-1 sm:hidden">
          {([0, 1] as Player[]).map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={shown === p}
              onClick={() => setViewing(p)}
              className={`rounded-full py-2 text-sm transition ${
                shown === p ? 'bg-white font-medium text-brand-700 shadow-[var(--shadow-soft)]' : 'text-ink-muted'
              }`}
            >
              {name(p)}
            </button>
          ))}
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {([0, 1] as Player[]).map((p) => (
            <section key={p} className={shown === p ? '' : 'hidden sm:block'}>
              <h3 className="mb-2 flex items-center gap-2 text-sm">
                <span className="font-medium">{name(p)}</span>
                <span className="text-xs text-ink-muted">→ {name(other(p))} 님의 등식</span>
                {game.winner === p && (
                  <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] text-white">정답</span>
                )}
              </h3>
              <Grid
                rows={game.rows[p]}
                input={!over && game.active === p ? game.input : null}
                pending={game.pending[p] !== null}
              />
            </section>
          ))}
        </div>

        <p className="mt-3 min-h-5 text-center text-sm text-red-600" role="status">
          {notice}
        </p>
        {!over && (
          <div className="mx-auto max-w-md">
            <Keypad marks={keyMarks(game.rows[game.active])} onKey={onKey} />
          </div>
        )}
      </div>

      <aside className="card p-6">
        {over ? (
          <>
            <p className="eyebrow">Game over</p>
            <h3 className="display mt-2 text-xl">
              {game.winner === 'draw' ? '무승부' : `${name(game.winner as Player)} 님 승리!`}
            </h3>
            <p className="mt-2 text-sm text-ink-muted">
              {game.winner === 'draw'
                ? game.rows[0].length > 0 && isSolved(game.rows[0][game.rows[0].length - 1].marks)
                  ? '같은 턴에 둘 다 맞혔어요.'
                  : `${MAX_GUESSES}턴 안에 아무도 맞히지 못했어요.`
                : `${game.turn}턴 만에 맞혔어요.`}
            </p>
            <div className="mt-6 grid gap-4">
              {([0, 1] as Player[]).map((p) => (
                <div key={p}>
                  <p className="mb-2 text-xs text-ink-muted">{name(p)} 님이 숨긴 등식</p>
                  <EquationTiles text={game.secrets[p]} />
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-2">
              <button className="btn btn-primary w-full" onClick={() => setGame(newGame({ mode: 'local', names: game.names }))}>
                같은 사람끼리 다시
              </button>
              <button className="btn btn-outline w-full" onClick={onSetup}>
                이름 바꾸기
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">Turn {game.turn}</p>
            <h3 className="display mt-2 text-lg">{name(game.active)} 님, 추측을 내세요</h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              {name(other(game.active))} 님의 등식을 맞힐 9칸을 채우세요. 두 사람이 다 내면 신호가 함께 켜집니다.
            </p>
            <ul className="mt-4 grid gap-1 text-sm">
              {([0, 1] as Player[]).map((p) => (
                <li key={p} className="flex justify-between">
                  <span>{name(p)}</span>
                  <span className="text-ink-muted">
                    {game.pending[p] !== null ? '제출 완료' : game.active === p ? '입력 중' : '대기'}
                  </span>
                </li>
              ))}
            </ul>
            <Legend />
            <p className="mt-4 text-xs leading-relaxed text-ink-muted">
              같은 턴에 둘 다 맞히거나 {MAX_GUESSES}턴 안에 아무도 못 맞히면 무승부입니다.
            </p>
          </>
        )}
      </aside>
    </div>
  )
}

// ── 시작 화면 ──────────────────────────────────────────────

const inputClass =
  'rounded-lg border border-line bg-cream-50 px-4 py-3 text-sm outline-none focus:border-brand-500'

function Setup({ onStart }: { onStart: (config: Config) => void }) {
  const [mode, setMode] = useState<Config['mode']>('bot')
  const [a, setA] = useState('')
  const [b, setB] = useState('')

  const start = () => {
    const first = a.trim() || (mode === 'bot' ? '나' : '플레이어 1')
    onStart(mode === 'bot' ? { mode, name: first } : { mode, names: [first, b.trim() || '플레이어 2'] })
  }

  return (
    <div className="card mx-auto max-w-md p-8">
      <div role="tablist" aria-label="게임 방식" className="grid grid-cols-2 gap-1 rounded-full bg-brand-50 p-1">
        {(
          [
            ['bot', '혼자 · 봇 출제'],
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
          ? `봇이 9칸짜리 등식을 숨깁니다. ${MAX_GUESSES}번 안에 맞혀 보세요.`
          : '각자 등식을 몰래 적고 상대 것을 먼저 맞히면 이깁니다. 적을 때는 기기를 넘겨 서로 못 보게 합니다.'}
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
        {mode === 'bot' ? '시작' : '등식 적으러 가기'}
      </button>
    </div>
  )
}

// ── 기기 넘기기 ────────────────────────────────────────────

function PassScreen({
  eyebrow,
  title,
  button,
  onReady,
  children,
}: {
  eyebrow: string
  title: string
  button: string
  onReady: () => void
  children: ReactNode
}) {
  return (
    <div className="mx-auto max-w-md rounded-[var(--radius-card)] bg-brand-800 px-8 py-16 text-center text-white shadow-[var(--shadow-card)]">
      <p className="eyebrow eyebrow-on-dark">{eyebrow}</p>
      <h2 className="display mt-3 text-2xl">{title}</h2>
      <p className="mt-4 text-sm leading-relaxed text-brand-100">{children}</p>
      <button className="btn btn-ghost-light mt-10" onClick={onReady}>
        {button}
      </button>
    </div>
  )
}

// ── 칸과 키패드 ────────────────────────────────────────────

const MARK_CLASS: Record<Mark, string> = {
  g: 'border-emerald-600 bg-emerald-600 text-white',
  y: 'border-amber-400 bg-amber-400 text-ink',
  r: 'border-rose-500 bg-rose-500 text-white',
}
const MARK_NAME: Record<Mark, string> = { g: '초록', y: '노랑', r: '빨강' }

function Tile({ ch, mark, hidden }: { ch: string; mark?: Mark; hidden?: boolean }) {
  const base =
    'flex aspect-square items-center justify-center rounded-md border-2 text-[clamp(14px,4.2vw,22px)] font-semibold tabular-nums'
  if (hidden) return <span className={`${base} border-brand-300 bg-brand-100 text-brand-600`}>•</span>
  if (mark) {
    return (
      <span className={`${base} ${MARK_CLASS[mark]}`} aria-label={`${glyph(ch)} ${MARK_NAME[mark]}`}>
        {glyph(ch)}
      </span>
    )
  }
  return (
    <span className={`${base} ${ch ? 'border-ink-muted bg-white text-ink' : 'border-line bg-white'}`}>{glyph(ch)}</span>
  )
}

function TileRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-9 gap-1">{children}</div>
}

/**
 * 지난 추측 + 입력 줄. fill 이면 남은 줄을 빈칸으로 채워 10줄을 다 보여 준다.
 * pending 이면 입력 줄 자리에 '공개 대기' 줄을 보인다.
 */
function Grid({ rows, input, fill, pending }: { rows: Row[]; input: string | null; fill?: boolean; pending?: boolean }) {
  const used = rows.length + (input !== null || pending ? 1 : 0)
  const blanks = fill ? Math.max(0, MAX_GUESSES - used) : 0
  return (
    <div className="grid gap-1">
      {rows.map((row, i) => (
        <TileRow key={i}>
          {[...row.guess].map((ch, k) => (
            <Tile key={k} ch={ch} mark={row.marks[k]} />
          ))}
        </TileRow>
      ))}
      {pending && (
        <TileRow>
          {Array.from({ length: CELLS }, (_, k) => (
            <Tile key={k} ch="" hidden />
          ))}
        </TileRow>
      )}
      {input !== null && !pending && (
        <TileRow>
          {Array.from({ length: CELLS }, (_, k) => (
            <Tile key={k} ch={input[k] ?? ''} />
          ))}
        </TileRow>
      )}
      {Array.from({ length: blanks }, (_, i) => (
        <TileRow key={`b${i}`}>
          {Array.from({ length: CELLS }, (_, k) => (
            <span key={k} className="aspect-square rounded-md border border-dashed border-line" />
          ))}
        </TileRow>
      ))}
      {!fill && rows.length === 0 && input === null && !pending && (
        <p className="py-4 text-center text-xs text-ink-muted">아직 낸 추측이 없어요.</p>
      )}
    </div>
  )
}

function EquationTiles({ text }: { text: string }) {
  return (
    <TileRow>
      {[...text].map((ch, k) => (
        <Tile key={k} ch={ch} mark="g" />
      ))}
    </TileRow>
  )
}

const KEY_ROWS = ['1234567890', '+-*/^=']

function Keypad({
  marks,
  onKey,
  enterLabel = '제출',
}: {
  marks: Record<string, Mark>
  onKey: (key: string) => void
  enterLabel?: string
}) {
  const keyClass = (ch: string) => {
    const m = marks[ch]
    return m ? MARK_CLASS[m] : 'border-line bg-white text-ink hover:border-brand-600'
  }
  const btn = 'flex h-11 items-center justify-center rounded-lg border text-base font-semibold transition active:scale-95'
  return (
    <div className="mt-2 grid gap-1.5" aria-label="키패드">
      <div className="grid grid-cols-10 gap-1">
        {[...KEY_ROWS[0]].map((ch) => (
          <button key={ch} type="button" className={`${btn} ${keyClass(ch)}`} onClick={() => onKey(ch)}>
            {ch}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-10 gap-1">
        {[...KEY_ROWS[1]].map((ch) => (
          <button
            key={ch}
            type="button"
            aria-label={ch === '^' ? '거듭제곱' : glyph(ch)}
            className={`${btn} ${keyClass(ch)}`}
            onClick={() => onKey(ch)}
          >
            {glyph(ch)}
          </button>
        ))}
        <button
          type="button"
          aria-label="지우기"
          className={`${btn} col-span-1 border-line bg-cream-200 text-ink`}
          onClick={() => onKey('Backspace')}
        >
          ⌫
        </button>
        <button
          type="button"
          className={`${btn} col-span-3 border-brand-600 bg-brand-600 text-sm text-white hover:bg-brand-700`}
          onClick={() => onKey('Enter')}
        >
          {enterLabel}
        </button>
      </div>
    </div>
  )
}

function Legend() {
  return (
    <ul className="mt-5 grid gap-2 text-xs text-ink-soft">
      {(
        [
          ['g', '그 자리에 그 글자'],
          ['y', '등식에 있지만 다른 자리'],
          ['r', '등식에 없거나, 있는 개수보다 많이 씀'],
        ] as const
      ).map(([m, text]) => (
        <li key={m} className="flex items-center gap-2">
          <span className={`size-4 shrink-0 rounded ${MARK_CLASS[m]}`} />
          {text}
        </li>
      ))}
    </ul>
  )
}
