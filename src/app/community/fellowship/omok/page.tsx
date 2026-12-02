import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { PageHero } from '@/components/PageHero'
import { OmokGame } from './OmokGame'

export const metadata: Metadata = {
  title: '오목',
  description: '한 수씩 번갈아 두어 다섯 개를 먼저 잇는 오목. 봇이나 한 기기로 둘이 즐기고, 돌 주인이 보이지 않는 블라인드 오목에도 도전해 보세요.',
}

const RULES: [string, string][] = [
  ['판과 돌', '15×15 판의 교차점에 둡니다. 흑이 먼저 두고, 번갈아 한 수씩 빈 곳에 돌을 놓습니다. 자리 이름은 가로 A~O, 세로 1~15(위가 1)로 부릅니다.'],
  ['승리', '가로·세로·대각선으로 내 돌 다섯 개를 먼저 한 줄로 이으면 이깁니다. 보통 오목에서는 정확히 다섯 개만 승리이고, 여섯 개 이상 이어지면(장목) 승리가 아니며 게임이 계속됩니다.'],
  ['3·3 금지', '보통 오목에서 흑은 한 수로 ‘열린 3’ 두 개를 동시에 만들 수 없습니다. 백은 제한이 없습니다. 흑 차례에는 금지 자리에 작은 ×가 표시됩니다.'],
  ['열린 3', '한 수 더 두면 양쪽이 모두 열린 4(어느 쪽에 두어도 5목이 되는 4)가 되는 3입니다. 한 칸 띈 3(●●_●)도 열린 3이고, 한쪽이 막혀 열린 4가 될 수 없는 3은 세지 않습니다.'],
  ['허용되는 수', '4·4와 4·3은 둘 수 있습니다. 3·3 자리라도 그 수로 정확히 다섯 개가 되면 둘 수 있습니다.'],
  ['무승부', '판이 다 차서 더 둘 곳이 없으면 무승부입니다.'],
  ['무르기', '보통 오목을 봇과 둘 때는 내 차례에 방금 둔 한 수를 무를 수 있습니다. 봇이 둔 응수도 함께 되돌아갑니다.'],
  ['블라인드 오목', '넷플릭스 ‘데블스 플랜’ 시즌 1 비밀의 방에 나온 방식입니다. 내가 흑으로 먼저 두고 봇이 백입니다. 판 위의 돌은 흑백 대신 빨강·주황·노랑 같은 색으로만 보여서, 어느 돌이 내 것인지 기억해야 합니다.'],
  ['돌 색 고르기', '블라인드 오목에서는 돌을 둘 때마다 색을 고를 수 있고, 봇은 내가 방금 둔 돌과 같은 색으로 둡니다. 홀수·짝수 수마다 색을 바꾸는 식으로 기억에 활용해 보세요.'],
  ['블라인드 규칙', '금지 수가 없는 자유 규칙입니다. 3·3, 4·4도 둘 수 있고, 다섯 개 이상 이으면 장목이어도 승리합니다. 무르기는 없습니다. 끝나면 판의 흑백을 공개합니다.'],
]

export default async function OmokPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="오목"
        titleEn="Omok"
        description="한 수씩 번갈아 두어 다섯 개를 먼저 잇는 우리에게 익숙한 게임입니다. 블라인드 오목으로 기억력도 겨뤄 보세요."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <OmokGame />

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
