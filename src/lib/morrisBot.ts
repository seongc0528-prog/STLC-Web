import {
  MILLS,
  NEIGHBORS,
  applyMove,
  countOn,
  legalMoves,
  other,
  outcome,
  stoneOf,
  type Move,
  type Player,
  type State,
} from './morris'

/**
 * 나인 멘스 모리스 봇. 난이도는 '쉬움' 하나.
 *
 * 내 수와 상대의 응수까지 2수만 읽는다(알파베타 없이도 충분히 빠르다).
 * 그래서 바로 생기는 밀은 거의 놓치지 않고, 상대의 다음 밀도 대개 막는다.
 * 대신 그보다 먼 덫(두 줄을 동시에 노리는 수, 가두기)은 못 본다.
 * 거기에 더해 최선에 가까운 수 중 무작위로 고르고, 가끔은 아무 수나 둔다.
 */

export type BotOptions = {
  /** 읽는 깊이(수) */
  depth: number
  /** 최선과 이만큼 차이 나는 수까지 후보로 본다 */
  slack: number
  /** 이 확률로 후보를 무시하고 아무 수나 둔다 */
  blunder: number
}

export const EASY: BotOptions = { depth: 2, slack: 6, blunder: 0.12 }

const WIN = 100_000

/** p 쪽에서 본 판 점수 */
export function evaluate(s: State, p: Player): number {
  const me = stoneOf(p)
  const op = stoneOf(other(p))
  let score = 0

  // 말 수(손 + 판)
  score += 100 * (s.hand[p] + countOn(s.board, p) - s.hand[other(p)] - countOn(s.board, other(p)))

  // 줄마다: 완성된 밀, 하나만 채우면 되는 두 개
  for (const m of MILLS) {
    let a = 0
    let b = 0
    for (const i of m) {
      if (s.board[i] === me) a++
      else if (s.board[i] === op) b++
    }
    if (a === 3) score += 12
    else if (b === 3) score -= 12
    else if (a === 2 && b === 0) score += 9
    else if (b === 2 && a === 0) score -= 9
  }

  // 옮기기 단계에서 움직일 자리(갇히면 진다)
  for (let i = 0; i < s.board.length; i++) {
    const c = s.board[i]
    if (c === 0) continue
    let free = 0
    for (const j of NEIGHBORS[i]) if (s.board[j] === 0) free++
    score += c === me ? free : -free
  }
  return score
}

/** 차례인 쪽에서 본 점수 */
function negamax(s: State, depth: number, ply: number): number {
  const o = outcome(s)
  if (o.kind === 'win') return o.winner === s.turn ? WIN - ply : -(WIN - ply)
  if (o.kind === 'draw') return 0
  if (depth === 0) return evaluate(s, s.turn)
  let best = -Infinity
  for (const m of legalMoves(s)) {
    const v = -negamax(applyMove(s, m), depth - 1, ply + 1)
    if (v > best) best = v
  }
  return best
}

/** 둘 수를 고른다. 게임이 끝난 상태에서는 부르지 않는다. */
export function chooseMove(s: State, opts: BotOptions = EASY, rng: () => number = Math.random): Move {
  const moves = legalMoves(s)
  if (moves.length === 0) throw new Error('둘 수 있는 수가 없다')
  if (rng() < opts.blunder) return moves[Math.floor(rng() * moves.length)]

  const scored = moves.map((m) => ({ m, v: -negamax(applyMove(s, m), opts.depth - 1, 1) }))
  const best = Math.max(...scored.map((x) => x.v))
  // 이기는 수가 있으면 반드시 둔다
  const slack = best >= WIN - 10 ? 0 : opts.slack
  const pool = scored.filter((x) => x.v >= best - slack)
  return pool[Math.floor(rng() * pool.length)].m
}
