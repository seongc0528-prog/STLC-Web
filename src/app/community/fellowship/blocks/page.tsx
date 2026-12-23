import type { Metadata } from 'next'
import Link from 'next/link'
import { requireMember } from '@/lib/auth'
import { LINES_PER_LEVEL, MAX_LEVEL } from '@/lib/blocks'
import { PageHero } from '@/components/PageHero'
import { BlocksGame } from './BlocksGame'

export const metadata: Metadata = {
  title: '블록 대전',
  description: '한 키보드로 두 사람이 겨루는 낙하 블록 게임. 여러 줄을 한 번에 지워 상대 판에 줄을 밀어 올리세요.',
}

const RULES: [string, string][] = [
  ['목표', '떨어지는 블록을 쌓아 가로 한 줄을 채우면 그 줄이 지워집니다. 블록이 맨 위까지 쌓여 새 블록이 나올 자리가 없으면 집니다.'],
  ['조작', '1P는 ← → 로 옮기고 ↑ 로 돌리고 ↓ 로 바로 내립니다. 2P는 A D 로 옮기고 W 로 돌리고 S 로 바로 내립니다. 옮기는 키는 꾹 누르면 계속 움직입니다.'],
  ['공격', '한 번에 2줄을 지우면 상대에게 1줄, 3줄은 2줄, 4줄은 3줄을 보냅니다. 받은 줄은 판 왼쪽 빨간 막대에 쌓였다가, 다음 블록이 내려앉을 때 바닥에서 올라옵니다. 올라온 줄에는 한 칸씩 구멍이 있습니다.'],
  ['속도', `상대가 ${LINES_PER_LEVEL}줄을 지울 때마다 내 판이 한 단계씩 빨라져 ${MAX_LEVEL}단계까지 올라갑니다. 내가 줄을 많이 지울수록 상대 판이 빨라집니다.`],
  ['공정하게', '두 사람은 같은 순서로 블록을 받습니다. 오른쪽 칸에서 다음 블록 세 개를 미리 볼 수 있습니다.'],
  ['멈춤', 'Esc 나 P 를 누르면 잠시 멈춥니다. 다른 창으로 넘어가도 멈춥니다.'],
]

export default async function BlocksPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="블록 대전"
        titleEn="Block Battle"
        description="한 키보드로 두 사람이 겨루는 낙하 블록 게임. 여러 줄을 한 번에 지워 상대를 몰아붙이세요."
      />

      <div className="container-page py-10 md:py-14">
        <Link
          href="/community/fellowship"
          className="mb-8 inline-flex items-center gap-1 text-sm text-ink-muted transition hover:text-brand-600"
        >
          <span aria-hidden>←</span> 성도의 교제
        </Link>
        <BlocksGame />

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
