import {
  canPlace,
  nearStone,
  SIZE,
  other,
  shapeAt,
  stoneOf,
  windowScore,
  winningLine,
  type Cell,
  type Player,
  type Rule,
  type State,
} from './omok'

/**
 * 오목 봇. 난이도는 '쉬움' 하나(보통 오목과 블라인드 오목이 같이 쓴다).
 *
 * 1. 바로 이기는 수가 있으면 반드시 둔다.
 * 2. 상대가 바로 이기는 자리가 있으면 막는다.
 * 3. 나머지는 한 수만 보고 패턴 점수로 고른다. 내 공격(열린 4, 4, 열린 3…)과
 *    그 자리에 상대가 두었을 때의 위협을 함께 본다.
 *    여기서 최선에 가까운 수 중 무작위로 고르고, 가끔은 상위 몇 수 중 아무거나 둔다.
 * 봇이 흑이고 보통 오목이면 3·3 금지 자리는 후보에서 뺀다.
 */

export type BotOptions = {
  /** 최선 점수의 이 비율 이상인 수까지 후보로 본다(0~1, 1이면 최선만) */
  keep: number
  /** 이 확률로 3단계에서 상위 blunderPool 수 중 아무거나 둔다 */
  blunder: number
  blunderPool: number
}

export const EASY: BotOptions = { keep: 0.75, blunder: 0.15, blunderPool: 6 }

const CENTER = (SIZE * SIZE - 1) / 2

/** p 가 i 에 두었을 때의 점수(공격 쪽) */
function attackScore(board: Cell[], i: number, p: Player, rule: Rule): number {
  board[i] = stoneOf(p)
  const s = shapeAt(board, i, rule)
  const w = windowScore(board, i, stoneOf(p))
  board[i] = 0
  if (s.five) return 1_000_000
  let v = w
  v += s.openFour * 50_000
  v += s.four * 2_500
  v += s.three * 1_000
  // 겹친 위협: 4·4, 4·3 은 다음 수에 이기고, 3·3 도 거의 그렇다
  if (s.four >= 2 || (s.four >= 1 && s.three >= 1)) v += 30_000
  else if (s.three >= 2) v += 8_000
  return v
}

/** 이미 놓인 돌 주변 2칸 안의 빈칸. 판이 비었으면 가운데. */
function candidates(s: State, rule: Rule): number[] {
  const out: number[] = []
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i] !== 0) continue
    if (!nearStone(s.board, i, 2)) continue
    if (!canPlace(s.board, i, s.turn, rule)) continue
    out.push(i)
  }
  if (out.length === 0) {
    if (s.board[CENTER] === 0) return [CENTER]
    // 주변이 다 막혔으면(거의 없는 일) 둘 수 있는 아무 칸
    for (let i = 0; i < s.board.length; i++) if (canPlace(s.board, i, s.turn, rule)) out.push(i)
  }
  return out
}

const makesFive = (board: Cell[], i: number, p: Player, rule: Rule) => {
  board[i] = stoneOf(p)
  const ok = winningLine(board, i, rule) !== null
  board[i] = 0
  return ok
}

/** 둘 수를 고른다. 게임이 끝난 상태에서는 부르지 않는다. */
export function chooseMove(
  s: State,
  rule: Rule,
  opts: BotOptions = EASY,
  rng: () => number = Math.random,
): number {
  const me = s.turn
  const op = other(me)
  const board = [...s.board]
  const cands = candidates(s, rule)
  if (cands.length === 0) throw new Error('둘 수 있는 수가 없다')

  // 1. 이기는 수
  const win = cands.find((i) => makesFive(board, i, me, rule))
  if (win !== undefined) return win

  // 2. 상대가 바로 이기는 자리 막기(상대가 실제로 둘 수 있는 자리만)
  const threats = cands.filter((i) => canPlace(board, i, op, rule) && makesFive(board, i, op, rule))
  if (threats.length > 0) return threats[Math.floor(rng() * threats.length)]

  // 3. 패턴 점수
  const scored = cands
    .map((i) => {
      const attack = attackScore(board, i, me, rule)
      const defend = canPlace(board, i, op, rule) ? attackScore(board, i, op, rule) : 0
      return { i, v: attack + 0.9 * defend }
    })
    .sort((a, b) => b.v - a.v)

  if (rng() < opts.blunder) {
    const pool = scored.slice(0, opts.blunderPool)
    return pool[Math.floor(rng() * pool.length)].i
  }
  const best = scored[0].v
  const pool = scored.filter((x) => x.v >= best * opts.keep)
  return pool[Math.floor(rng() * pool.length)].i
}
