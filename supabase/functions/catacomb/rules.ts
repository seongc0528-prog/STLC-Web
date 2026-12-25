/**
 * 카타콤 규칙. 서버(이 폴더의 index.ts)가 계산하고, 화면은 상수·타입·점수 계산만 가져다 쓴다.
 *
 * State 에는 모두의 비밀이 들어 있다. 브라우저에는 반드시 viewFor() 를 거친 View 만 보낸다.
 * 동작은 apply(판, 누른 사람, 동작, 멈춘 시간) → 새 판, 할 수 없으면 null.
 */

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const GOAL = 7
export const SET_BONUS = 3
export const FIRST_BONUS = 4
export const DONE_BONUS = 2
const START_SILVER = 2
const START_HAND = 4
/** 이만큼 멈춰 있으면 대신 넘기기·방 비우기를 받아 준다. */
export const SKIP_AFTER_MS = 90_000
export const CLEAR_AFTER_MS = 180_000

export const [ASSASSIN, THIEF, MAGICIAN, KING, BISHOP, MERCHANT, ARCHITECT, GENERAL] = [1, 2, 3, 4, 5, 6, 7, 8]

/** ROLES[번호]. type 은 은을 받는 건물 종류. */
export const ROLES: { name: string; icon: string; text: string; type?: number }[] = [
  { name: '', icon: '', text: '' },
  { name: '암살자', icon: '🗡️', text: '직업 하나를 지목해 이번 라운드를 쉬게 해요.' },
  { name: '도둑', icon: '🥷', text: '직업 하나를 지목해, 그 사람의 차례가 오면 은을 모두 가져와요.' },
  { name: '마술사', icon: '🪄', text: '손의 카드를 남과 통째로 바꾸거나, 원하는 만큼 더미에서 새로 바꿔요.' },
  { name: '왕', icon: '👑', text: '왕관을 받아 다음 라운드에 먼저 골라요. 왕의 건물마다 은 1.', type: 0 },
  { name: '주교', icon: '📿', text: '내 건물이 부서지지 않아요. 주교의 건물마다 은 1.', type: 1 },
  { name: '상인', icon: '⚖️', text: '은 1개를 더 받아요. 상인의 건물마다 은 1.', type: 2 },
  { name: '건축가', icon: '📐', text: '카드 2장을 더 뽑고, 세 채까지 지어요.' },
  { name: '장군', icon: '🛡️', text: '비용보다 은 1개 적게 내고 남의 건물 하나를 부숴요. 장군의 건물마다 은 1.', type: 3 },
]

export const SPECIAL = 4
export const TYPES = [
  { name: '왕', color: '#a16207', tint: '#fdf6dc' },
  { name: '주교', color: '#2563a8', tint: '#e6f0fa' },
  { name: '상인', color: '#2e7d32', tint: '#e9f5ea' },
  { name: '장군', color: '#b23b3b', tint: '#fbeaea' },
  { name: '특수', color: '#7440a0', tint: '#f3ebfa' },
] as const

export type Card = { id: number; name: string; icon: string; type: number; cost: number; key?: string; text?: string; verse?: string }

/** 비용 1~5 짜리의 장수 */
const COPIES = [2, 3, 3, 3, 2]
const COMMON: [string, string][][] = [
  [['왕의 못', '💧'], ['왕의 동산', '🌳'], ['재판하는 주랑', '🏛️'], ['레바논 나무 궁', '🌲'], ['상아궁', '🏰']],
  [['기도처', '🙏'], ['돌 제단', '🪨'], ['회당', '📜'], ['선지자의 집', '🏠'], ['성전 곳간', '🏺']],
  [['천막 가게', '⛺'], ['토기장이 집', '🏺'], ['포도즙 틀', '🍇'], ['생선 시장', '🐟'], ['욥바 항구', '⛵']],
  [['파수막', '🔥'], ['망대', '🗼'], ['병기고', '⚔️'], ['병거성', '🐎'], ['요새', '🏯']],
]

const SPECIALS: Omit<Card, 'id' | 'type'>[] = [
  { key: 'manger', name: '베들레헴 마구간', icon: '⭐', cost: 1, text: '끝날 때 3점.', verse: '눅 2:7' },
  { key: 'rahab', name: '라합의 집', icon: '🧵', cost: 2, text: '이 집과 내 가장 싼 건물은 부서지지 않아요.', verse: '수 6:25' },
  { key: 'jericho', name: '여리고 성벽', icon: '🎺', cost: 3, text: '끝날 때 5점. 장군이 은 없이 부술 수 있어요.', verse: '수 6:20' },
  { key: 'well', name: '야곱의 우물', icon: '🪣', cost: 3, text: '차례를 시작할 때 손이 비었으면 카드 2장을 받아요.', verse: '요 4:6' },
  { key: 'tabernacle', name: '성막', icon: '⛺', cost: 3, text: '부서지면 버려지지 않고 손으로 돌아와요.', verse: '출 40:36' },
  { key: 'siloam', name: '실로암 못', icon: '👁️', cost: 3, text: '차례마다 한 사람의 손을 볼 수 있어요.', verse: '요 9:7' },
  { key: 'bethesda', name: '베데스다 못', icon: '🌊', cost: 4, text: '라운드에서 가장 먼저 차례를 하면 은 2개를 받아요.', verse: '요 5:2' },
  { key: 'refuge', name: '도피성', icon: '🕊️', cost: 4, text: '암살자에게 지목돼도 라운드 끝에 은 2개를 받아요.', verse: '민 35:11' },
  { key: 'granary', name: '요셉의 곡식 창고', icon: '🌾', cost: 4, text: '도둑을 맞아도 은 3개는 남아요.', verse: '창 41:49' },
  { key: 'upper', name: '마가의 다락방', icon: '🕯️', cost: 4, text: '지을 때 모두 카드 1장, 나는 2장을 받아요.', verse: '행 1:13' },
  { key: 'babel', name: '바벨탑', icon: '🌀', cost: 4, text: `끝날 때 8점. 내가 가장 먼저 ${GOAL}채를 지었다면 0점.`, verse: '창 11:4' },
  { key: 'susa', name: '수산 궁', icon: '🔱', cost: 5, text: '지으면 왕관을 받아요.', verse: '에 5:2' },
  { key: 'nehemiah', name: '느헤미야의 성벽', icon: '🧱', cost: 5, text: '지은 차례에 한 채를 더 지을 수 있어요.', verse: '느 6:15' },
  { key: 'temple', name: '솔로몬 성전', icon: '✨', cost: 6, text: '끝날 때 다섯 종류를 다 모았으면 3점 더.', verse: '왕상 6:22' },
]

export const CARDS: Card[] = [
  ...COMMON.flatMap((names, type) =>
    names.flatMap(([name, icon], i) => Array.from({ length: COPIES[i] }, () => ({ name, icon, type, cost: i + 1 }))),
  ),
  ...SPECIALS.map((s) => ({ ...s, type: SPECIAL })),
].map((c, id) => ({ id, ...c }))

export type Seat = { uid: string; name: string }
type Player = {
  silver: number
  hand: number[]
  built: number[]
  left: boolean
  /** 이번 라운드에 고른 직업(비밀) */
  roles: number[]
  /** 그중 차례가 와서 드러난 직업 */
  shown: number[]
  /** 내가 고르고 넘긴 직업들. 추리에 쓰라고 본인에게만 다시 보여 준다 */
  passed: number[]
}
type Step = { who: number; act: 'take' | 'toss' }
type Turn = {
  gathered: boolean
  builds: number
  ability: boolean
  income: boolean
  peeked: boolean
  options: number[] | null
  peek: { player: number; hand: number[] } | null
}
export type Lobby = { phase: 'lobby'; seats: Seat[] }
export type Match = {
  phase: 'playing' | 'over'
  seats: Seat[]
  players: Player[]
  deck: number[]
  discard: number[]
  crown: number
  /** 이번 라운드에 산 사람이 왕관을 가져갔는지 */
  crowned: boolean
  round: number
  stage: 'pick' | 'turn'
  steps: Step[]
  pool: number[]
  down: number[]
  up: number[]
  /** 지금 불린 직업 번호와 차례인 사람 */
  called: number
  actor: number
  anyoneActed: boolean
  turn: Turn
  killed: number
  robbed: number
  thief: number
  /** 가장 먼저 다 지은 사람. 없으면 -1 */
  first: number
  winners: number[]
  log: string[]
}
export type State = Lobby | Match

export const EMPTY_ROOM: Lobby = { phase: 'lobby', seats: [] }

export type Action =
  | { type: 'sit' | 'start' | 'leave' | 'reopen' | 'clear' | 'skip' | 'silver' | 'draw' | 'income' | 'end' }
  | { type: 'pick' | 'kill' | 'rob'; role: number }
  | { type: 'choose' | 'build'; card: number }
  | { type: 'swap' | 'peek'; player: number }
  | { type: 'redraw'; cards: number[] }
  | { type: 'destroy'; player: number; card: number }

const rand = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n

function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const without = (a: number[], x: number) => a.filter((y) => y !== x)

// ── 화면도 함께 쓰는 계산 ──────────────────────────────────

export const has = (built: number[], key: string) => built.some((id) => CARDS[id].key === key)
export const sameNameBuilt = (built: number[], card: number) => built.some((id) => CARDS[id].name === CARDS[card].name)
export const incomeOf = (built: number[], role: number) =>
  ROLES[role].type === undefined ? 0 : built.filter((id) => CARDS[id].type === ROLES[role].type).length

/** 장군이 이 건물을 부수는 데 드는 은. 부술 수 없으면 null. bishop 은 살아 있는 주교인지. */
export function destroyCost(built: number[], card: number, bishop: boolean): number | null {
  if (bishop || built.length >= GOAL || !built.includes(card)) return null
  const { key, cost } = CARDS[card]
  if (has(built, 'rahab')) {
    const others = built.filter((id) => CARDS[id].key !== 'rahab')
    const cheapest = others.reduce((a, b) => (CARDS[b].cost < CARDS[a].cost ? b : a), others[0])
    if (key === 'rahab' || card === cheapest) return null
  }
  return key === 'jericho' ? 0 : cost - 1
}

/** 건물 하나의 점수. five: 다섯 종류를 다 모았는지, first: 가장 먼저 다 지은 사람인지. */
function cardPoints(id: number, five: boolean, first: boolean): number {
  const { key, cost } = CARDS[id]
  if (key === 'manger') return 3
  if (key === 'jericho') return 5
  if (key === 'babel') return first ? 0 : 8
  if (key === 'temple') return cost + (five ? 3 : 0)
  return cost
}

export function score(built: number[], first: boolean) {
  const types = new Set(built.map((id) => CARDS[id].type)).size
  const buildings = built.reduce((n, id) => n + cardPoints(id, types === 5, first), 0)
  const set = types === 5 ? SET_BONUS : 0
  const done = built.length < GOAL ? 0 : first ? FIRST_BONUS : DONE_BONUS
  return { buildings, set, done, types, total: buildings + set + done }
}

// ── 동작 ───────────────────────────────────────────────────

export function apply(s: State, me: Seat, a: Action, idleMs: number): State | null {
  const i = s.seats.findIndex((x) => x.uid === me.uid)
  if (a.type === 'clear') return s.seats.length > 0 && idleMs >= CLEAR_AFTER_MS ? EMPTY_ROOM : null

  if (s.phase === 'lobby') {
    if (a.type === 'sit') return i < 0 && s.seats.length < MAX_PLAYERS ? { ...s, seats: [...s.seats, me] } : null
    if (i < 0) return null
    if (a.type === 'leave') return { ...s, seats: s.seats.filter((x) => x.uid !== me.uid) }
    if (a.type === 'start') return s.seats.length >= MIN_PLAYERS ? start(s.seats) : null
    return null
  }
  if (s.phase === 'over') {
    return a.type === 'reopen' ? { phase: 'lobby', seats: s.seats.filter((_, k) => !s.players[k].left) } : null
  }

  if (i < 0 || s.players[i].left) return null
  const m = structuredClone(s)
  if (a.type === 'leave') return leave(m, i)
  if (a.type === 'skip') return idleMs >= SKIP_AFTER_MS && current(m) !== i ? skip(m) : null
  if (current(m) !== i) return null
  if (m.stage === 'pick') return a.type === 'pick' ? pick(m, a.role) : null
  return act(m, i, a)
}

/** 지금 모두가 기다리는 사람 */
const current = (m: Match) => (m.stage === 'pick' ? m.steps[0].who : m.actor)
const newTurn = (role: number): Turn => ({
  gathered: false,
  builds: role === ARCHITECT ? 3 : 1,
  ability: false,
  income: false,
  peeked: false,
  options: null,
  peek: null,
})

function start(lobby: Seat[]): Match {
  const seats = shuffle(lobby)
  const m: Match = {
    phase: 'playing',
    seats,
    players: seats.map(() => ({ silver: START_SILVER, hand: [], built: [], left: false, roles: [], shown: [], passed: [] })),
    deck: shuffle(CARDS.map((c) => c.id)),
    discard: [],
    crown: 0,
    crowned: false,
    round: 0,
    stage: 'pick',
    steps: [],
    pool: [],
    down: [],
    up: [],
    called: 0,
    actor: 0,
    anyoneActed: false,
    turn: newTurn(0),
    killed: 0,
    robbed: 0,
    thief: -1,
    first: -1,
    winners: [],
    log: [],
  }
  for (const p of m.players) p.hand = take(m, START_HAND)
  return startRound(m)
}

function startRound(m: Match): Match {
  while (m.players[m.crown].left) m.crown = (m.crown + 1) % m.players.length
  const order = m.players.map((_, k) => (m.crown + k) % m.players.length).filter((k) => !m.players[k].left)
  const n = order.length
  for (const p of m.players) Object.assign(p, { roles: [], shown: [], passed: [] })
  Object.assign(m, { round: m.round + 1, stage: 'pick', called: 0, crowned: false, anyoneActed: false, killed: 0, robbed: 0, thief: -1 })
  m.turn = newTurn(0)

  const roles = shuffle([1, 2, 3, 4, 5, 6, 7, 8])
  // 왕은 보이게 빼지 않는다. 빠지면 왕관이 늘 같은 사람에게 머문다
  m.up = roles.filter((r) => r !== KING).slice(0, n === 4 ? 2 : n === 5 ? 1 : 0)
  const rest = roles.filter((r) => !m.up.includes(r))
  m.down = rest.slice(0, 1)
  m.pool = rest.slice(1).sort((a, b) => a - b)

  const take = (who: number): Step => ({ who, act: 'take' })
  const toss = (who: number): Step => ({ who, act: 'toss' })
  const [a, b] = order
  m.steps =
    n === 2
      ? [take(a), take(b), toss(b), take(a), toss(a), take(b)]
      : n === 3
        ? [...order, ...order].map(take)
        : order.map(take)
  note(m, `── ${m.round}라운드 · 왕관 ${m.seats[m.crown].name} ──`)
  return m
}

function pick(m: Match, role: number): Match | null {
  const [step, ...rest] = m.steps
  if (!m.pool.includes(role)) return null
  const p = m.players[step.who]
  m.pool = without(m.pool, role)
  if (step.act === 'take') p.roles = [...p.roles, role].sort((a, b) => a - b)
  p.passed = [...m.pool]
  m.steps = rest
  // 일곱째로 고르는 사람은 엎어 둔 한 장까지 보고 고른다(7·8인)
  if (m.pool.length === 1 && m.down.length && rest.length) {
    m.pool = [...m.pool, ...m.down].sort((a, b) => a - b)
    m.down = []
  }
  return settlePicks(m)
}

/** 나간 사람의 몫은 무작위로 고르고, 다 골랐으면 직업을 부르기 시작한다. */
function settlePicks(m: Match): Match {
  if (!m.steps.length) {
    m.stage = 'turn'
    return callNext(m)
  }
  return m.players[m.steps[0].who].left ? pick(m, m.pool[rand(m.pool.length)])! : m
}

/** 다음 직업을 부른다. 지목당했거나 주인이 없는 직업은 티 나지 않게 똑같이 지나간다. */
function callNext(m: Match): Match {
  while (m.called < 8) {
    m.called++
    const who = m.players.findIndex((p) => !p.left && p.roles.includes(m.called))
    if (who >= 0 && m.called !== m.killed) return beginTurn(m, who)
  }
  return endRound(m)
}

function beginTurn(m: Match, i: number): Match {
  const p = m.players[i]
  const { name } = m.seats[i]
  const role = m.called
  m.actor = i
  m.turn = newTurn(role)
  p.shown.push(role)
  note(m, `${ROLES[role].icon} ${ROLES[role].name}: ${name}`)

  if (role === m.robbed && m.thief !== i && !m.players[m.thief].left) {
    const loot = Math.max(0, p.silver - (has(p.built, 'granary') ? 3 : 0))
    p.silver -= loot
    m.players[m.thief].silver += loot
    note(m, `${m.seats[m.thief].name}: ${name}에게서 은 ${loot}개를 훔침`)
  }
  if (!m.anyoneActed && has(p.built, 'bethesda')) {
    p.silver += 2
    note(m, `${name}: 베데스다 못 은 +2`)
  }
  m.anyoneActed = true
  if (!p.hand.length && has(p.built, 'well')) {
    p.hand.push(...take(m, 2))
    note(m, `${name}: 야곱의 우물 카드 +2`)
  }
  if (role === KING) giveCrown(m, i)
  if (role === MERCHANT) p.silver++
  return m
}

function giveCrown(m: Match, i: number) {
  m.crown = i
  m.crowned = true
}

function act(m: Match, i: number, a: Action): Match | null {
  const p = m.players[i]
  const t = m.turn
  const { name } = m.seats[i]
  const role = m.called

  if (t.options) {
    if (a.type !== 'choose' || !t.options.includes(a.card)) return null
    p.hand.push(a.card)
    m.discard.push(...without(t.options, a.card))
    t.options = null
    return gathered(m, p)
  }

  switch (a.type) {
    case 'silver':
      if (t.gathered) return null
      p.silver += 2
      note(m, `${name}: 은 2개 받음`)
      return gathered(m, p)

    case 'draw': {
      if (t.gathered) return null
      const options = take(m, 2)
      if (!options.length) return null
      note(m, `${name}: 카드 뽑음`)
      t.options = options
      return m
    }

    case 'income':
      if (t.income || ROLES[role].type === undefined) return null
      collect(m, p, name)
      return m

    case 'build': {
      const card = CARDS[a.card]
      if (!t.gathered || !t.builds || !p.hand.includes(a.card) || p.silver < card.cost || sameNameBuilt(p.built, a.card)) return null
      p.hand = without(p.hand, a.card)
      p.silver -= card.cost
      p.built.push(a.card)
      t.builds--
      note(m, `${name}: ${card.icon} ${card.name} 지음 (${p.built.length}/${GOAL})`)
      if (card.key === 'nehemiah') t.builds++
      if (card.key === 'susa') giveCrown(m, i)
      if (card.key === 'upper') {
        m.players.forEach((q, k) => {
          if (!q.left) q.hand.push(...take(m, k === i ? 2 : 1))
        })
      }
      if (p.built.length === GOAL && m.first < 0) {
        m.first = i
        note(m, `🏁 ${name} 님이 ${GOAL}채를 지었어요! 이번 라운드까지만 합니다.`)
      }
      return m
    }

    case 'kill':
      if (role !== ASSASSIN || t.ability || !canTarget(m, p, a.role)) return null
      t.ability = true
      m.killed = a.role
      note(m, `${name}: ${ROLES[a.role].name} 지목 (이번 라운드 쉼)`)
      return m

    case 'rob':
      if (role !== THIEF || t.ability || !canTarget(m, p, a.role) || a.role === m.killed) return null
      t.ability = true
      m.robbed = a.role
      m.thief = i
      note(m, `${name}: ${ROLES[a.role].name}의 은을 노림`)
      return m

    case 'swap': {
      const other = m.players[a.player]
      if (role !== MAGICIAN || t.ability || !other || other.left || a.player === i) return null
      t.ability = true
      ;[p.hand, other.hand] = [other.hand, p.hand]
      note(m, `${name}: ${m.seats[a.player].name}와 손의 카드를 바꿈`)
      return m
    }

    case 'redraw': {
      const cards = Array.isArray(a.cards) ? [...new Set(a.cards)] : []
      if (role !== MAGICIAN || t.ability || !cards.length || !cards.every((c) => p.hand.includes(c))) return null
      t.ability = true
      p.hand = p.hand.filter((c) => !cards.includes(c))
      const fresh = take(m, cards.length)
      p.hand.push(...fresh)
      m.discard.push(...cards)
      note(m, `${name}: 카드 ${cards.length}장을 새로 바꿈`)
      return m
    }

    case 'destroy': {
      const target = m.players[a.player]
      if (role !== GENERAL || t.ability || !target || target.left || a.player === i) return null
      // 암살당한 주교는 건물을 지키지 못한다. 살아 있었다면 이미 드러났다
      const cost = destroyCost(target.built, a.card, target.shown.includes(BISHOP))
      if (cost === null || p.silver < cost) return null
      t.ability = true
      p.silver -= cost
      target.built = without(target.built, a.card)
      const card = CARDS[a.card]
      if (card.key === 'tabernacle') target.hand.push(a.card)
      else m.discard.push(a.card)
      note(m, `${name}: ${m.seats[a.player].name}의 ${card.icon} ${card.name} 부숨`)
      return m
    }

    case 'peek': {
      const target = m.players[a.player]
      if (t.peeked || !has(p.built, 'siloam') || !target || target.left || a.player === i) return null
      t.peeked = true
      t.peek = { player: a.player, hand: [...target.hand] }
      note(m, `${name}: 실로암 못으로 ${m.seats[a.player].name}의 손을 봄`)
      return m
    }

    case 'end':
      return t.gathered ? endTurn(m) : null

    default:
      return null
  }
}

const canTarget = (m: Match, p: Player, role: number) =>
  Number.isInteger(role) && role > m.called && role <= 8 && !m.up.includes(role) && !p.roles.includes(role)

function gathered(m: Match, p: Player): Match {
  m.turn.gathered = true
  if (m.called === ARCHITECT) p.hand.push(...take(m, 2))
  return m
}

function collect(m: Match, p: Player, name: string) {
  m.turn.income = true
  const n = incomeOf(p.built, m.called)
  p.silver += n
  if (n) note(m, `${name}: ${ROLES[m.called].name}의 건물에서 은 ${n}개`)
}

/** 받지 않은 건물 수입은 잊지 않게 여기서 챙겨 준다. */
function endTurn(m: Match): Match {
  const p = m.players[m.actor]
  if (!m.turn.income && ROLES[m.called].type !== undefined && !p.left) collect(m, p, m.seats[m.actor].name)
  m.turn = newTurn(0)
  return callNext(m)
}

function endRound(m: Match): Match {
  const victim = m.killed ? m.players.findIndex((p) => !p.left && p.roles.includes(m.killed)) : -1
  if (victim >= 0) {
    const { name } = m.seats[victim]
    note(m, `지목당해 쉰 ${ROLES[m.killed].name}: ${name}`)
    if (m.killed === KING && !m.crowned) m.crown = victim
    if (has(m.players[victim].built, 'refuge')) {
      m.players[victim].silver += 2
      note(m, `${name}: 도피성 은 +2`)
    }
  }
  return m.first >= 0 ? finish(m) : startRound(m)
}

/** 멈춘 사람 대신: 직업은 무작위로, 차례는 은만 받고 넘긴다. */
function skip(m: Match): Match {
  note(m, `${m.seats[current(m)].name} 님을 대신 넘겼어요.`)
  if (m.stage === 'pick') return pick(m, m.pool[rand(m.pool.length)])!
  const p = m.players[m.actor]
  if (m.turn.options) {
    const [keep, ...rest] = m.turn.options
    p.hand.push(keep)
    m.discard.push(...rest)
  } else if (!m.turn.gathered) p.silver += 2
  return endTurn(m)
}

function leave(m: Match, i: number): Match {
  const p = m.players[i]
  const waiting = current(m) === i
  p.left = true
  m.discard.push(...p.hand)
  p.hand = []
  if (waiting && m.turn.options) {
    m.discard.push(...m.turn.options)
    m.turn.options = null
  }
  note(m, `${m.seats[i].name} 님이 나갔습니다.`)
  if (m.players.filter((x) => !x.left).length < 2) return finish(m)
  if (!waiting) return m
  if (m.stage === 'pick') return settlePicks(m)
  return endTurn(m)
}

/** 점수가 같으면 은이 많은 사람이 이긴다. */
function finish(m: Match): Match {
  const rank = m.players.map((p, i) => (p.left ? -1 : score(p.built, m.first === i).total * 1000 + p.silver))
  const best = Math.max(...rank)
  m.winners = rank.flatMap((r, i) => (r === best ? [i] : []))
  m.phase = 'over'
  m.turn = newTurn(0)
  note(m, `끝! ${m.winners.map((i) => m.seats[i].name).join(', ')} 승리`)
  return m
}

/** 더미에서 n장. 떨어지면 버린 카드를 섞어 다시 쓴다. */
function take(m: Match, n: number): number[] {
  if (m.deck.length < n) {
    m.deck = [...m.deck, ...shuffle(m.discard)]
    m.discard = []
  }
  return m.deck.splice(0, n)
}

/** 모두가 보는 기록이다. 뽑은 카드나 고른 직업을 적지 않는다. */
function note(m: Match, text: string) {
  m.log = [...m.log, text].slice(-40)
}

// ── 보는 사람에 맞춰 가린 판 ───────────────────────────────

export type PlayerView = { silver: number; cards: number; built: number[]; left: boolean; shown: number[]; picked: number }
export type MatchView = {
  phase: 'playing' | 'over'
  seats: { name: string }[]
  players: PlayerView[]
  crown: number
  round: number
  stage: 'pick' | 'turn'
  /** 지금 모두가 기다리는 사람 */
  current: number
  pickAct: 'take' | 'toss'
  up: number[]
  called: number
  killed: number
  robbed: number
  first: number
  winners: number[]
  log: string[]
  turn: { gathered: boolean; builds: number; ability: boolean; income: boolean; peeked: boolean; choosing: boolean }
  /** 내 비밀. 구경하는 사람은 null */
  me: null | {
    index: number
    hand: number[]
    roles: number[]
    passed: number[]
    pool: number[] | null
    options: number[] | null
    peek: { player: number; hand: number[] } | null
  }
}
export type LobbyView = { phase: 'lobby'; seats: { name: string }[]; me: { index: number } | null }
export type View = LobbyView | MatchView

/** 필요한 것만 하나씩 옮겨 적는다. 판을 펼쳐(...) 담으면 비밀이 딸려 간다. */
export function viewFor(s: State, uid: string): View {
  const i = s.seats.findIndex((x) => x.uid === uid)
  const seats = s.seats.map((x) => ({ name: x.name }))
  if (s.phase === 'lobby') return { phase: 'lobby', seats, me: i < 0 ? null : { index: i } }

  const t = s.turn
  const playing = s.phase === 'playing'
  const now = playing ? current(s) : -1
  const mine = i >= 0 ? s.players[i] : null
  return {
    phase: s.phase,
    seats,
    players: s.players.map((p) => ({
      silver: p.silver,
      cards: p.hand.length,
      built: p.built,
      left: p.left,
      shown: p.shown,
      picked: p.roles.length,
    })),
    crown: s.crown,
    round: s.round,
    stage: s.stage,
    current: now,
    pickAct: s.steps[0]?.act ?? 'take',
    up: s.up,
    called: s.called,
    killed: s.killed,
    robbed: s.robbed,
    first: s.first,
    winners: s.winners,
    log: s.log,
    turn: {
      gathered: t.gathered,
      builds: t.builds,
      ability: t.ability,
      income: t.income,
      peeked: t.peeked,
      choosing: t.options !== null,
    },
    me: mine && {
      index: i,
      hand: mine.hand,
      roles: mine.roles,
      passed: mine.passed,
      pool: playing && s.stage === 'pick' && now === i ? s.pool : null,
      options: now === i ? t.options : null,
      peek: now === i ? t.peek : null,
    },
  }
}
