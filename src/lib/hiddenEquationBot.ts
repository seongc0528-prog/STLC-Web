import { CELLS, checkEquation } from './hiddenEquation'

/**
 * 숨은 등식 봇 출제기. 난이도는 하나: 사칙연산 + 거듭제곱 + 0제곱.
 *
 * 식은 항(곱셈·나눗셈 묶음)을 + − 로 이은 꼴로 쌓는다.
 * - 나눗셈은 그때까지의 항 값을 나누어떨어지게 하는 수로만 나눈다.
 * - 하는 일이 없는 연산(×1, ÷1, +0, −0, ^1, 1^n, 0^n, ×0)은 쓰지 않는다. 0제곱(예: 9^0)만은 일부러 넣는다.
 * - 모양: '식=값', '값=식'(예: 47=2^5+15), '식=식'(예: 3*8=4^2+8).
 * 만든 뒤에는 반드시 checkEquation 으로 다시 확인하고, 숫자 종류가 3개 미만이거나 양쪽이 똑같은 밋밋한 식은 버린다.
 */

type Rand = () => number

const int = (lo: number, hi: number, rand: Rand) => lo + Math.floor(rand() * (hi - lo + 1))
const pick = <T,>(list: readonly T[], rand: Rand): T => list[Math.floor(rand() * list.length)]

/** 이 확률로 거듭제곱이 들어간 식을 낸다 */
const POWER_RATE = 0.4
/** 거듭제곱이 들어갈 때 이 확률로 0제곱을 쓴다 */
const ZERO_POWER_RATE = 0.35

type Piece = { text: string; value: number }

/** 거듭제곱 인자 하나: 밑 2~9, 값이 너무 크지 않게 */
function powerFactor(zero: boolean, rand: Rand): Piece {
  const base = int(2, 9, rand)
  if (zero) return { text: `${base}^0`, value: 1 }
  const maxExp = base <= 3 ? 6 : base <= 5 ? 4 : 3
  const exp = int(2, maxExp, rand)
  return { text: `${base}^${exp}`, value: base ** exp }
}

/** 보통 수 하나 */
function plainNumber(rand: Rand) {
  const r = rand()
  return r < 0.5 ? int(2, 9, rand) : r < 0.85 ? int(10, 99, rand) : int(100, 999, rand)
}

/** 곱셈·나눗셈으로 이은 항 하나. power가 'zero' | 'pow' 면 그 인자를 하나 넣는다. */
function term(ops: number, power: 'none' | 'pow' | 'zero', rand: Rand): Piece {
  const powerAt = power === 'none' ? -1 : int(0, ops, rand)
  const factor = (k: number): Piece =>
    k === powerAt ? powerFactor(power === 'zero', rand) : (() => {
      const n = plainNumber(rand)
      return { text: String(n), value: n }
    })()

  let { text, value } = factor(0)
  for (let k = 1; k <= ops; k += 1) {
    const want = rand() < 0.45 ? '/' : '*'
    if (want === '/' && k !== powerAt) {
      const divisors = []
      for (let d = 2; d <= 12; d += 1) if (value % d === 0 && value / d > 1) divisors.push(d)
      if (divisors.length > 0) {
        const d = pick(divisors, rand)
        text += `/${d}`
        value /= d
        continue
      }
    }
    // 곱셈은 작은 수로
    const f = k === powerAt ? powerFactor(power === 'zero', rand) : (() => {
      const n = int(2, 12, rand)
      return { text: String(n), value: n }
    })()
    text += `*${f.text}`
    value *= f.value
  }
  return { text, value }
}

/** + − 로 항을 이은 식. 연산자 수는 1~3개. */
function expression(power: 'none' | 'pow' | 'zero', rand: Rand): Piece {
  const opCount = pick([1, 1, 2, 2, 2, 3], rand)
  // 연산자를 항 안(× ÷)과 항 사이(+ −)로 나눈다
  const terms: number[] = [0] // 항마다 안쪽 연산자 수
  for (let k = 0; k < opCount; k += 1) {
    if (rand() < 0.5) terms.push(0)
    else terms[int(0, terms.length - 1, rand)] += 1
  }
  // 거듭제곱 자체도 연산자 하나라, 거듭제곱 항은 안쪽 연산을 하나 줄인다
  const powerTerm = power === 'none' ? -1 : int(0, terms.length - 1, rand)
  let text = ''
  let value = 0
  terms.forEach((inner, t) => {
    const isPow = t === powerTerm
    const piece = isPow && inner === 0 ? powerFactor(power === 'zero', rand) : term(isPow ? inner - 1 : inner, isPow ? power : 'none', rand)
    if (t === 0) {
      text = piece.text
      value = piece.value
    } else if (rand() < 0.5) {
      text += `+${piece.text}`
      value += piece.value
    } else {
      text += `-${piece.text}`
      value -= piece.value
    }
  })
  return { text, value }
}

/** 값 v가 되는 짧은 식 하나(식=식 모양의 오른쪽). */
function twoNumberExpression(v: number, rand: Rand): string | null {
  const op = pick(['+', '-', '*', '/'] as const, rand)
  if (op === '+') {
    if (v < 2) return null
    const a = int(1, v - 1, rand)
    return `${a}+${v - a}`
  }
  if (op === '-') {
    const b = int(1, 30, rand)
    return `${v + b}-${b}`
  }
  if (op === '*') {
    const ds = []
    for (let d = 2; d * d <= v; d += 1) if (v % d === 0) ds.push(d)
    if (ds.length === 0) return null
    const d = pick(ds, rand)
    return rand() < 0.5 ? `${d}*${v / d}` : `${v / d}*${d}`
  }
  const d = int(2, 9, rand)
  return v > 0 ? `${v * d}/${d}` : null
}

const distinctDigits = (text: string) => new Set([...text].filter((c) => c >= '0' && c <= '9')).size

/** 쓸모없는 연산(×1, ÷1, +0, −0, ×0, ^1, 1^n, 0^n)이 있는지 */
function hasDullOp(text: string) {
  return /[*/]1(?![0-9])|[+\-*]0(?![0-9])|\^1(?![0-9])|(^|[^0-9])[01]\^/.test(text) || /(^|[^0-9])0[*/]/.test(text)
}

/** 봇이 낼 등식 하나 */
export function generateEquation(rand: Rand = Math.random): string {
  const power = rand() < POWER_RATE ? (rand() < ZERO_POWER_RATE ? 'zero' : 'pow') : 'none'
  for (let attempt = 0; attempt < 50000; attempt += 1) {
    const left = expression(power, rand)
    if (left.value < 0 || !Number.isInteger(left.value)) continue
    let text: string
    const room = CELLS - 1 - left.text.length
    if (room <= 0) continue
    const shape = rand()
    if (String(left.value).length === room) {
      // 식=값 또는 값=식
      text = shape < 0.3 ? `${left.value}=${left.text}` : `${left.text}=${left.value}`
    } else {
      const right = twoNumberExpression(left.value, rand)
      if (!right || right.length !== room) continue
      text = rand() < 0.5 ? `${left.text}=${right}` : `${right}=${left.text}`
    }
    if (text.length !== CELLS || !checkEquation(text).ok) continue
    const [a, b] = text.split('=')
    if (a === b || distinctDigits(text) < 3 || hasDullOp(text)) continue
    return text
  }
  // 오지 않는 길이지만, 혹시 몰라 검증된 예비 식
  return power === 'none' ? '125-79=46' : '47=2^5+15'
}
