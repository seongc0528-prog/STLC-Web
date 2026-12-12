/**
 * 큐브 세기 — 데블스 플랜 시즌3(데드 어게인) 1일차 미니게임.
 *
 * 구조물은 '칸마다 높이'로 나타낸다. heights[z][x] 는 바닥 (x, z) 칸에 쌓인 큐브 수.
 * 큐브는 공중에 뜨지 않으므로 기둥은 늘 바닥부터 꽉 차 있고, 정답은 높이의 합으로 하나로 정해진다.
 * 가려진 큐브도 세야 하지만, 자동 회전에서 위에서 내려다볼 때 바닥이 보이도록
 * 주변보다 3칸 이상 깊은 구덩이(빈칸 포함)는 만들지 않는다.
 */

export type Structure = {
  size: number
  /** heights[z][x] */
  heights: number[][]
}

export type RoundSpec = { size: number; maxHeight: number; min: number; max: number }

/** 방송 규칙 한 판: 다섯 문제, 갈수록 커진다 */
export const ROUNDS: RoundSpec[] = [
  { size: 3, maxHeight: 3, min: 8, max: 14 },
  { size: 4, maxHeight: 3, min: 14, max: 22 },
  { size: 4, maxHeight: 4, min: 20, max: 32 },
  { size: 5, maxHeight: 4, min: 28, max: 42 },
  { size: 5, maxHeight: 5, min: 38, max: 55 },
]

/** 오답이면 이 시간 동안 답을 낼 수 없다(방송 규칙) */
export const LOCKOUT_MS = 20_000

/** 구덩이가 이만큼 깊으면 위에서도 바닥이 안 보일 수 있다 */
const MAX_PIT_DEPTH = 2

export function countCubes(s: Structure): number {
  return s.heights.flat().reduce((a, b) => a + b, 0)
}

/** 층별 큐브 수. [1층, 2층, …] */
export function layerCounts(s: Structure): number[] {
  const top = Math.max(...s.heights.flat())
  return Array.from({ length: top }, (_, level) => s.heights.flat().filter((h) => h > level).length)
}

const randInt = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))

/** 바닥 자리: 가운데서 시작해 이웃 칸으로 번지는, 이어진 모양 */
function footprint(size: number): boolean[][] {
  const cells = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const target = Math.round(size * size * (0.55 + Math.random() * 0.35))
  const c = Math.floor(size / 2)
  cells[c][c] = true
  let count = 1
  while (count < target) {
    const z = randInt(0, size - 1)
    const x = randInt(0, size - 1)
    if (cells[z][x]) continue
    const touches = [
      [z - 1, x],
      [z + 1, x],
      [z, x - 1],
      [z, x + 1],
    ].some(([zz, xx]) => cells[zz]?.[xx])
    if (touches) {
      cells[z][x] = true
      count++
    }
  }
  return cells
}

function hasDeepPit(heights: number[][]): boolean {
  const size = heights.length
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const around = [
        heights[z - 1]?.[x] ?? 0,
        heights[z + 1]?.[x] ?? 0,
        heights[z][x - 1] ?? 0,
        heights[z][x + 1] ?? 0,
      ]
      if (Math.min(...around) - heights[z][x] > MAX_PIT_DEPTH) return true
    }
  }
  return false
}

export function generateStructure(spec: RoundSpec): Structure {
  let last: Structure | null = null
  for (let attempt = 0; attempt < 1000; attempt++) {
    const cells = footprint(spec.size)
    const heights = cells.map((row) => row.map((on) => (on ? randInt(1, spec.maxHeight) : 0)))
    if (hasDeepPit(heights)) continue
    last = { size: spec.size, heights }
    const n = countCubes(last)
    if (n >= spec.min && n <= spec.max) return last
  }
  // 범위를 끝내 못 맞추면 구덩이 조건만 지킨 마지막 모양을 쓴다
  return last ?? { size: 1, heights: [[1]] }
}
