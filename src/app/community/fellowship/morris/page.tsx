import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { QUIET_LIMIT } from '@/lib/morris'
import { PageHero } from '@/components/PageHero'
import { MorrisGame } from './MorrisGame'

export const metadata: Metadata = {
  title: '나인 멘스 모리스',
  description: '말 9개로 한 줄 3개를 만들어 상대 말을 잡는 고대 보드게임. 봇과 겨루거나 한 기기로 둘이 즐기는 게임입니다.',
}

const RULES: [string, string][] = [
  ['판과 말', '사각형 세 겹이 이어진 판의 점 24곳에 둡니다. 각자 말 9개를 가지고, 흑·백은 무작위로 정하며 흑이 먼저 둡니다. 점 이름은 가로 a~g, 세로 1~7(아래가 1)로 부릅니다.'],
  ['① 놓기', '번갈아 빈 점에 말을 하나씩 놓습니다. 9개를 모두 놓을 때까지 계속합니다.'],
  ['② 옮기기', '다 놓았으면 내 말 하나를 선을 따라 이웃한 빈 점으로 한 칸 옮깁니다.'],
  ['③ 날기', '판 위에 내 말이 3개만 남으면, 이웃이 아니어도 아무 빈 점으로나 옮길 수 있습니다.'],
  ['밀', '한 줄로 이어진 세 점에 내 말 3개를 새로 만들면 ‘밀’입니다. 밀을 만들면 상대 말 1개를 판에서 뺍니다. 밀 두 개를 한꺼번에 만들어도 1개만 뺍니다.'],
  ['뺄 수 있는 말', '상대의 밀 속에 있는 말은 뺄 수 없습니다. 단, 상대 말이 모두 밀 속에 있으면 아무 말이나 뺄 수 있습니다.'],
  ['승리', '상대 말이 2개만 남거나, 상대가 차례에 움직일 수 있는 말이 하나도 없으면 이깁니다.'],
  ['무승부', `말을 다 놓은 뒤 같은 판이 세 번 나오거나, ${QUIET_LIMIT}수(두 사람 합쳐) 동안 아무도 말을 빼지 못하면 무승부입니다.`],
  ['무르기', '봇과 둘 때는 내 차례에 방금 둔 한 수를 무를 수 있습니다. 봇이 둔 응수도 함께 되돌아갑니다.'],
]

export default async function MorrisPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="나인 멘스 모리스"
        titleEn="Nine Men's Morris"
        description="로마 시대부터 전해 온 두 사람의 보드게임입니다. 한 줄 세 개를 만들어 상대 말을 잡아 보세요."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <MorrisGame />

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
