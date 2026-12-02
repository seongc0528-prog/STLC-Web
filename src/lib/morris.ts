/**
 * 나인 멘스 모리스 규칙. 화면과 분리한 순수 함수.
 *
 * - 판: 사각형 3겹, 점 24개. 좌표는 가로 a~g(왼→오), 세로 1~7(아래→위).
 * - 놓기: 각자 9개를 번갈아 빈 점에 놓는다. 흑이 먼저.
 * - 옮기기: 다 놓으면 선을 따라 이웃한 빈 점으로 한 칸.
 * - 날기: 판 위에 3개만 남은 쪽은 아무 빈 점으로나 옮길 수 있다.
 * - 밀: 한 줄 3개를 새로 만들면 상대 말 1개를 뺀다. 밀 속 말은 못 빼지만,
 *   상대 말이 전부 밀 속에 있으면 아무거나 뺄 수 있다. 밀 두 개를 한꺼번에 만들어도 1개만.
 * - 승리: 상대 말(손+판)이 2개 이하가 되거나, 상대가 둘 수 있는 수가 없으면.
 * - 무승부: 다 놓은 뒤 같은 판(같은 차례)이 세 번 나오거나, 다 놓은 뒤
 *   양쪽 합쳐 QUIET_LIMIT수 동안 아무도 말을 빼지 못하면.
 *
 * 한 수(Move)는 "놓기/옮기기 + (밀이면) 뺄 말"을 한 번에 담는다.
 */

export type Player = 0 | 1 // 0 = 흑, 1 = 백
export type Cell = 0 | 1 | 2 // 0 = 빈 점, 1 = 흑, 2 = 백

export const PIECES = 9
/** 다 놓은 뒤 말을 빼지 못한 채 이만큼(양쪽 합친 수) 지나면 무승부 */
export const QUIET_LIMIT = 40

/** 점 번호 → [가로 0~6, 세로 0~6(아래가 0)]. 위 줄부터 왼→오 순서. */
export const POINTS: readonly [number, number][] = [
  [0, 6], [3, 6], [6, 6],
  [1, 5], [3, 5], [5, 5],
  [2, 4], [3, 4], [4, 4],
  [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3],
  [2, 2], [3, 2], [4, 2],
  [1, 1], [3, 1], [5, 1],
  [0, 0], [3, 0], [6, 0],
]

/** 한 줄 3개가 되는 16줄 */
export const MILLS: readonly number[][] = [
  // 가로
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
  // 세로
  [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23],
]

/** 선으로 바로 이어진 이웃. 줄마다 붙은 두 점이 이웃이다. */
export const NEIGHBORS: readonly number[][] = (() => {
  const n: number[][] = POINTS.map(() => [])
  for (const [a, b, c] of MILLS) {
    n[a].push(b)
    n[b].push(a, c)
    n[c].push(b)
  }
  return n.map((list) => list.sort((x, y) => x - y))
})()

/** 점마다 그 점을 지나는 줄 2개 */
const MILLS_AT: readonly number[][][] = POINTS.map((_, i) => MILLS.filter((m) => m.includes(i)))

export const pointName = (i: number) => `${'abcdefg'[POINTS[i][0]]}${POINTS[i][1] + 1}`

export const stoneOf = (p: Player): Cell => (p + 1) as Cell
export const other = (p: Player): Player => (1 - p) as Player

export type State = {
  board: Cell[]
  /** 아직 손에 든(놓지 않은) 말 */
  hand: [number, number]
  turn: Player
  /** 다 놓은 뒤 말을 빼지 못한 채 지난 수 */
  quiet: number
  /** 다 놓은 뒤 나온 판의 횟수. 반복 무승부 판정용 */
  seen: Record<string, number>
}

export type Move = { from: number | null; to: number; remove: number | null }

export type Outcome =
  | { kind: 'playing' }
  | { kind: 'win'; winner: Player; reason: 'pieces' | 'blocked' }
  | { kind: 'draw'; reason: 'repetition' | 'quiet' }

export function initialState(): State {
  return { board: Array(POINTS.length).fill(0), hand: [PIECES, PIECES], turn: 0, quiet: 0, seen: {} }
}

export const countOn = (board: Cell[], p: Player) => {
  const s = stoneOf(p)
  let n = 0
  for (const c of board) if (c === s) n++
  return n
}

export const isPlacing = (s: State, p: Player = s.turn) => s.hand[p] > 0
export const isFlying = (s: State, p: Player = s.turn) => s.hand[p] === 0 && countOn(s.board, p) === 3

/** 이 점의 말이 밀 속에 있나 */
export function inMill(board: Cell[], i: number): boolean {
  const c = board[i]
  return c !== 0 && MILLS_AT[i].some((m) => m.every((j) => board[j] === c))
}

/** 이 점에 말이 놓인 판에서, 그 말을 지나는 밀 */
export function millsThrough(board: Cell[], i: number): number[][] {
  const c = board[i]
  if (c === 0) return []
  return MILLS_AT[i].filter((m) => m.every((j) => board[j] === c))
}

/** p의 말 중 상대가 뺄 수 있는 것 */
export function removable(board: Cell[], p: Player): number[] {
  const s = stoneOf(p)
  const mine: number[] = []
  for (let i = 0; i < board.length; i++) if (board[i] === s) mine.push(i)
  const free = mine.filter((i) => !inMill(board, i))
  return free.length > 0 ? free : mine
}

/** 말을 놓거나 옮긴 판(빼기 전) */
export function afterStep(board: Cell[], p: Player, from: number | null, to: number): Cell[] {
  const b = board.slice()
  if (from !== null) b[from] = 0
  b[to] = stoneOf(p)
  return b
}

/** 이 걸음으로 밀이 새로 생기고, 실제로 뺄 상대 말이 있나 */
export function needsRemoval(board: Cell[], p: Player, from: number | null, to: number): boolean {
  const b = afterStep(board, p, from, to)
  return millsThrough(b, to).length > 0 && countOn(b, other(p)) > 0
}

/** 지금 차례가 할 수 있는 걸음(빼기 제외) */
export function steps(s: State): { from: number | null; to: number }[] {
  const p = s.turn
  const empty: number[] = []
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0) empty.push(i)
  if (isPlacing(s)) return empty.map((to) => ({ from: null, to }))

  const mine = stoneOf(p)
  const out: { from: number; to: number }[] = []
  const flying = isFlying(s)
  for (let from = 0; from < s.board.length; from++) {
    if (s.board[from] !== mine) continue
    const targets = flying ? empty : NEIGHBORS[from].filter((j) => s.board[j] === 0)
    for (const to of targets) out.push({ from, to })
  }
  return out
}

/** 지금 차례의 모든 수(밀이면 뺄 말까지 펼쳐서) */
export function legalMoves(s: State): Move[] {
  const out: Move[] = []
  for (const { from, to } of steps(s)) {
    if (needsRemoval(s.board, s.turn, from, to)) {
      const b = afterStep(s.board, s.turn, from, to)
      for (const r of removable(b, other(s.turn))) out.push({ from, to, remove: r })
    } else {
      out.push({ from, to, remove: null })
    }
  }
  return out
}

export function isLegal(s: State, m: Move): boolean {
  return legalMoves(s).some((x) => x.from === m.from && x.to === m.to && x.remove === m.remove)
}

const keyOf = (board: Cell[], turn: Player) => board.join('') + turn

/** 수를 둔 다음 상태. 합법인지는 확인하지 않는다(isLegal로 먼저). */
export function applyMove(s: State, m: Move): State {
  const p = s.turn
  const board = afterStep(s.board, p, m.from, m.to)
  if (m.remove !== null) board[m.remove] = 0
  const hand: [number, number] = [s.hand[0], s.hand[1]]
  if (m.from === null) hand[p]--
  const turn = other(p)
  const allPlaced = hand[0] === 0 && hand[1] === 0
  const quiet = allPlaced && m.remove === null ? s.quiet + 1 : 0
  let seen = s.seen
  if (allPlaced) {
    const k = keyOf(board, turn)
    seen = { ...s.seen, [k]: (s.seen[k] ?? 0) + 1 }
  }
  return { board, hand, turn, quiet, seen }
}

/** 지금 상태의 결과. 차례인 쪽 기준으로 판정한다. */
export function outcome(s: State): Outcome {
  for (const p of [0, 1] as Player[]) {
    if (s.hand[p] + countOn(s.board, p) < 3) return { kind: 'win', winner: other(p), reason: 'pieces' }
  }
  if (steps(s).length === 0) return { kind: 'win', winner: other(s.turn), reason: 'blocked' }
  if ((s.seen[keyOf(s.board, s.turn)] ?? 0) >= 3) return { kind: 'draw', reason: 'repetition' }
  if (s.quiet >= QUIET_LIMIT) return { kind: 'draw', reason: 'quiet' }
  return { kind: 'playing' }
}
