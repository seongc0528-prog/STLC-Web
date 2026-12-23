/**
 * 블록 대전: 2인 낙하 블록 대결의 규칙.
 * 화면과 키 입력은 app/community/fellowship/blocks 에 있고, 여기는 판 상태만 다룬다.
 *
 * 판은 가로 10칸, 세로 20칸에 보이지 않는 위 2칸이 더 있다.
 * 두 사람은 같은 순서로 블록을 받는다(같은 씨앗의 7개 묶음).
 * 2줄을 지우면 상대에게 1줄, 3줄은 2줄, 4줄은 3줄을 보낸다.
 * 받은 줄은 다음에 블록이 내려앉을 때 바닥에서 올라온다.
 * 상대가 50줄을 지울 때마다 내 판이 한 단계씩 빨라져 10단계까지 간다.
 */

export const COLS = 10
export const ROWS = 20
/** 판 위로 보이지 않는 줄. 블록은 여기서 나타난다 */
export const HIDDEN = 2
export const TOTAL_ROWS = ROWS + HIDDEN

export const LINES_PER_LEVEL = 50
export const MAX_LEVEL = 10
/** 단계별 한 칸 떨어지는 시간(ms). 1단계가 맨 앞 */
export const GRAVITY_MS = [800, 680, 570, 470, 380, 300, 230, 170, 120, 80]
/** 바닥에 닿은 뒤 굳기까지 기다리는 시간. 움직이거나 돌리면 다시 잰다(최대 LOCK_RESETS번) */
export const LOCK_MS = 500
export const LOCK_RESETS = 15
/** 받은 공격 줄의 칸 값 */
export const GARBAGE = 8

export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export const PIECES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

/** 판 칸 값: 0 빈칸, 1~7 블록 종류(PIECES 순서 + 1), 8 공격 줄 */
export type Board = number[][]

const BASE: Record<PieceType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
}

function rotateCW(m: number[][]): number[][] {
  const n = m.length
  return m.map((_, r) => m.map((__, c) => m[n - 1 - c][r]))
}

/** 블록마다 네 방향의 칸 좌표 [x, y] */
export const SHAPES: Record<PieceType, [number, number][][]> = Object.fromEntries(
  PIECES.map((t) => {
    const rots: [number, number][][] = []
    let m = BASE[t]
    for (let i = 0; i < 4; i++) {
      const cells: [number, number][] = []
      m.forEach((row, y) => row.forEach((v, x) => v && cells.push([x, y])))
      rots.push(cells)
      m = rotateCW(m)
    }
    return [t, rots]
  }),
) as Record<PieceType, [number, number][][]>

export type Piece = { type: PieceType; rot: number; x: number; y: number }

export function pieceCells(p: Piece): [number, number][] {
  return SHAPES[p.type][p.rot].map(([x, y]) => [p.x + x, p.y + y])
}

/** 씨앗이 같으면 같은 수열을 내는 작은 난수기 */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Player = {
  board: Board
  piece: Piece | null
  queue: PieceType[]
  /** 블록 순서용 난수(두 사람이 같은 씨앗) */
  bagRand: () => number
  /** 공격 줄 구멍 위치용 난수 */
  holeRand: () => number
  lines: number
  /** 내 판의 속도 단계. 상대가 지운 줄 수로 정해진다(syncLevels) */
  level: number
  /** 상대에게 보낸 줄 수 */
  sent: number
  /** 받았지만 아직 올라오지 않은 공격. 공격마다 줄 수 */
  incoming: number[]
  gravityAcc: number
  lockAcc: number
  lockResets: number
  over: boolean
}

export function emptyBoard(): Board {
  return Array.from({ length: TOTAL_ROWS }, () => Array(COLS).fill(0))
}

export function createPlayer(bagSeed: number, holeSeed: number): Player {
  const p: Player = {
    board: emptyBoard(),
    piece: null,
    queue: [],
    bagRand: rng(bagSeed),
    holeRand: rng(holeSeed),
    lines: 0,
    level: 1,
    sent: 0,
    incoming: [],
    gravityAcc: 0,
    lockAcc: 0,
    lockResets: 0,
    over: false,
  }
  spawn(p)
  return p
}

function fillQueue(p: Player) {
  while (p.queue.length < 7) {
    const bag = [...PIECES]
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(p.bagRand() * (i + 1))
      ;[bag[i], bag[j]] = [bag[j], bag[i]]
    }
    p.queue.push(...bag)
  }
}

export function collides(board: Board, piece: Piece): boolean {
  return pieceCells(piece).some(
    ([x, y]) => x < 0 || x >= COLS || y >= TOTAL_ROWS || (y >= 0 && board[y][x] !== 0),
  )
}

/** 다음 블록을 꺼낸다. 놓을 자리가 없으면 진다 */
function spawn(p: Player) {
  fillQueue(p)
  const type = p.queue.shift()!
  fillQueue(p)
  const size = BASE[type].length
  const piece: Piece = { type, rot: 0, x: Math.floor((COLS - size) / 2), y: type === 'I' ? 0 : 1 }
  p.gravityAcc = 0
  p.lockAcc = 0
  p.lockResets = 0
  if (collides(p.board, piece)) {
    p.piece = null
    p.over = true
    return
  }
  p.piece = piece
}

function grounded(p: Player): boolean {
  return !!p.piece && collides(p.board, { ...p.piece, y: p.piece.y + 1 })
}

/** 움직이거나 돌린 뒤 바닥에 닿아 있으면 굳기 시간을 다시 잰다 */
function afterShift(p: Player) {
  if (p.lockResets < LOCK_RESETS && p.lockAcc > 0) {
    p.lockAcc = 0
    p.lockResets++
  }
}

export function move(p: Player, dx: number): boolean {
  if (!p.piece || p.over) return false
  const next = { ...p.piece, x: p.piece.x + dx }
  if (collides(p.board, next)) return false
  p.piece = next
  afterShift(p)
  return true
}

/** 시계 방향으로 돌린다. 벽이나 블록에 걸리면 옆이나 위로 조금 밀어 본다 */
const KICKS: [number, number][] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [-2, 0],
  [2, 0],
  [-1, -1],
  [1, -1],
]

export function rotate(p: Player): boolean {
  if (!p.piece || p.over || p.piece.type === 'O') return false
  const rot = (p.piece.rot + 1) % 4
  for (const [dx, dy] of KICKS) {
    const next = { ...p.piece, rot, x: p.piece.x + dx, y: p.piece.y + dy }
    if (!collides(p.board, next)) {
      p.piece = next
      afterShift(p)
      return true
    }
  }
  return false
}

/** 지금 블록이 바로 떨어지면 닿을 자리 */
export function ghost(p: Player): Piece | null {
  if (!p.piece) return null
  let g = p.piece
  while (!collides(p.board, { ...g, y: g.y + 1 })) g = { ...g, y: g.y + 1 }
  return g
}

/** 지운 줄 수에 따라 상대에게 보낼 줄 수 */
export function attackFor(cleared: number): number {
  return cleared >= 2 ? cleared - 1 : 0
}

export function levelFor(lines: number): number {
  return Math.min(MAX_LEVEL, 1 + Math.floor(lines / LINES_PER_LEVEL))
}

/** 블록을 굳히고 줄을 지운 뒤 받은 공격을 올린다. 보낼 줄 수를 돌려준다 */
function lock(p: Player): number {
  const piece = p.piece!
  for (const [x, y] of pieceCells(piece)) {
    if (y >= 0) p.board[y][x] = PIECES.indexOf(piece.type) + 1
  }
  p.piece = null

  const kept = p.board.filter((row) => row.some((v) => v === 0))
  const cleared = TOTAL_ROWS - kept.length
  p.board = [...Array.from({ length: cleared }, () => Array(COLS).fill(0)), ...kept]
  p.lines += cleared
  const attack = attackFor(cleared)
  p.sent += attack

  for (const n of p.incoming) addGarbage(p, n)
  p.incoming = []

  spawn(p)
  return attack
}

/** 바닥에서 n줄을 올린다. 한 번의 공격 안에서는 구멍이 같은 자리에 있다 */
function addGarbage(p: Player, n: number) {
  const hole = Math.floor(p.holeRand() * COLS)
  // 맨 위에서 밀려나는 줄에 블록이 있으면 넘친 것이다
  if (p.board.slice(0, n).some((row) => row.some((v) => v !== 0))) p.over = true
  const rows = Array.from({ length: n }, () => Array.from({ length: COLS }, (_, x) => (x === hole ? 0 : GARBAGE)))
  p.board = [...p.board.slice(n), ...rows]
}

/** 바로 내린다. 보낼 줄 수를 돌려준다 */
export function hardDrop(p: Player): number {
  if (!p.piece || p.over) return 0
  p.piece = ghost(p)
  return lock(p)
}

/** 시간을 흘린다. 블록이 굳으면 보낼 줄 수를, 아니면 0을 돌려준다 */
export function tick(p: Player, dt: number): number {
  if (!p.piece || p.over) return 0
  if (grounded(p)) {
    p.gravityAcc = 0
    p.lockAcc += dt
    if (p.lockAcc >= LOCK_MS) return lock(p)
    return 0
  }
  p.lockAcc = 0
  p.gravityAcc += dt
  const g = GRAVITY_MS[p.level - 1]
  while (p.gravityAcc >= g) {
    p.gravityAcc -= g
    p.piece = { ...p.piece, y: p.piece.y + 1 }
    if (grounded(p)) {
      p.gravityAcc = 0
      break
    }
  }
  return 0
}

/** 두 사람의 속도 단계를 맞춘다. 내 단계는 상대가 지운 줄 수로 정해진다 */
export function syncLevels(a: Player, b: Player) {
  a.level = levelFor(b.lines)
  b.level = levelFor(a.lines)
}

/** 공격을 상대에게 넘긴다 */
export function sendAttack(to: Player, lines: number) {
  if (lines > 0 && !to.over) to.incoming.push(lines)
}

export function incomingTotal(p: Player): number {
  return p.incoming.reduce((a, b) => a + b, 0)
}
