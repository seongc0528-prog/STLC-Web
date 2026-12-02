/**
 * 오목 — 규칙만 담은 순수 로직. 화면은 src/app/community/fellowship/omok/OmokGame.tsx.
 *
 * 규칙은 두 가지.
 * - 'standard'(보통 오목): 15×15. 흑만 3·3 금지. 흑·백 모두 정확히 5목만 승리(6목 이상은 승리가 아니고 게임은 계속).
 *   5목을 만드는 수는 3·3 자리여도 둘 수 있다.
 * - 'free'(블라인드 오목, 데블스 플랜 방송 규칙): 자유 고모쿠. 금지 수 없음, 5목 이상이면 승리.
 *
 * 3·3 판정(렌주 규칙의 정의를 따른다)
 * - '3'은 한 수 더 두면 '열린 4'(양쪽 끝 어디에 두어도 정확히 5목이 되는 4)가 되는 줄이다.
 *   그래서 띈 3(●●_●)도 3이고, 한쪽이 막혀 열린 4가 될 수 없는 3은 3이 아니다.
 * - 열린 4를 만드는 그 자리가 다시 3·3 금지 자리라면, 그 줄은 3으로 치지 않는다(가짜 3·3).
 * - 같은 줄이 4가 되는 방향은 3으로 세지 않는다(4·3은 허용).
 * - 판이 다 차거나, 차례인 쪽이 둘 자리가 없으면 무승부.
 */

export const SIZE = 15

export type Rule = 'standard' | 'free'
/** 0 = 흑, 1 = 백. 판 위 값은 0(빈칸) / 1(흑) / 2(백) 이라 player + 1 로 쓴다. */
export type Player = 0 | 1
export type Cell = 0 | 1 | 2

export type State = { board: Cell[]; turn: Player; moves: number[] }

export type Outcome =
  | { kind: 'playing' }
  | { kind: 'win'; winner: Player; line: number[] }
  | { kind: 'draw' }

const DIRECTIONS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]

export const rowOf = (i: number) => Math.floor(i / SIZE)
export const colOf = (i: number) => i % SIZE
const at = (r: number, c: number) => (r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : -1)
/** i 에서 방향 d 로 k 칸 간 자리. 판 밖이면 -1 */
const step = (i: number, [dr, dc]: [number, number], k: number) => at(rowOf(i) + k * dr, colOf(i) + k * dc)

export const other = (p: Player): Player => (1 - p) as Player
export const stoneOf = (p: Player): Cell => (p + 1) as Cell

export const COL_LABELS = 'ABCDEFGHIJKLMNO'
/** A1 은 왼쪽 위. 입찰 오목과 같이 위가 1이다. */
export const cellName = (i: number) => `${COL_LABELS[colOf(i)]}${rowOf(i) + 1}`

export const emptyBoard = (): Cell[] => Array(SIZE * SIZE).fill(0)
export const initialState = (): State => ({ board: emptyBoard(), turn: 0, moves: [] })

const isFive = (len: number, rule: Rule) => (rule === 'standard' ? len === 5 : len >= 5)

/** i 를 지나 방향 d 로 이어진 같은 돌의 줄(i 포함). board[i] 가 비었으면 빈 배열. */
function runThrough(board: Cell[], i: number, d: [number, number]): number[] {
  const stone = board[i]
  if (stone === 0) return []
  let a = i
  while (step(a, d, -1) >= 0 && board[step(a, d, -1)] === stone) a = step(a, d, -1)
  const run = [a]
  while (step(run[run.length - 1], d, 1) >= 0 && board[step(run[run.length - 1], d, 1)] === stone) {
    run.push(step(run[run.length - 1], d, 1))
  }
  return run
}

/** i 에 놓인 돌로 이긴 줄. 없으면 null */
export function winningLine(board: Cell[], i: number, rule: Rule): number[] | null {
  for (const d of DIRECTIONS) {
    const run = runThrough(board, i, d)
    if (isFive(run.length, rule)) return run
  }
  return null
}

/** i 를 지나는 가장 긴 줄의 길이 */
export function longestRun(board: Cell[], i: number): number {
  return Math.max(...DIRECTIONS.map((d) => runThrough(board, i, d).length))
}

/** 빈칸 e 에 stone 을 두면 방향 d 로 e 를 지나는 5목이 되는지 */
function fiveAt(board: Cell[], e: number, stone: Cell, d: [number, number], rule: Rule): boolean {
  board[e] = stone
  const ok = isFive(runThrough(board, e, d).length, rule)
  board[e] = 0
  return ok
}

/**
 * i 에 이미 돌이 놓인 판에서, 방향 d 로 i 를 지나 '한 수면 5목'이 되는 빈칸들.
 * 2개 이상이면 열린 4(또는 한 줄 4·4), 1개면 4.
 */
function fivePoints(board: Cell[], i: number, d: [number, number], rule: Rule): number[] {
  const stone = board[i]
  const out: number[] = []
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue
    const e = step(i, d, k)
    if (e < 0 || board[e] !== 0) continue
    if (!fiveAt(board, e, stone, d, rule)) continue
    // 그 5목이 i 를 지나야 한다
    board[e] = stone
    const hit = runThrough(board, e, d).includes(i)
    board[e] = 0
    if (hit) out.push(e)
  }
  return out
}

/** 방향 d 로 i 와 e 를 지나는 '열린 4'(양 끝 어디에 두어도 5목)가 판에 있는지 */
function straightFour(board: Cell[], i: number, e: number, d: [number, number], rule: Rule): boolean {
  const run = runThrough(board, i, d)
  if (run.length !== 4 || !run.includes(e)) return false
  const before = step(run[0], d, -1)
  const after = step(run[3], d, 1)
  if (before < 0 || after < 0 || board[before] !== 0 || board[after] !== 0) return false
  const stone = board[i]
  return fiveAt(board, before, stone, d, rule) && fiveAt(board, after, stone, d, rule)
}

/**
 * i 에 이미 돌이 놓인 판에서 방향 d 로 i 를 지나는 줄이 '3'인지.
 * forbid 가 주어지면(흑의 3·3 판정) 열린 4를 만드는 자리가 금지 자리인 경우는 3으로 치지 않는다.
 */
function isThree(
  board: Cell[],
  i: number,
  d: [number, number],
  rule: Rule,
  forbid?: (e: number) => boolean,
): boolean {
  if (fivePoints(board, i, d, rule).length > 0) return false // 4다
  const stone = board[i]
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue
    const e = step(i, d, k)
    if (e < 0 || board[e] !== 0) continue
    board[e] = stone
    const four = straightFour(board, i, e, d, rule)
    board[e] = 0
    if (four && !(forbid && forbid(e))) return true
  }
  return false
}

/**
 * 흑이 빈칸 i 에 두면 3·3 인지(보통 오목 규칙).
 * depth 는 '가짜 3·3'을 가리려고 열린 4 자리의 금지 여부를 다시 볼 깊이.
 */
export function isDoubleThree(board: Cell[], i: number, depth = 2): boolean {
  if (board[i] !== 0) return false
  board[i] = 1
  let result = false
  if (!winningLine(board, i, 'standard')) {
    const forbid = depth > 0 ? (e: number) => isDoubleThree(board, e, depth - 1) : undefined
    let threes = 0
    for (const d of DIRECTIONS) {
      if (isThree(board, i, d, 'standard', forbid)) threes++
      if (threes >= 2) break
    }
    result = threes >= 2
  }
  board[i] = 0
  return result
}

/** p 가 빈칸 i 에 둘 수 있는지 */
export function canPlace(board: Cell[], i: number, p: Player, rule: Rule): boolean {
  if (board[i] !== 0) return false
  if (rule === 'standard' && p === 0 && isDoubleThree(board, i)) return false
  return true
}

/** 흑 차례에 표시할 금지 자리(보통 오목만). 흑 돌 근처만 보면 된다. */
export function forbiddenPoints(board: Cell[], rule: Rule): number[] {
  if (rule !== 'standard') return []
  const out: number[] = []
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0) continue
    if (!nearStone(board, i, 4, 1)) continue
    if (isDoubleThree(board, i)) out.push(i)
  }
  return out
}

/** i 에서 dist 칸 안에(가로·세로·대각 방향 무관) stone 이 있는지. stone 을 빼면 아무 돌 */
export function nearStone(board: Cell[], i: number, dist: number, stone?: Cell): boolean {
  const r = rowOf(i)
  const c = colOf(i)
  for (let dr = -dist; dr <= dist; dr++) {
    for (let dc = -dist; dc <= dist; dc++) {
      const j = at(r + dr, c + dc)
      if (j < 0 || j === i) continue
      if (stone === undefined ? board[j] !== 0 : board[j] === stone) return true
    }
  }
  return false
}

export function applyMove(s: State, i: number): State {
  const board = [...s.board]
  board[i] = stoneOf(s.turn)
  return { board, turn: other(s.turn), moves: [...s.moves, i] }
}

export function outcome(s: State, rule: Rule): Outcome {
  const last = s.moves[s.moves.length - 1]
  if (last !== undefined) {
    const line = winningLine(s.board, last, rule)
    if (line) return { kind: 'win', winner: other(s.turn), line }
  }
  for (let i = 0; i < s.board.length; i++) {
    if (canPlace(s.board, i, s.turn, rule)) return { kind: 'playing' }
  }
  return { kind: 'draw' }
}

// ── 봇이 쓰는 줄 모양 ─────────────────────────────────────────

export type Shape = { five: number; openFour: number; four: number; three: number }

/** i 에 이미 돌이 놓인 판에서 i 를 지나는 줄 모양을 센다(방향별로 가장 센 것 하나) */
export function shapeAt(board: Cell[], i: number, rule: Rule): Shape {
  const s: Shape = { five: 0, openFour: 0, four: 0, three: 0 }
  for (const d of DIRECTIONS) {
    if (isFive(runThrough(board, i, d).length, rule)) {
      s.five++
      continue
    }
    const fp = fivePoints(board, i, d, rule).length
    if (fp >= 2) s.openFour++
    else if (fp === 1) s.four++
    else if (isThree(board, i, d, rule)) s.three++
  }
  return s
}

/** i 를 지나는 5칸 창 중 상대 돌이 없는 창마다, 내 돌 수에 따른 점수(2·1 정도의 약한 모양용) */
export function windowScore(board: Cell[], i: number, stone: Cell): number {
  const W = [0, 1, 4, 12, 30, 60]
  let score = 0
  for (const d of DIRECTIONS) {
    for (let s = -4; s <= 0; s++) {
      let mine = 0
      let blocked = false
      for (let k = s; k < s + 5; k++) {
        const j = step(i, d, k)
        if (j < 0 || (board[j] !== 0 && board[j] !== stone)) {
          blocked = true
          break
        }
        if (board[j] === stone) mine++
      }
      if (!blocked) score += W[mine]
    }
  }
  return score
}
