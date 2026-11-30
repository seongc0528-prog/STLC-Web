/**
 * 입찰 오목 — 규칙만 담은 순수 로직. 화면은 src/app/community/fellowship/bid-omok/BidOmokGame.tsx.
 *
 * 규칙 요약
 * - 13×13 판, 흑·백은 무작위. 1라운드 선택자는 흑, 이후 번갈아.
 * - 라운드마다 각자 10점 + 지난 라운드에 남긴 점수의 절반(내림).
 * - 선택자가 한 줄로 붙은 빈칸 3개를 고르면, 두 사람이 칸마다 1점 이상을 몰래 건다.
 * - 칸마다 더 많이 건 쪽이 돌을 놓는다. 같으면 선택자가 아닌 쪽. 건 점수는 양쪽 다 사라진다.
 * - 정확히 5목(6목 이상은 무효)을 먼저 만들면 승리. 둘 다면 5목 줄이 많은 쪽,
 *   그래도 같으면 선택자가 아닌 쪽. 붙은 빈칸 3개가 더 없으면 무승부.
 */

export const SIZE = 13
export const ROUND_POINTS = 10
export const CELLS_PER_ROUND = 3

/** 0 = 흑, 1 = 백. 판 위 값은 0(빈칸) / 1(흑) / 2(백) 이라 player + 1 로 쓴다. */
export type Player = 0 | 1
export type Cell = 0 | 1 | 2

const DIRECTIONS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]

export const rowOf = (i: number) => Math.floor(i / SIZE)
export const colOf = (i: number) => i % SIZE
const at = (r: number, c: number) =>
  r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : -1

export const emptyBoard = (): Cell[] => Array(SIZE * SIZE).fill(0)

/** 고른 칸들을 (행, 열) 순으로 정렬하면 어느 방향이든 a → b → c 가 같은 간격으로 이어진다. */
export function isValidTriple(board: Cell[], cells: number[]): boolean {
  if (cells.length !== CELLS_PER_ROUND) return false
  if (new Set(cells).size !== CELLS_PER_ROUND) return false
  if (cells.some((i) => board[i] !== 0)) return false
  const [a, b, c] = [...cells].sort((x, y) => x - y)
  return DIRECTIONS.some(
    ([dr, dc]) =>
      at(rowOf(a) + dr, colOf(a) + dc) === b && at(rowOf(b) + dr, colOf(b) + dc) === c,
  )
}

/** 붙은 빈칸 3개가 한 군데라도 남아 있는지. 없으면 무승부. */
export function hasFreeTriple(board: Cell[]): boolean {
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0) continue
    for (const [dr, dc] of DIRECTIONS) {
      const b = at(rowOf(i) + dr, colOf(i) + dc)
      const c = at(rowOf(i) + 2 * dr, colOf(i) + 2 * dc)
      if (b >= 0 && c >= 0 && board[b] === 0 && board[c] === 0) return true
    }
  }
  return false
}

/** 정확히 다섯 개로 끊긴 줄들. 6목 이상은 세지 않는다. */
export function exactFives(board: Cell[], player: Player): number[][] {
  const stone = (player + 1) as Cell
  const lines: number[][] = []
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== stone) continue
    for (const [dr, dc] of DIRECTIONS) {
      // 줄의 첫 돌에서만 센다
      if (board[at(rowOf(i) - dr, colOf(i) - dc)] === stone) continue
      const run = [i]
      let r = rowOf(i) + dr
      let c = colOf(i) + dc
      while (at(r, c) >= 0 && board[at(r, c)] === stone) {
        run.push(at(r, c))
        r += dr
        c += dc
      }
      if (run.length === 5) lines.push(run)
    }
  }
  return lines
}

export function validBids(bids: number[], budget: number): boolean {
  return (
    bids.length === CELLS_PER_ROUND &&
    bids.every((b) => Number.isInteger(b) && b >= 1) &&
    bids.reduce((s, b) => s + b, 0) <= budget
  )
}

/** 다음 라운드에 쓸 점수: 기본 10점 + 남긴 점수의 절반(내림). */
export const nextBudget = (budget: number, spent: number) =>
  ROUND_POINTS + Math.floor((budget - spent) / 2)

export type RoundResult = {
  board: Cell[]
  /** 칸마다 돌을 가져간 사람 (cells 순서와 같다) */
  takers: Player[]
  budgets: [number, number]
  /** 승자, 무승부, 또는 계속 */
  outcome: { kind: 'win'; winner: Player; lines: number[][] } | { kind: 'draw' } | { kind: 'continue' }
}

export function resolveRound(
  board: Cell[],
  cells: number[],
  bids: [number[], number[]],
  budgets: [number, number],
  chooser: Player,
): RoundResult {
  const other = (1 - chooser) as Player
  const next = [...board]
  const takers = cells.map((cell, k) => {
    const [b0, b1] = [bids[0][k], bids[1][k]]
    const taker: Player = b0 === b1 ? other : b0 > b1 ? 0 : 1
    next[cell] = (taker + 1) as Cell
    return taker
  })

  const spent = (p: Player) => bids[p].reduce((s, b) => s + b, 0)
  const newBudgets: [number, number] = [
    nextBudget(budgets[0], spent(0)),
    nextBudget(budgets[1], spent(1)),
  ]

  const fives = [exactFives(next, 0), exactFives(next, 1)]
  let outcome: RoundResult['outcome'] = { kind: 'continue' }
  if (fives[0].length || fives[1].length) {
    const winner: Player =
      fives[0].length === fives[1].length ? other : fives[0].length > fives[1].length ? 0 : 1
    outcome = { kind: 'win', winner, lines: fives[winner] }
  } else if (!hasFreeTriple(next)) {
    outcome = { kind: 'draw' }
  }

  return { board: next, takers, budgets: newBudgets, outcome }
}
