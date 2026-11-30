import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { PageHero } from '@/components/PageHero'
import { BidOmokGame } from './BidOmokGame'

export const metadata: Metadata = {
  title: '입찰 오목',
  description: '점수를 몰래 걸어 돌 놓을 자리를 따내는 오목. 봇과 겨루거나 한 기기로 둘이 즐기는 게임입니다.',
}

const RULES: [string, string][] = [
  ['판과 돌', '13×13 판에서 둘이 겨룹니다. 흑·백은 무작위로 정하고, 첫 라운드 선택자는 흑입니다. 칸 이름은 가로 A~M, 세로 1~13으로 부릅니다(예: G7은 정중앙).'],
  ['점수', '라운드마다 각자 10점을 받습니다. 쓰지 않은 점수는 절반(내림)만 다음 라운드로 넘어갑니다.'],
  ['칸 고르기', '선택자가 가로·세로·대각선으로 붙어 있는 빈칸 3개를 고릅니다. 선택자는 라운드마다 번갈아 맡습니다.'],
  ['입찰', '두 사람이 세 칸에 각각 1점 이상을 몰래 겁니다. 칸마다 더 많이 건 사람이 그 칸에 돌을 놓고, 같으면 선택자가 아닌 사람이 가져갑니다.'],
  ['비밀', '건 점수는 이기든 지든 사라집니다. 판에는 돌만 보이고, 얼마를 걸었는지와 남은 점수는 끝날 때까지 공개되지 않습니다.'],
  ['승리', '정확히 5목을 먼저 만들면 이깁니다. 6목 이상은 5목이 아닙니다. 둘이 함께 5목을 만들면 5목 줄이 많은 쪽, 그것도 같으면 선택자가 아닌 쪽이 이깁니다.'],
  ['무승부', '한 줄로 붙은 빈칸 3개가 판에 더 남아 있지 않으면 무승부입니다.'],
]

export default async function BidOmokPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="입찰 오목"
        titleEn="Bidding Omok"
        description="놓을 자리를 점수로 따내는 오목입니다. 봇과 겨루거나, 한 기기를 둘이 번갈아 쥐고 즐겨 보세요."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <BidOmokGame />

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
