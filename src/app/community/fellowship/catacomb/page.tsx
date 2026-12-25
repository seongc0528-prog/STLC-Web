import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { PageHero } from '@/components/PageHero'
import {
  CARDS,
  DONE_BONUS,
  FIRST_BONUS,
  GOAL,
  ROLES,
  SET_BONUS,
  SPECIAL,
} from '../../../../../supabase/functions/catacomb/rules'
import { CatacombGame } from './CatacombGame'

export const metadata: Metadata = {
  title: '카타콤',
  description: '몰래 직업을 고르고 성경 속 건물을 짓는 2~8인 온라인 보드게임입니다.',
}

const RULES: [string, string][] = [
  ['목표', `건물을 지어 점수를 모읍니다. 누군가 ${GOAL}채를 지으면 그 라운드까지만 하고, 점수가 가장 높은 사람이 이깁니다. 같으면 은이 많은 사람이 이깁니다.`],
  ['직업 고르기', '라운드마다 왕관을 가진 사람부터 남은 직업에서 하나를 몰래 고릅니다. 2~3명이면 한 사람이 직업을 두 개씩 맡고 차례도 두 번 옵니다. 몇 장은 아무도 쓰지 않으며, 4~5명일 때는 그중 일부가 공개됩니다.'],
  ['차례', '직업 번호 1번부터 차례로 부릅니다. 불리면 직업이 드러나고, 은 2개를 받거나 카드 2장을 보고 1장을 가집니다. 그다음 은을 내고 한 채를 지을 수 있습니다. 직업의 능력은 내 차례 중 아무 때나 씁니다.'],
  ['건물', '카드에 적힌 만큼 은을 내고 짓습니다. 이름이 같은 건물은 두 번 지을 수 없습니다. 왕·주교·상인·장군은 자기 종류의 건물마다 은을 1개씩 받습니다.'],
  ['점수', `건물은 비용이 곧 점수입니다. 다섯 종류를 모두 지으면 ${SET_BONUS}점, 가장 먼저 ${GOAL}채를 지으면 ${FIRST_BONUS}점, 뒤이어 ${GOAL}채를 지으면 ${DONE_BONUS}점을 더합니다.`],
  ['비밀', '고른 직업과 손의 카드는 본인에게만 보입니다. 누가 무엇을 골랐을지 은과 건물을 보고 짐작해 보세요.'],
  ['방', '방은 하나입니다. 이미 게임 중이면 구경할 수 있습니다. 창을 닫아도 다시 들어오면 이어서 합니다. 90초 넘게 멈춘 사람은 다른 사람이 대신 넘길 수 있습니다.'],
]

export default async function CatacombPage() {
  await requireMember()

  return (
    // 안내 띠가 커질 때 휴대폰에서 가로로 넘치지 않게
    <main className="overflow-x-clip">
      <PageHero
        title="카타콤"
        titleEn="Catacomb"
        description="몰래 직업을 고르고 성경 속 건물을 지으세요. 두 명부터 여덟 명까지 각자 자리에서 함께합니다."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <CatacombGame />

        <section className="mx-auto mt-20 max-w-3xl">
          <p className="eyebrow">How to play</p>
          <h2 className="display rule mt-3 text-xl">게임 방법</h2>
          <dl className="mt-8 grid gap-5">
            {RULES.map(([term, text]) => (
              <Row key={term} term={term} text={text} />
            ))}
          </dl>

          <h3 className="display mt-14 text-lg">직업</h3>
          <dl className="mt-6 grid gap-4">
            {ROLES.slice(1).map((r, i) => (
              <Row key={r.name} term={`${i + 1} ${r.icon} ${r.name}`} text={r.text} />
            ))}
          </dl>

          <h3 className="display mt-14 text-lg">특수 건물</h3>
          <dl className="mt-6 grid gap-4">
            {CARDS.filter((c) => c.type === SPECIAL).map((c) => (
              <Row key={c.id} term={`${c.icon} ${c.name}`} text={`비용 ${c.cost}. ${c.text} (${c.verse})`} />
            ))}
          </dl>
        </section>
      </div>
    </main>
  )
}

function Row({ term, text }: { term: string; text: string }) {
  return (
    <div className="grid gap-1 md:grid-cols-[10rem_1fr] md:gap-6">
      <dt className="text-sm font-semibold text-brand-700">{term}</dt>
      <dd className="text-sm leading-relaxed text-ink-soft">{text}</dd>
    </div>
  )
}
