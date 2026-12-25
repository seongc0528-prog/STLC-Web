/**
 * 잔칫상 규칙. 화면·DB와 분리한 순수 함수(새로 깔 때의 무작위만 예외).
 * 모든 동작은 (판) → 새 판, 할 수 없으면 null.
 */

export const MAX_PLAYERS = 4
export const MIN_PLAYERS = 2
export const HAND_LIMIT = 10
export const KEEP_LIMIT = 2
export const GOAL_POINTS = 16
export const GUEST_POINTS = 3
export const SALT = 5
const BASKETS = 4
const BASKET_SIZE = 3
const OPEN_PER_COURSE = 3

export const INGREDIENTS = [
  { name: '밀', icon: '🌾', color: '#b7791f', tint: '#fdf3d7' },
  { name: '포도', icon: '🍇', color: '#7e4aa8', tint: '#f3eafa' },
  { name: '올리브', icon: '🫒', color: '#55752b', tint: '#edf4df' },
  { name: '생선', icon: '🐟', color: '#2b6cb0', tint: '#e4effa' },
  { name: '꿀', icon: '🍯', color: '#c2570c', tint: '#fdebdc' },
  { name: '소금', icon: '🧂', color: '#5b6470', tint: '#eef0f2' },
] as const

export const COURSES = ['간단한 음식', '정성 요리', '잔치 요리'] as const

export type Dish = { id: number; name: string; course: number; gives: number; points: number; cost: number[] }

/** [점수, 비용]. 비용은 그 요리가 주는 단골 재료부터 차례로 센 개수다. */
const PATTERNS: [number, number[]][][] = [
  [[0, [0, 1, 1, 1, 0]], [0, [0, 2, 0, 0, 1]], [0, [1, 0, 2, 0, 1]], [1, [0, 0, 1, 3, 1]]],
  [[2, [0, 3, 2, 0, 1]], [2, [2, 0, 0, 4, 1]], [3, [0, 0, 4, 0, 4]]],
  [[4, [0, 4, 3, 0, 4]], [5, [3, 0, 5, 4, 0]]],
]

/** NAMES[단계][단골 재료] */
const NAMES: string[][][] = [
  [
    ['찐빵', '칼국수', '부침개', '누룽지'],
    ['포도 주스', '포도잼', '건포도 쿠키', '과일 꼬치'],
    ['올리브 절임', '샐러드', '나물 무침', '마늘빵'],
    ['어묵탕', '생선전', '멸치볶음', '주먹밥'],
    ['꿀떡', '약과', '꿀차', '고구마맛탕'],
  ],
  [
    ['손만두', '호두파이', '수제비 전골'],
    ['포도 타르트', '과일 화채', '포도 젤리'],
    ['채소 구이', '파스타', '올리브 피자'],
    ['고등어조림', '해물찜', '생선가스'],
    ['벌집 케이크', '꿀 갈비', '한과 상자'],
  ],
  [
    ['빵 바구니', '삼단 케이크'],
    ['과일 산', '포도원 만찬'],
    ['지중해 한 상', '채소 정원'],
    ['갈릴리 생선구이', '해물 잔칫상'],
    ['가나안 디저트', '꿀 떡케이크'],
  ],
]

export const DISHES: Dish[] = NAMES.flatMap((byGives, course) =>
  byGives.flatMap((names, gives) =>
    names.map((name, k) => {
      const [points, pattern] = PATTERNS[course][k]
      const cost = [0, 0, 0, 0, 0]
      pattern.forEach((n, offset) => (cost[(gives + offset) % 5] = n))
      return { name, course, gives, points, cost }
    }),
  ),
).map((d, id) => ({ id, ...d }))

type Tally = { regulars: number[]; courses: number[]; total: number }

const kinds = (counts: number[]) => counts.filter((n) => n > 0).length

/** 손님마다 바라는 것. have 가 need 에 닿으면 찾아온다. */
export const GUESTS: { name: string; icon: string; wants: string; need: number; have: (t: Tally) => number }[] = [
  { name: '어린이들', icon: '🧒', wants: '간단한 음식 5개', need: 5, have: (t) => t.courses[0] },
  { name: '할머니', icon: '👵', wants: '정성 요리 3개', need: 3, have: (t) => t.courses[1] },
  { name: '잔치 대장', icon: '🎉', wants: '잔치 요리 2개', need: 2, have: (t) => t.courses[2] },
  { name: '먼 길 온 손님', icon: '🧳', wants: '다섯 재료 단골 모두', need: 5, have: (t) => kinds(t.regulars) },
  { name: '빵집 주인', icon: '🧑‍🍳', wants: '한 재료 단골 4개', need: 4, have: (t) => Math.max(...t.regulars) },
  {
    name: '찬양대',
    icon: '🎶',
    wants: '두 재료 단골 3개씩',
    need: 6,
    // 많은 두 가지를 3개까지만 센다
    have: (t) => sum([...t.regulars].sort((a, b) => b - a).slice(0, 2).map((n) => Math.min(n, 3))),
  },
  { name: '이웃 가족', icon: '👨‍👩‍👧', wants: '요리 8개', need: 8, have: (t) => t.total },
  { name: '요리 선생님', icon: '📖', wants: '세 단계 요리 하나씩', need: 3, have: (t) => kinds(t.courses) },
]

export type Seat = { uid: string; name: string }
export type PlayerState = {
  hand: number[] // 재료 다섯 가지 + 소금
  dishes: number[]
  kept: number[]
  guests: number[]
  left: boolean
}
export type Lobby = { phase: 'lobby'; seats: Seat[] }
export type Match = {
  phase: 'playing' | 'over'
  seats: Seat[]
  players: PlayerState[]
  turn: number
  /** 재료가 한도를 넘어 버리는 중 */
  discarding: boolean
  lastRound: boolean
  baskets: number[][]
  table: (number | null)[][]
  guests: number[]
  winners: number[]
  log: string[]
}
export type FeastState = Lobby | Match

export const EMPTY_ROOM: Lobby = { phase: 'lobby', seats: [] }

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const newBasket = () =>
  Array.from({ length: BASKET_SIZE }, () => Math.floor(Math.random() * 5)).sort((a, b) => a - b)

export function tally(p: PlayerState): Tally {
  const regulars = [0, 0, 0, 0, 0]
  const courses = [0, 0, 0]
  for (const id of p.dishes) {
    regulars[DISHES[id].gives]++
    courses[DISHES[id].course]++
  }
  return { regulars, courses, total: p.dishes.length }
}

export const handSize = (p: PlayerState) => sum(p.hand)
export const pointsOf = (p: PlayerState) =>
  sum(p.dishes.map((id) => DISHES[id].points)) + p.guests.length * GUEST_POINTS

/** 단골만큼 깎고, 모자라는 재료는 소금으로 채워 낼 것. 모자라면 null. */
export function payment(p: PlayerState, dish: Dish): number[] | null {
  const { regulars } = tally(p)
  const pay = [0, 0, 0, 0, 0, 0]
  dish.cost.forEach((n, i) => {
    const need = Math.max(0, n - regulars[i])
    pay[i] = Math.min(need, p.hand[i])
    pay[SALT] += need - pay[i]
  })
  return pay[SALT] <= p.hand[SALT] ? pay : null
}

// ── 대기실 ─────────────────────────────────────────────────

export function sit(s: FeastState, seat: Seat): FeastState | null {
  if (s.phase !== 'lobby' || s.seats.length >= MAX_PLAYERS || s.seats.some((x) => x.uid === seat.uid)) return null
  return { ...s, seats: [...s.seats, seat] }
}

export function start(s: FeastState): Match | null {
  if (s.phase !== 'lobby' || s.seats.length < MIN_PLAYERS) return null
  const seats = shuffle(s.seats)
  return {
    phase: 'playing',
    seats,
    // 먼저 하는 쪽이 유리해서 나머지는 소금 하나를 쥐고 시작한다
    players: seats.map((_, i) => ({ hand: [0, 0, 0, 0, 0, i ? 1 : 0], dishes: [], kept: [], guests: [], left: false })),
    turn: 0,
    discarding: false,
    lastRound: false,
    baskets: Array.from({ length: BASKETS }, newBasket),
    table: COURSES.map((_, c) =>
      shuffle(DISHES.filter((d) => d.course === c)).slice(0, OPEN_PER_COURSE).map((d) => d.id),
    ),
    guests: shuffle(GUESTS.map((_, i) => i)).slice(0, seats.length + 1),
    winners: [],
    log: [`${seats[0].name} 님부터 시작합니다.`],
  }
}

/** 대기실에서는 자리를 비우고, 게임 중에는 기권한다. */
export function leave(s: FeastState, uid: string): FeastState | null {
  const i = s.seats.findIndex((x) => x.uid === uid)
  if (i < 0) return null
  if (s.phase === 'lobby') return { ...s, seats: s.seats.filter((x) => x.uid !== uid) }
  if (s.phase === 'over' || s.players[i].left) return null
  const m = structuredClone(s)
  m.players[i].left = true
  note(m, `${m.seats[i].name} 님이 나갔습니다.`)
  if (m.players.filter((p) => !p.left).length <= 1) return finish(m)
  return m.turn === i ? advance(m) : m
}

/** 끝난 뒤 같은 사람들로 대기실을 다시 연다. 나간 사람은 뺀다. */
export function reopen(s: FeastState): Lobby | null {
  if (s.phase !== 'over') return null
  return { phase: 'lobby', seats: s.seats.filter((_, i) => !s.players[i].left) }
}

// ── 차례 ───────────────────────────────────────────────────

const canAct = (s: FeastState): s is Match => s.phase === 'playing' && !s.discarding

/** 바구니 하나를 통째로 가져온다. */
export function takeBasket(s: FeastState, basket: number): Match | null {
  if (!canAct(s) || !s.baskets[basket]) return null
  const m = structuredClone(s)
  const got = m.baskets[basket]
  for (const g of got) m.players[m.turn].hand[g]++
  m.baskets[basket] = newBasket()
  note(m, `${m.seats[m.turn].name}: 바구니 ${got.map((g) => INGREDIENTS[g].icon).join('')}`)
  return settleHand(m)
}

/** 깔린 요리나 찜해 둔 요리를 만든다. */
export function cook(s: FeastState, dishId: number): Match | null {
  if (!canAct(s)) return null
  const m = structuredClone(s)
  const p = m.players[m.turn]
  const dish = DISHES[dishId]
  const kept = p.kept.indexOf(dishId)
  if (!dish || (kept < 0 && !m.table[dish.course].includes(dishId))) return null
  const pay = payment(p, dish)
  if (!pay) return null
  p.hand = p.hand.map((n, i) => n - pay[i])
  const before = tally(p)
  p.dishes.push(dishId)
  if (kept >= 0) p.kept.splice(kept, 1)
  else refill(m, dishId)
  note(m, `${m.seats[m.turn].name}: ${dish.name} 완성${dish.points ? ` (+${dish.points}점)` : ''}`)
  noteProgress(m, before)
  return advance(m)
}

/** 요리를 찜해 두고 소금 하나를 받는다. */
export function keep(s: FeastState, dishId: number): Match | null {
  if (!canAct(s)) return null
  const m = structuredClone(s)
  const p = m.players[m.turn]
  const dish = DISHES[dishId]
  if (!dish || p.kept.length >= KEEP_LIMIT || !m.table[dish.course].includes(dishId)) return null
  p.kept.push(dishId)
  p.hand[SALT]++
  refill(m, dishId)
  note(m, `${m.seats[m.turn].name}: ${dish.name} 찜 + 🧂`)
  return settleHand(m)
}

/** 한도를 넘은 재료를 하나 버린다. 한도에 맞으면 차례가 넘어간다. */
export function discard(s: FeastState, ingredient: number): Match | null {
  if (s.phase !== 'playing' || !s.discarding || !s.players[s.turn].hand[ingredient]) return null
  const m = structuredClone(s)
  m.players[m.turn].hand[ingredient]--
  return settleHand(m)
}

/** 자리를 비운 사람의 차례를 넘긴다. 버리던 중이면 많은 재료부터 덜어 낸다. */
export function skip(s: FeastState): Match | null {
  if (s.phase !== 'playing') return null
  const m = structuredClone(s)
  const { hand } = m.players[m.turn]
  while (sum(hand) > HAND_LIMIT) hand[hand.indexOf(Math.max(...hand))]--
  note(m, `${m.seats[m.turn].name} 님의 차례를 건너뛰었습니다.`)
  return advance(m)
}

function settleHand(m: Match): Match {
  m.discarding = handSize(m.players[m.turn]) > HAND_LIMIT
  return m.discarding ? m : advance(m)
}

function refill(m: Match, dishId: number) {
  const { course } = DISHES[dishId]
  const used = new Set([...m.table.flat(), ...m.players.flatMap((p) => [...p.dishes, ...p.kept])])
  const rest = DISHES.filter((d) => d.course === course && !used.has(d.id))
  const next = rest.length ? rest[Math.floor(Math.random() * rest.length)].id : null
  m.table[course] = m.table[course].map((id) => (id === dishId ? next : id))
}

/** 손님 맞이 → 마지막 바퀴 확인 → 다음 사람. */
function advance(m: Match): Match {
  m.discarding = false
  const p = m.players[m.turn]
  if (!p.left) {
    const t = tally(p)
    for (const g of m.guests.filter((x) => GUESTS[x].have(t) >= GUESTS[x].need)) {
      p.guests.push(g)
      note(m, `${GUESTS[g].icon} ${GUESTS[g].name} → ${m.seats[m.turn].name} (+${GUEST_POINTS}점)`)
    }
    m.guests = m.guests.filter((g) => !p.guests.includes(g))
    if (!m.lastRound && pointsOf(p) >= GOAL_POINTS) {
      m.lastRound = true
      note(m, `${m.seats[m.turn].name} 님이 ${GOAL_POINTS}점 도달! 이번 바퀴까지만 합니다.`)
    }
  }
  do {
    m.turn++
    if (m.turn === m.players.length) {
      if (m.lastRound) return finish(m)
      m.turn = 0
    }
  } while (m.players[m.turn].left)
  return m
}

/** 점수가 같으면 요리를 적게 만든 사람이 이긴다. */
function finish(m: Match): Match {
  const rank = (p: PlayerState) => (p.left ? -1 : pointsOf(p) * 100 - p.dishes.length)
  const best = Math.max(...m.players.map(rank))
  m.winners = m.players.flatMap((p, i) => (rank(p) === best ? [i] : []))
  m.phase = 'over'
  m.turn = 0
  m.discarding = false
  note(m, `잔치 끝! ${m.winners.map((i) => m.seats[i].name).join(', ')} 승리`)
  return m
}

/** 방금 만든 요리로 가까워졌지만 아직 오지 않은 손님을 적는다. */
function noteProgress(m: Match, before: Tally) {
  const now = tally(m.players[m.turn])
  const closer = m.guests
    .map((g) => GUESTS[g])
    .filter((g) => g.have(now) > g.have(before) && g.have(now) < g.need)
    .map((g) => `${g.icon} ${g.name} ${g.have(now)}/${g.need}`)
  if (closer.length) note(m, `${m.seats[m.turn].name}의 손님: ${closer.join(', ')}`)
}

function note(m: Match, text: string) {
  m.log = [...m.log, text].slice(-18)
}
