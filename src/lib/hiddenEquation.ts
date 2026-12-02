/**
 * 숨은 등식: 9칸짜리 숨은 등식을 신호(초록·노랑·빨강)를 받아 가며 맞히는 게임.
 * 화면과 분리한 순수 함수만 둔다.
 *
 * 칸에 들어가는 글자: 숫자 0~9와 + - * / ^ = (화면에는 × ÷ − 로 보인다).
 * 등식 규칙(출제하는 수식에만 적용, 추측은 아무 9칸이나 된다):
 * - = 는 정확히 1개, 양쪽 모두 식이 있어야 한다.
 * - 기호 두 개가 붙을 수 없고, 식은 숫자로 시작하고 숫자로 끝난다(음수 기호 없음).
 * - 두 자리 이상인 수는 0으로 시작할 수 없다(07 금지, 0 하나는 된다).
 * - 계산 순서: ^ (이어지면 오른쪽부터) → × ÷ (왼쪽부터) → + − (왼쪽부터).
 * - 나눗셈은 매번 나누어떨어져야 하고, 0으로 나눌 수 없다.
 * - 0의 0제곱은 쓸 수 없다. 0이 아닌 수의 0제곱은 1이다.
 * 계산은 BigInt로 해서 큰 거듭제곱도 정확하다.
 */

export const CELLS = 9
export const MAX_GUESSES = 10
export const DIGITS = '0123456789'
export const OPERATORS = '+-*/^'
export const SYMBOLS = DIGITS + OPERATORS + '='

export type Mark = 'g' | 'y' | 'r'

/** 화면에 보일 글자 */
export const glyph = (ch: string) => (ch === '*' ? '×' : ch === '/' ? '÷' : ch === '-' ? '−' : ch)

/** 키보드 입력 → 칸 글자. 칸에 못 넣는 글자면 null */
export function symbolOf(key: string): string | null {
  if (key === 'x' || key === 'X' || key === '×') return '*'
  if (key === '÷') return '/'
  if (key === '−') return '-'
  return key.length === 1 && SYMBOLS.includes(key) ? key : null
}

const isDigit = (ch: string) => ch >= '0' && ch <= '9'

const ZERO = BigInt(0)
const ONE = BigInt(1)
/** 밑이 2 이상일 때 지수 상한. 9칸 안에서 이보다 큰 지수로 참인 등식은 만들 수 없다. */
const MAX_EXPONENT = BigInt(256)

export type SideResult = { ok: true; value: bigint } | { ok: false; reason: string }

/** 등식 한쪽(= 없는 식)의 값. 규칙에 어긋나면 이유를 돌려준다. */
export function evaluate(expr: string): SideResult {
  if (expr.length === 0) return { ok: false, reason: '= 양쪽에 식이 있어야 해요.' }
  const nums: bigint[] = []
  const ops: string[] = []
  let i = 0
  while (i < expr.length) {
    // 숫자 자리
    if (!isDigit(expr[i])) {
      return { ok: false, reason: i === 0 ? '식은 숫자로 시작해야 해요.' : '기호 두 개를 붙여 쓸 수 없어요.' }
    }
    let j = i
    while (j < expr.length && isDigit(expr[j])) j += 1
    if (j - i > 1 && expr[i] === '0') return { ok: false, reason: '0으로 시작하는 수(예: 07)는 쓸 수 없어요.' }
    nums.push(BigInt(expr.slice(i, j)))
    if (j === expr.length) break
    // 기호 자리
    if (!OPERATORS.includes(expr[j])) return { ok: false, reason: '= 는 하나만 쓸 수 있어요.' }
    ops.push(expr[j])
    i = j + 1
    if (i === expr.length) return { ok: false, reason: '식은 숫자로 끝나야 해요.' }
  }

  // 1) 거듭제곱: 오른쪽부터
  for (let k = ops.length - 1; k >= 0; k -= 1) {
    if (ops[k] !== '^') continue
    const base = nums[k]
    const exp = nums[k + 1]
    if (base === ZERO && exp === ZERO) return { ok: false, reason: '0의 0제곱은 쓸 수 없어요.' }
    if (base > ONE && exp > MAX_EXPONENT) return { ok: false, reason: '수가 너무 커요.' }
    nums.splice(k, 2, base ** exp)
    ops.splice(k, 1)
  }
  // 2) 곱셈·나눗셈: 왼쪽부터
  for (let k = 0; k < ops.length; ) {
    const op = ops[k]
    if (op !== '*' && op !== '/') {
      k += 1
      continue
    }
    const a = nums[k]
    const b = nums[k + 1]
    let v: bigint
    if (op === '*') v = a * b
    else {
      if (b === ZERO) return { ok: false, reason: '0으로 나눌 수 없어요.' }
      if (a % b !== ZERO) return { ok: false, reason: '나눗셈은 나누어떨어져야 해요.' }
      v = a / b
    }
    nums.splice(k, 2, v)
    ops.splice(k, 1)
  }
  // 3) 덧셈·뺄셈: 왼쪽부터
  let value = nums[0]
  for (let k = 0; k < ops.length; k += 1) value = ops[k] === '+' ? value + nums[k + 1] : value - nums[k + 1]
  return { ok: true, value }
}

export type Check = { ok: true } | { ok: false; reason: string }

/** 출제할 수 있는 등식인지. 아니면 이유를 돌려준다. */
export function checkEquation(text: string): Check {
  if (text.length !== CELLS) return { ok: false, reason: `${CELLS}칸을 모두 채워 주세요.` }
  for (const ch of text) if (!SYMBOLS.includes(ch)) return { ok: false, reason: '쓸 수 없는 글자가 있어요.' }
  const sides = text.split('=')
  if (sides.length === 1) return { ok: false, reason: '= 가 하나 있어야 해요.' }
  if (sides.length > 2) return { ok: false, reason: '= 는 하나만 쓸 수 있어요.' }
  const left = evaluate(sides[0])
  if (!left.ok) return left
  const right = evaluate(sides[1])
  if (!right.ok) return right
  if (left.value !== right.value) {
    return { ok: false, reason: `양쪽 값이 달라요 (${left.value} ≠ ${right.value}).` }
  }
  return { ok: true }
}

export const isEquation = (text: string) => checkEquation(text).ok

/**
 * 추측 하나에 신호를 매긴다.
 * 초록을 먼저 칠하고, 남은 글자 수만큼 왼쪽부터 노랑, 나머지는 빨강.
 * 그래서 등식에 든 개수보다 많이 쓴 글자는 빨강이 섞인다.
 */
export function markGuess(answer: string, guess: string): Mark[] {
  const marks: Mark[] = Array(CELLS).fill('r')
  const left = new Map<string, number>()
  for (let i = 0; i < CELLS; i += 1) {
    if (guess[i] === answer[i]) marks[i] = 'g'
    else left.set(answer[i], (left.get(answer[i]) ?? 0) + 1)
  }
  for (let i = 0; i < CELLS; i += 1) {
    if (marks[i] === 'g') continue
    const n = left.get(guess[i]) ?? 0
    if (n > 0) {
      marks[i] = 'y'
      left.set(guess[i], n - 1)
    }
  }
  return marks
}

export const isSolved = (marks: Mark[]) => marks.length === CELLS && marks.every((m) => m === 'g')

export type Row = { guess: string; marks: Mark[] }

/** 키패드에 칠할 색: 글자마다 지금까지 받은 가장 좋은 신호 */
export function keyMarks(rows: Row[]): Record<string, Mark> {
  const rank: Record<Mark, number> = { r: 0, y: 1, g: 2 }
  const out: Record<string, Mark> = {}
  for (const row of rows) {
    for (let i = 0; i < row.guess.length; i += 1) {
      const ch = row.guess[i]
      const m = row.marks[i]
      if (!(ch in out) || rank[m] > rank[out[ch]]) out[ch] = m
    }
  }
  return out
}
