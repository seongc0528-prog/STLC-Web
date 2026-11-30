import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { requireMember } from '@/lib/auth'
import { PageHero } from '@/components/PageHero'

export const metadata: Metadata = {
  title: '성도의 교제',
  description: '성도들이 함께 즐기는 미니 게임 모음입니다.',
}

type Game = {
  href: string
  title: string
  titleEn: string
  description: string
  tags: string[]
  preview: ReactNode
}

/** 새 게임은 여기에 한 줄 추가하고, ./<게임>/page.tsx 를 만든다. */
const GAMES: Game[] = [
  {
    href: '/community/fellowship/bid-omok',
    title: '입찰 오목',
    titleEn: 'Bidding Omok',
    description: '점수를 몰래 걸어 돌 놓을 자리를 따내는 오목. 정확히 다섯 개를 먼저 잇는 사람이 이깁니다.',
    tags: ['봇 대결', '2인 · 한 기기', '10분'],
    preview: <OmokPreview />,
  },
]

export default async function FellowshipPage() {
  await requireMember()

  return (
    <main>
      <PageHero
        title="성도의 교제"
        href="/community/fellowship"
        description="함께 웃으며 가까워지는 시간. 성도들과 즐길 미니 게임을 골라 보세요."
      />

      <div className="container-page py-16">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((g) => (
            <li key={g.href}>
              <Link href={g.href} className="card card-hover block h-full overflow-hidden">
                <div className="aspect-[4/3] bg-brand-50">{g.preview}</div>
                <div className="p-6">
                  <p className="eyebrow">{g.titleEn}</p>
                  <h2 className="display mt-2 text-lg">{g.title}</h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">{g.description}</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {g.tags.map((t) => (
                      <span key={t} className="rounded-full bg-brand-100 px-3 py-1 text-xs text-brand-700">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
            </li>
          ))}

          <li className="flex min-h-64 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line p-6 text-center">
            <p className="eyebrow">Coming soon</p>
            <p className="mt-3 text-sm text-ink-muted">다음 게임을 준비하고 있어요.</p>
          </li>
        </ul>
      </div>
    </main>
  )
}

/** 카드 위 미리보기: 나무판 위에 돌 몇 개와 입찰 칸 표시. */
function OmokPreview() {
  const n = 7
  const step = 100 / (n + 1)
  const pos = (i: number) => step * (i + 1)
  const black = [[2, 2], [3, 3], [4, 4], [2, 4]]
  const white = [[3, 2], [4, 3], [1, 4]]
  const picks = [[5, 3], [5, 4], [5, 5]]
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="100" height="100" fill="#e2c084" />
      {Array.from({ length: n }, (_, i) => (
        <g key={i} stroke="#6b4f22" strokeOpacity="0.6" strokeWidth="0.5">
          <line x1={pos(0)} x2={pos(n - 1)} y1={pos(i)} y2={pos(i)} />
          <line y1={pos(0)} y2={pos(n - 1)} x1={pos(i)} x2={pos(i)} />
        </g>
      ))}
      {black.map(([c, r]) => (
        <circle key={`b${c}${r}`} cx={pos(c)} cy={pos(r)} r="5.2" fill="#161616" />
      ))}
      {white.map(([c, r]) => (
        <circle key={`w${c}${r}`} cx={pos(c)} cy={pos(r)} r="5.2" fill="#fafaf6" stroke="#bdbdb4" strokeWidth="0.4" />
      ))}
      {picks.map(([c, r], k) => (
        <g key={`p${k}`}>
          <circle cx={pos(c)} cy={pos(r)} r="4.6" fill="#e8f5e9" stroke="#1b5e20" strokeWidth="0.9" />
          <text x={pos(c)} y={pos(r) + 1.8} textAnchor="middle" fontSize="5" fontWeight="700" fill="#1b5e20">
            {k + 1}
          </text>
        </g>
      ))}
    </svg>
  )
}
