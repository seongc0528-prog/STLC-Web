import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { MAX_GUESSES } from '@/lib/hiddenEquation'
import { PageHero } from '@/components/PageHero'
import { HiddenEquationGame } from './HiddenEquationGame'

export const metadata: Metadata = {
  title: '숨은 등식',
  description: '9칸짜리 숨은 등식을 초록·노랑·빨강 신호로 추리해 맞히는 게임. 혼자 봇이 낸 등식을 맞히거나 둘이서 겨룹니다.',
}

const RULES: [string, string][] = [
  ['등식', '9칸짜리 등식이 숨어 있습니다. 칸마다 숫자 0~9나 기호 + − × ÷ ^(거듭제곱) = 중 하나가 들어가고, 같은 글자를 여러 번 쓸 수 있습니다. 예: 47=2^5+15'],
  ['등식의 조건', '= 는 꼭 하나이고 양쪽 값이 같아야 합니다. 기호 두 개를 붙여 쓸 수 없고, 식은 숫자로 시작하고 숫자로 끝납니다. 07처럼 0으로 시작하는 수는 쓸 수 없습니다(0 하나는 됩니다).'],
  ['계산 순서', '거듭제곱(^)을 먼저, 그다음 곱셈·나눗셈, 마지막에 덧셈·뺄셈을 왼쪽부터 계산합니다. 2+3×4는 14입니다. 거듭제곱이 이어지면 오른쪽부터 계산합니다.'],
  ['나눗셈', '나눗셈은 매번 나누어떨어져야 합니다. 0으로는 나눌 수 없습니다.'],
  ['0제곱', '0이 아닌 수의 0제곱은 1입니다. 예: 9^0 = 1. 0의 0제곱은 쓸 수 없습니다.'],
  ['추측', '아무 숫자·기호나 9칸을 채워 냅니다. 계산이 맞지 않아도, 기호가 붙어 있어도 낼 수 있습니다.'],
  ['신호', '초록은 그 자리에 그 글자, 노랑은 등식에 있지만 다른 자리, 빨강은 등식에 없는 글자입니다. 등식에 든 개수보다 많이 쓴 글자는 초록을 먼저 칠하고, 노랑은 왼쪽부터 칠한 뒤 나머지를 빨강으로 칠합니다.'],
  ['혼자 · 봇 출제', `봇이 숨긴 등식을 ${MAX_GUESSES}번 안에 맞히면 성공입니다. 몇 번 만에, 얼마나 걸려 맞혔는지 보여 줍니다.`],
  ['둘이서', `각자 등식을 몰래 적고(기기를 넘겨 서로 못 보게 합니다), 매 턴 두 사람이 상대 등식을 하나씩 추측합니다. 두 사람이 다 내면 신호가 함께 켜지고, 먼저 맞힌 사람이 이깁니다. 같은 턴에 둘 다 맞히거나 ${MAX_GUESSES}턴 안에 아무도 못 맞히면 무승부입니다.`],
]

export default async function HiddenEquationPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="숨은 등식"
        titleEn="Hidden Equation"
        description="숫자와 기호로 된 9칸짜리 등식을 신호만 보고 추리해 맞혀 보세요."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <HiddenEquationGame />

        <section className="mx-auto mt-20 max-w-3xl">
          <p className="eyebrow">How to play</p>
          <h2 className="display rule mt-3 text-xl">게임 방법</h2>
          <dl className="mt-8 grid gap-5">
            {RULES.map(([term, text]) => (
              <div key={term} className="grid gap-1 md:grid-cols-[6rem_1fr] md:gap-6">
                <dt className="text-sm font-semibold text-brand-700">{term}</dt>
                <dd className="text-sm leading-relaxed text-ink-soft">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  )
}
