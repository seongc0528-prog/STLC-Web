import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { LOCKOUT_MS, ROUNDS } from '@/lib/cubes'
import { PageHero } from '@/components/PageHero'
import { CubesGame } from './CubesGame'

export const metadata: Metadata = {
  title: '큐브 세기',
  description: '빙글빙글 돌아가는 입체 구조물을 보고 정육면체가 모두 몇 개인지 빨리 맞히는 게임. 데블스 플랜 시즌3 첫날 미니게임 방식입니다.',
}

const RULES: [string, string][] = [
  ['구조물', '정육면체 큐브를 쌓은 구조물이 화면에서 저절로 돌아갑니다. 한 바퀴 도는 동안 거의 옆에서 보다가 위에서 내려다보는 각도까지 천천히 오르내립니다. 손으로 돌릴 수는 없습니다.'],
  ['세는 법', '보이지 않는 큐브까지 모두 셉니다. 큐브는 공중에 뜨지 않으므로, 어떤 큐브 아래는 바닥까지 큐브로 꽉 차 있습니다.'],
  ['답 내기', '언제든 숫자를 눌러 답을 낼 수 있습니다. 키보드 숫자와 Enter 도 됩니다.'],
  ['오답', `틀리면 ${LOCKOUT_MS / 1000}초 동안 답을 낼 수 없습니다. 시간은 그동안에도 흐릅니다.`],
  ['문제', `한 판은 ${ROUNDS.length}문제이고 뒤로 갈수록 구조물이 커집니다. 맞히거나 포기하면 정답과 층별 개수를 층마다 색을 칠해 보여 줍니다.`],
  ['기록', '문제마다 걸린 시간을 더해 총 시간을 보여 줍니다. 포기한 문제는 실패로 남고, 포기한 때까지의 시간이 더해집니다.'],
  ['데블스 플랜', '넷플릭스 ‘데블스 플랜’ 시즌3 첫날 메인 매치의 첫 미니게임입니다. 방송에서는 정답을 빨리 맞힌 순서가 그날 남은 게임의 우선순위가 되었습니다.'],
]

export default async function CubesPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="큐브 세기"
        titleEn="Count the Cubes"
        description="돌아가는 구조물을 보고 큐브가 모두 몇 개인지 맞혀 보세요. 보이지 않는 큐브까지 세어야 합니다."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <CubesGame />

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
