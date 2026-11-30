/**
 * 입찰 오목 봇. 규칙은 bidOmok.ts.
 *
 * 공정하게 둔다: 사람이 건 점수·남은 점수는 보지 않는다. 쓰는 정보는
 * 판 위의 돌, 자기 점수, 그리고 누구나 계산할 수 있는 "상대가 이번 라운드에 가질 수 있는 최대 점수"뿐.
 *
 * 판 평가는 오목 AI의 흔한 방식 — 가로·세로·대각선의 모든 다섯 칸 구간을 보고,
 * 상대 돌이 섞이지 않은 구간에 내 돌이 많을수록 점수를 준다.
 */

import {
  CELLS_PER_ROUND,
  ROUND_POINTS,
  SIZE,
  colOf,
  exactFives,
  isValidTriple,
  rowOf,
  type Cell,
  type Player,
} from './bidOmok'

export const WIN = 1_000_000
/** 다섯 칸 구간 안의 내 돌 수 → 점수. 4개면 한 칸만 더 따내면 이긴다. */
const WINDOW_WEIGHTS = [0, 1, 8, 60, 400]
/** 막는 쪽을 조금 더 무겁게 본다 — 상대의 4는 내 4보다 무섭다. */
const DEFENSE = 1.2

const DIRECTIONS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]
const at = (r: number, c: number) =>
  r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : -1

type Rng = () => number

function windowScore(board: Cell[], player: Player): number {
  const mine = (player + 1) as Cell
  let score = 0
  for (let i = 0; i < board.length; i++) {
    const r = rowOf(i)
    const c = colOf(i)
    for (const [dr, dc] of DIRECTIONS) {
      if (at(r + 4 * dr, c + 4 * dc) < 0) continue
      // 구간 바로 바깥에 내 돌이 있으면 여기서 채워도 6목 이상이 된다
      if (board[at(r - dr, c - dc)] === mine || board[at(r + 5 * dr, c + 5 * dc)] === mine) continue
      let count = 0
      let blocked = false
      for (let k = 0; k < 5; k++) {
        const v = board[at(r + k * dr, c + k * dc)]
        if (v === mine) count++
        else if (v !== 0) {
          blocked = true
          break
        }
      }
      if (!blocked && count < 5) score += WINDOW_WEIGHTS[count]
    }
  }
  return score
}

/** me 입장에서 본 판의 값. 승부가 난 판이면 ±WIN. */
export function evaluate(board: Cell[], me: Player, nonChooser: Player): number {
  const opp = (1 - me) as Player
  const mine = exactFives(board, me).length
  const theirs = exactFives(board, opp).length
  if (mine || theirs) {
    const winner = mine === theirs ? nonChooser : mine > theirs ? me : opp
    return winner === me ? WIN : -WIN
  }
  return windowScore(board, me) - DEFENSE * windowScore(board, opp)
}

const place = (board: Cell[], cells: number[], owners: Player[]) => {
  const next = [...board]
  cells.forEach((cell, k) => (next[cell] = (owners[k] + 1) as Cell))
  return next
}

/**
 * 세 칸 각각을 "내가 가져갈 때와 상대가 가져갈 때의 차이"로 매긴다.
 * 나머지 두 칸의 주인 네 가지 경우를 모두 놓고 평균을 낸다.
 */
export function cellStakes(board: Cell[], cells: number[], chooser: Player, me: Player): number[] {
  const opp = (1 - me) as Player
  const nonChooser = (1 - chooser) as Player
  return cells.map((_, k) => {
    let total = 0
    for (let mask = 0; mask < 4; mask++) {
      const others = cells.map((__, j) => j).filter((j) => j !== k)
      const owners: Player[] = cells.map(() => me)
      others.forEach((j, n) => (owners[j] = mask & (1 << n) ? me : opp))
      owners[k] = me
      const take = evaluate(place(board, cells, owners), me, nonChooser)
      owners[k] = opp
      const lose = evaluate(place(board, cells, owners), me, nonChooser)
      total += take - lose
    }
    return total / 4
  })
}

/** 상대가 이번 라운드에 가질 수 있는 최대 점수 — 매 라운드 최소 3점은 써야 하므로 계산할 수 있다. */
export function maxBudget(round: number): number {
  let b = ROUND_POINTS
  for (let r = 2; r <= round; r++) b = ROUND_POINTS + Math.floor((b - CELLS_PER_ROUND) / 2)
  return b
}

// ── 칸 고르기 ────────────────────────────────────────────────

export function chooseTriple(board: Cell[], me: Player, rng: Rng = Math.random): number[] {
  const opp = (1 - me) as Player
  // 선택자(나)는 동점에 지므로, 승부 판정의 동점 처리도 상대 편으로 둔다
  const base = evaluate(board, me, opp)

  // 칸마다: 내가 가지면 얼마나 좋아지나 / 상대가 가지면 얼마나 나빠지나
  const gain: number[] = Array(board.length).fill(0)
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0) continue
    const mineV = evaluate(place(board, [i], [me]), me, opp) - base
    const theirsV = base - evaluate(place(board, [i], [opp]), me, opp)
    // 내 공격 자리는 넣고, 상대 공격 자리는 상대에게 기회를 주지 않도록 피한다
    const dist = Math.abs(rowOf(i) - 6) + Math.abs(colOf(i) - 6)
    gain[i] = mineV - 1.1 * theirsV - dist * 0.05
  }

  const triples: { cells: number[]; score: number }[] = []
  for (let i = 0; i < board.length; i++) {
    for (const [dr, dc] of DIRECTIONS) {
      const b = at(rowOf(i) + dr, colOf(i) + dc)
      const c = at(rowOf(i) + 2 * dr, colOf(i) + 2 * dc)
      if (b < 0 || c < 0) continue
      const cells = [i, b, c]
      if (!isValidTriple(board, cells)) continue
      triples.push({ cells, score: gain[i] + gain[b] + gain[c] })
    }
  }
  triples.sort((x, y) => y.score - x.score)

  // 매번 같은 수를 두지 않도록, 최선과 거의 같은 후보들 중에서 고른다
  const best = triples[0].score
  const near = triples.filter((t) => t.score >= best - Math.max(2, Math.abs(best) * 0.1)).slice(0, 4)
  return near[Math.floor(rng() * near.length)].cells
}

// ── 입찰 ───────────────────────────────────────────────────

export function placeBids(
  board: Cell[],
  cells: number[],
  chooser: Player,
  me: Player,
  budget: number,
  round: number,
  rng: Rng = Math.random,
): number[] {
  const stakes = cellStakes(board, cells, chooser, me)
  const bids = cells.map(() => 1)
  let left = budget - CELLS_PER_ROUND

  // 상대가 한 칸에 걸 수 있는 최대치. 이걸 넘기면(동점에 이기는 쪽이면 같기만 해도) 확실히 가져온다.
  const oppCellMax = maxBudget(round) - (CELLS_PER_ROUND - 1)
  const sure = me === chooser ? oppCellMax + 1 : oppCellMax

  const order = cells.map((_, k) => k).sort((a, b) => stakes[b] - stakes[a])

  // 승부가 걸린 칸(이기거나, 지는 것을 막는 칸)에는 확실히 이길 만큼 먼저 건다
  for (const k of order) {
    if (stakes[k] < WIN / 4 || left <= 0) continue
    const add = Math.min(left, sure - bids[k])
    if (add > 0) {
      bids[k] += add
      left -= add
    }
  }

  // 나머지는 판세가 뜨거울수록 많이 쓴다. 남긴 점수는 절반만 넘어가니 너무 아끼지 않는다.
  const top = Math.max(0, ...stakes.map((s) => (s >= WIN / 4 ? 0 : s)))
  const heat = Math.min(1, top / WINDOW_WEIGHTS[4])
  const jitter = Math.floor(rng() * 3) - 1
  const extra = Math.max(0, Math.min(left, Math.round(left * (0.35 + 0.55 * heat)) + jitter))

  if (extra > 0) {
    const weights = stakes.map((s) => (s >= WIN / 4 ? 0 : Math.max(0, s)) + 1 + rng() * 2)
    const sum = weights.reduce((a, b) => a + b, 0)
    const shares = weights.map((w) => (w / sum) * extra)
    const floors = shares.map(Math.floor)
    let rest = extra - floors.reduce((a, b) => a + b, 0)
    floors.forEach((f, k) => (bids[k] += f))
    // 남는 1점들은 소수점이 큰 칸부터
    const byFraction = shares.map((s, k) => [s - Math.floor(s), k]).sort((a, b) => b[0] - a[0])
    for (const [, k] of byFraction) {
      if (rest-- <= 0) break
      bids[k] += 1
    }
  }

  return bids
}
