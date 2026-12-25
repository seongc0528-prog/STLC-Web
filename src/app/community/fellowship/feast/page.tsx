import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { GOAL_POINTS, GUEST_POINTS, HAND_LIMIT, KEEP_LIMIT } from '@/lib/feast'
import { PageHero } from '@/components/PageHero'
import { FeastGame } from './FeastGame'

export const metadata: Metadata = {
  title: '잔칫상',
  description: '재료를 모아 요리를 차리고 손님을 맞는 2~4인 온라인 보드게임입니다.',
}

const RULES: [string, string][] = [
  ['목표', `요리와 손님으로 점수를 모읍니다. 누군가 ${GOAL_POINTS}점에 닿으면 그 바퀴까지만 하고, 점수가 가장 높은 사람이 이깁니다. 같으면 요리를 적게 만든 사람이 이깁니다.`],
  ['내 차례', '바구니 가져오기, 요리 만들기, 요리 찜하기 중 하나를 합니다.'],
  ['바구니', `바구니 하나를 골라 안에 든 재료 세 개를 모두 가져옵니다. 재료는 ${HAND_LIMIT}개까지 쥘 수 있고, 넘으면 넘는 만큼 골라 버립니다.`],
  ['요리', '카드에 적힌 재료를 내고 만듭니다. 만든 요리마다 재료 한 가지의 단골이 생겨서, 앞으로 모든 요리에서 그 재료가 하나씩 덜 듭니다.'],
  ['찜하기', `나중에 만들 요리를 내 앞에 가져다 두고 소금 하나를 받습니다. ${KEEP_LIMIT}장까지 찜할 수 있습니다. 소금은 아무 재료 대신 쓸 수 있습니다.`],
  ['손님', `차례를 마칠 때 손님이 바라는 조건을 갖추었으면 손님이 찾아와 ${GUEST_POINTS}점을 줍니다. 먼저 갖춘 사람에게만 옵니다.`],
  ['방', '방은 하나입니다. 이미 게임 중이면 구경할 수 있습니다. 창을 닫아도 다시 들어오면 이어서 합니다.'],
]

export default async function FeastPage() {
  const { supabase, user } = await requireMember()
  const { data: profile } = await supabase.from('profiles').select('name').eq('id', user.id).maybeSingle()

  return (
    <main>
      <PageHero
        title="잔칫상"
        titleEn="Feast Table"
        description="재료를 모아 요리를 차리고 손님을 맞으세요. 두 명부터 네 명까지 각자 자리에서 함께합니다."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <FeastGame me={{ uid: user.id, name: profile?.name || '성도' }} />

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
