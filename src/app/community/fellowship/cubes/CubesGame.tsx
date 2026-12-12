'use client'

import { useEffect, useState } from 'react'
import {
  LOCKOUT_MS,
  ROUNDS,
  countCubes,
  generateStructure,
  layerCounts,
  type Structure,
} from '@/lib/cubes'
import { CubeViewer } from './CubeViewer'

/**
 * 혼자 · 방송 규칙.
 * 다섯 문제를 차례로 푼다. 구조물은 자동으로만 돌고, 언제든 답을 낼 수 있다.
 * 틀리면 20초 동안 답을 낼 수 없다. 문제마다 걸린 시간을 재고, 끝나면 모두 더해 보여 준다.
 * 포기하면 정답을 보고 다음 문제로 넘어간다(그 문제는 실패, 시간은 포기한 때까지).
 */

type RoundResult = { cubes: number; ms: number; wrong: number; solved: boolean }

type Game = {
  phase: 'playing' | 'between' | 'done'
  round: number
  structures: Structure[]
  /** 지금 문제를 보여 주기 시작한 때 */
  startedAt: number
  lockedUntil: number
  wrong: number
  input: string
  /** 방금 틀린 답(잠김 안내에 쓴다) */
  lastWrong: number | null
  results: RoundResult[]
}

type Attempt = { solved: number; ms: number }

const MAX_DIGITS = 3

function newGame(): Game {
  return {
    phase: 'playing',
    round: 0,
    structures: ROUNDS.map(generateStructure),
    startedAt: Date.now(),
    lockedUntil: 0,
    wrong: 0,
    input: '',
    lastWrong: null,
    results: [],
  }
}

function formatTime(ms: number): string {
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)}초`
  const m = Math.floor(s / 60)
  return `${m}분 ${(s - m * 60).toFixed(1).padStart(4, '0')}초`
}

export function CubesGame() {
  const [game, setGame] = useState<Game | null>(null)
  const [records, setRecords] = useState<Attempt[]>([])
  const [now, setNow] = useState(0)

  const playing = game?.phase === 'playing'

  // 시계와 잠김 카운트다운. 첫 0.1초는 지난 값이라 경과 시간을 0 아래로 내리지 않게 계산한다
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(id)
  }, [playing])

  const locked = !!game && playing && now < game.lockedUntil

  const endRound = (g: Game, solved: boolean): Game => {
    const result: RoundResult = {
      cubes: countCubes(g.structures[g.round]),
      ms: Date.now() - g.startedAt,
      wrong: g.wrong,
      solved,
    }
    return { ...g, phase: 'between', input: '', results: [...g.results, result] }
  }

  const submit = () => {
    if (!game || !playing || locked || !game.input) return
    const guess = Number(game.input)
    if (guess === countCubes(game.structures[game.round])) {
      setGame(endRound(game, true))
    } else {
      const t = Date.now()
      setNow(t)
      setGame({ ...game, input: '', wrong: game.wrong + 1, lastWrong: guess, lockedUntil: t + LOCKOUT_MS })
    }
  }

  const onKey = (key: string) => {
    if (!game || !playing) return
    if (key === 'Enter') return submit()
    if (key === 'Backspace') return setGame({ ...game, input: game.input.slice(0, -1) })
    if (locked || game.input.length >= MAX_DIGITS) return
    if (key === '0' && !game.input) return
    setGame({ ...game, input: game.input + key })
  }

  const next = () => {
    if (!game) return
    if (game.round + 1 < ROUNDS.length) {
      setGame({
        ...game,
        phase: 'playing',
        round: game.round + 1,
        startedAt: Date.now(),
        lockedUntil: 0,
        wrong: 0,
        lastWrong: null,
      })
      return
    }
    const ms = game.results.reduce((a, r) => a + r.ms, 0)
    setRecords((rs) => [...rs, { solved: game.results.filter((r) => r.solved).length, ms }])
    setGame({ ...game, phase: 'done' })
  }

  useKeyboard(playing, onKey)

  if (!game) return <Intro onStart={() => setGame(newGame())} />
  if (game.phase === 'done') {
    return <Summary game={game} records={records} onRestart={() => setGame(newGame())} />
  }

  const structure = game.structures[game.round]
  const result = game.phase === 'between' ? game.results[game.round] : null
  const elapsed = result ? result.ms : Math.max(0, now - game.startedAt)
  const lockLeft = Math.ceil((game.lockedUntil - now) / 1000)

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      {/* 데스크톱에서 뷰어가 화면 밖으로 넘지 않도록 폭을 화면 높이의 60%로 묶는다 */}
      <div className="mx-auto w-full max-w-[60vh]">
        <div className="mb-4 flex items-center justify-between text-sm">
          <p className="font-medium">
            <span className="eyebrow mr-2">Round</span>
            {game.round + 1} / {ROUNDS.length}
          </p>
          <p className="font-semibold tabular-nums text-brand-700">{formatTime(elapsed)}</p>
        </div>
        <div className="card aspect-square overflow-hidden bg-brand-50">
          <CubeViewer structure={structure} revealed={!!result} />
        </div>
        <RoundDots results={game.results} current={game.round} />
      </div>

      <aside className="card p-6">
        {result ? (
          <RoundReveal result={result} structure={structure} last={game.round + 1 === ROUNDS.length} onNext={next} />
        ) : (
          <>
            <p className="eyebrow">Count the cubes</p>
            <h3 className="display mt-2 text-lg">큐브는 모두 몇 개일까요?</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              보이지 않는 큐브까지 셉니다. 큐브는 공중에 뜨지 않아요.
            </p>

            <div
              className={`mt-5 flex h-16 items-center justify-center rounded-xl border text-3xl font-semibold tabular-nums ${
                locked ? 'border-red-200 bg-red-50 text-red-400' : 'border-line bg-cream-50 text-ink'
              }`}
              aria-live="polite"
            >
              {locked ? `${lockLeft}초` : game.input || <span className="text-ink-muted/40">?</span>}
            </div>
            <p className="mt-2 min-h-5 text-center text-sm text-red-600" role="status">
              {locked && game.lastWrong !== null ? `${game.lastWrong}개는 틀렸어요. 잠시 기다려 주세요.` : ''}
            </p>

            <Keypad disabled={locked} canSubmit={!!game.input} onKey={onKey} />

            <button className="btn btn-outline mt-6 w-full" onClick={() => setGame(endRound(game, false))}>
              포기하고 정답 보기
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

/** 실제 키보드: 숫자, Backspace, Enter */
function useKeyboard(enabled: boolean, onKey: (key: string) => void) {
  useEffect(() => {
    if (!enabled) return
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.key === 'Enter' || e.key === 'Backspace' || /^[0-9]$/.test(e.key)) {
        // 버튼에 초점이 있을 때 Enter 가 그 버튼도 누르지 않게
        e.preventDefault()
        onKey(e.key)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [enabled, onKey])
}

function Keypad({ disabled, canSubmit, onKey }: { disabled: boolean; canSubmit: boolean; onKey: (key: string) => void }) {
  const key = 'h-12 rounded-xl text-lg font-medium transition disabled:opacity-40'
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} className={`${key} bg-brand-50 text-ink hover:bg-brand-100`} disabled={disabled} onClick={() => onKey(d)}>
          {d}
        </button>
      ))}
      <button
        className={`${key} bg-cream-200 text-sm text-ink-muted hover:bg-brand-100`}
        disabled={disabled}
        onClick={() => onKey('Backspace')}
        aria-label="지우기"
      >
        지우기
      </button>
      <button className={`${key} bg-brand-50 text-ink hover:bg-brand-100`} disabled={disabled} onClick={() => onKey('0')}>
        0
      </button>
      <button
        className={`${key} bg-brand-500 text-sm text-white hover:bg-brand-600`}
        disabled={disabled || !canSubmit}
        onClick={() => onKey('Enter')}
      >
        제출
      </button>
    </div>
  )
}

function RoundDots({ results, current }: { results: RoundResult[]; current: number }) {
  return (
    <ol className="mt-4 flex justify-center gap-2" aria-label="문제 진행">
      {ROUNDS.map((_, i) => {
        const r = results[i]
        const cls = r
          ? r.solved
            ? 'bg-brand-500'
            : 'bg-red-400'
          : i === current
            ? 'bg-white ring-2 ring-brand-500'
            : 'bg-brand-200'
        return <li key={i} className={`h-2.5 w-2.5 rounded-full ${cls}`} />
      })}
    </ol>
  )
}

function RoundReveal({
  result,
  structure,
  last,
  onNext,
}: {
  result: RoundResult
  structure: Structure
  last: boolean
  onNext: () => void
}) {
  const layers = layerCounts(structure)
  return (
    <>
      <p className="eyebrow">{result.solved ? 'Correct' : 'Answer'}</p>
      <h3 className="display mt-2 text-xl">
        {result.solved ? `정답! ${result.cubes}개` : `정답은 ${result.cubes}개였어요`}
      </h3>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl bg-brand-50 p-3">
          <dt className="text-xs text-ink-muted">걸린 시간</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-brand-700">{formatTime(result.ms)}</dd>
        </div>
        <div className="rounded-xl bg-brand-50 p-3">
          <dt className="text-xs text-ink-muted">오답</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-brand-700">{result.wrong}번</dd>
        </div>
      </dl>
      <p className="mt-5 text-xs font-medium text-ink-muted">층별 개수 (색으로 칠해 보여 드려요)</p>
      <ul className="mt-2 grid gap-1 text-sm">
        {layers
          .map((n, i) => ({ n, i }))
          .reverse()
          .map(({ n, i }) => (
            <li key={i} className="flex justify-between rounded-lg bg-cream-200 px-3 py-1.5 tabular-nums">
              <span className="text-ink-muted">{i + 1}층</span>
              <span className="font-medium">{n}개</span>
            </li>
          ))}
      </ul>
      <button className="btn btn-primary mt-6 w-full" onClick={onNext}>
        {last ? '결과 보기' : '다음 문제'}
      </button>
    </>
  )
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <div className="card mx-auto max-w-md p-8">
      <p className="eyebrow">혼자 · 방송 규칙</p>
      <h2 className="display mt-2 text-xl">돌아가는 구조물의 큐브를 세어 보세요</h2>
      <ul className="mt-4 grid gap-2 text-sm leading-relaxed text-ink-muted">
        <li>· 문제는 {ROUNDS.length}개, 뒤로 갈수록 커집니다.</li>
        <li>· 구조물은 저절로 돌아갑니다. 언제든 답을 낼 수 있어요.</li>
        <li>· 보이지 않는 큐브까지 셉니다. 큐브는 공중에 뜨지 않습니다.</li>
        <li>· 틀리면 {LOCKOUT_MS / 1000}초 동안 답을 낼 수 없습니다.</li>
      </ul>
      <button className="btn btn-primary mt-8 w-full" onClick={onStart}>
        시작
      </button>
    </div>
  )
}

function Summary({ game, records, onRestart }: { game: Game; records: Attempt[]; onRestart: () => void }) {
  const total = game.results.reduce((a, r) => a + r.ms, 0)
  const solved = game.results.filter((r) => r.solved).length
  return (
    <div className="card mx-auto max-w-lg p-8">
      <p className="eyebrow">Result</p>
      <h2 className="display mt-2 text-xl">
        {solved === ROUNDS.length ? '다섯 문제를 모두 맞혔어요!' : `${ROUNDS.length}문제 중 ${solved}문제를 맞혔어요`}
      </h2>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-brand-700">{formatTime(total)}</p>

      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-ink-muted">
            <th className="py-2 text-left font-medium">문제</th>
            <th className="py-2 text-right font-medium">큐브</th>
            <th className="py-2 text-right font-medium">오답</th>
            <th className="py-2 text-right font-medium">시간</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {game.results.map((r, i) => (
            <tr key={i} className="border-b border-line/60">
              <td className="py-2">{i + 1}</td>
              <td className="py-2 text-right">{r.cubes}개</td>
              <td className="py-2 text-right">{r.wrong}번</td>
              <td className={`py-2 text-right ${r.solved ? '' : 'text-red-600'}`}>
                {r.solved ? formatTime(r.ms) : '포기'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {records.length > 1 && (
        <div className="mt-6 border-t border-line pt-4">
          <p className="text-xs font-medium text-ink-muted">이번 기록</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {records.map((r, i) => (
              <li key={i} className="rounded-full bg-brand-100 px-2.5 py-1 text-xs tabular-nums text-brand-700">
                {r.solved}/{ROUNDS.length} · {formatTime(r.ms)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <button className="btn btn-primary mt-8 w-full" onClick={onRestart}>
        다시 하기
      </button>
    </div>
  )
}
