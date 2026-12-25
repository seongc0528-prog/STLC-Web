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
    href: '/community/fellowship/cubes',
    title: '큐브 세기',
    titleEn: 'Count the Cubes',
    description: '빙글빙글 도는 입체 구조물을 보고 정육면체가 모두 몇 개인지 맞히는 게임. 보이지 않는 큐브까지 세어야 해요.',
    tags: ['혼자 · 방송 규칙', '5문제', '5분'],
    preview: <CubesPreview />,
  },
  {
    href: '/community/fellowship/bid-omok',
    title: '입찰 오목',
    titleEn: 'Bidding Omok',
    description: '점수를 몰래 걸어 돌 놓을 자리를 따내는 오목. 정확히 다섯 개를 먼저 잇는 사람이 이깁니다.',
    tags: ['봇 대결', '2인 · 한 기기', '10분'],
    preview: <OmokPreview />,
  },
  {
    href: '/community/fellowship/morris',
    title: '나인 멘스 모리스',
    titleEn: "Nine Men's Morris",
    description: '말 9개로 한 줄 셋을 만들어 상대 말을 잡는 고대 보드게임. 말을 2개만 남기거나 꼼짝 못 하게 하면 이깁니다.',
    tags: ['봇 대결', '2인 · 한 기기', '10분'],
    preview: <MorrisPreview />,
  },
  {
    href: '/community/fellowship/hidden-equation',
    title: '숨은 등식',
    titleEn: 'Hidden Equation',
    description: '숫자와 기호로 된 9칸짜리 등식을 초록·노랑·빨강 신호로 추리해 맞히는 게임. 10번 안에 맞혀 보세요.',
    tags: ['혼자 · 봇 출제', '2인 · 한 기기', '5분'],
    preview: <EquationPreview />,
  },
  {
    href: '/community/fellowship/omok',
    title: '오목',
    titleEn: 'Omok',
    description: '한 수씩 번갈아 다섯 개를 먼저 잇는 오목. 돌 주인이 색으로 가려지는 데블스 플랜식 블라인드 오목도 있어요.',
    tags: ['봇 대결', '블라인드', '2인 · 한 기기', '10분'],
    preview: <GomokuPreview />,
  },
  {
    href: '/community/fellowship/blocks',
    title: '블록 대전',
    titleEn: 'Block Battle',
    description: '한 키보드로 둘이 겨루는 낙하 블록 게임. 여러 줄을 한 번에 지우면 상대 판 바닥에 줄이 올라가요.',
    tags: ['2인 · 한 키보드', '10단계', '10분'],
    preview: <BlocksPreview />,
  },
  {
    href: '/community/fellowship/feast',
    title: '잔칫상',
    titleEn: 'Feast Table',
    description: '재료를 모아 요리를 차리고 손님을 맞는 보드게임. 각자 자기 컴퓨터나 휴대폰으로 같은 방에 들어와 함께 해요.',
    tags: ['2~4인 · 온라인', '30분'],
    preview: <FeastPreview />,
  },
  {
    href: '/community/fellowship/catacomb',
    title: '카타콤',
    titleEn: 'Catacomb',
    description: '몰래 직업을 고르고 성경 속 건물을 짓는 추리 보드게임. 누가 암살자이고 누가 왕인지 짐작해 보세요.',
    tags: ['2~8인 · 온라인', '직업 추리', '30~60분'],
    preview: <CatacombPreview />,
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

/** 카드 위 미리보기: 아이소메트릭으로 그린 3×3 큐브 더미. 뒤에서 앞으로, 아래에서 위로 칠한다. */
function CubesPreview() {
  const heights = [
    [2, 3, 1],
    [1, 2, 2],
    [0, 1, 1],
  ]
  const w = 10
  const h = 5
  const v = 10
  const iso = (gx: number, gz: number, gy: number) => `${50 + (gx - gz) * w},${37.5 + (gx + gz) * h - gy * v}`
  const cubes = heights
    .flatMap((row, z) => row.flatMap((n, x) => Array.from({ length: n }, (_, l) => ({ x, z, l }))))
    .sort((a, b) => a.x + a.z - (b.x + b.z) || a.l - b.l)
  const m = 0.3
  return (
    <svg viewBox="0 0 100 75" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width="100" height="75" fill="#f3f8f3" />
      <polygon points={[iso(-m, -m, 0), iso(3 + m, -m, 0), iso(3 + m, 3 + m, 0), iso(-m, 3 + m, 0)].join(' ')} fill="#d7e7d8" />
      <g stroke="#2b3a2c" strokeWidth="0.6" strokeLinejoin="round">
        {cubes.map(({ x, z, l }) => (
          <g key={`${x}${z}${l}`}>
            <polygon points={[iso(x, z, l + 1), iso(x + 1, z, l + 1), iso(x + 1, z + 1, l + 1), iso(x, z + 1, l + 1)].join(' ')} fill="#fbfaf5" />
            <polygon points={[iso(x + 1, z, l + 1), iso(x + 1, z + 1, l + 1), iso(x + 1, z + 1, l), iso(x + 1, z, l)].join(' ')} fill="#e6dfcc" />
            <polygon points={[iso(x, z + 1, l + 1), iso(x + 1, z + 1, l + 1), iso(x + 1, z + 1, l), iso(x, z + 1, l)].join(' ')} fill="#d4ccb5" />
          </g>
        ))}
      </g>
    </svg>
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

/** 카드 위 미리보기: 나무판 위 세 겹 사각형과 밀 하나. */
function MorrisPreview() {
  // 판 좌표 0~6 → 미리보기 좌표(가운데 정렬, 위가 6)
  const px = (x: number) => 20 + x * 10
  const py = (y: number) => 80 - y * 10
  const squares = [0, 1, 2]
  const black = [[0, 6], [3, 6], [6, 6], [2, 3], [4, 2]]
  const white = [[1, 5], [3, 4], [5, 3], [0, 0]]
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="100" height="100" fill="#e2c084" />
      <g fill="none" stroke="#6b4f22" strokeOpacity="0.7" strokeWidth="0.7">
        {squares.map((k) => (
          <rect key={k} x={px(k)} y={py(6 - k)} width={(6 - 2 * k) * 10} height={(6 - 2 * k) * 10} />
        ))}
        <line x1={px(3)} y1={py(6)} x2={px(3)} y2={py(4)} />
        <line x1={px(3)} y1={py(2)} x2={px(3)} y2={py(0)} />
        <line x1={px(0)} y1={py(3)} x2={px(2)} y2={py(3)} />
        <line x1={px(4)} y1={py(3)} x2={px(6)} y2={py(3)} />
      </g>
      <line x1={px(0)} y1={py(6)} x2={px(6)} y2={py(6)} stroke="#dc2626" strokeOpacity="0.5" strokeWidth="2.4" strokeLinecap="round" />
      {black.map(([x, y]) => (
        <circle key={`b${x}${y}`} cx={px(x)} cy={py(y)} r="3.8" fill="#161616" />
      ))}
      {white.map(([x, y]) => (
        <circle key={`w${x}${y}`} cx={px(x)} cy={py(y)} r="3.8" fill="#fafaf6" stroke="#bdbdb4" strokeWidth="0.4" />
      ))}
    </svg>
  )
}

/** 카드 위 미리보기: 신호가 켜진 9칸 줄 세 개. 마지막 줄이 정답. */
function EquationPreview() {
  const color = { g: '#059669', y: '#fbbf24', r: '#f43f5e' } as const
  const rows: [string, string][] = [
    ['125-79=46', 'yyyryryyr'],
    ['45=3^2+36', 'gygrgygrr'],
    ['47=2^5+15', 'ggggggggg'],
  ]
  const size = 9
  const gap = 1.2
  const x0 = (100 - (size * 9 + gap * 8)) / 2
  return (
    <svg viewBox="0 0 100 75" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width="100" height="75" fill="#f3f8f3" />
      {rows.map(([text, marks], r) => {
        const cells = text
        return [...cells].map((ch, k) => {
          const x = x0 + k * (size + gap)
          const y = 14 + r * (size + 4)
          const m = marks[k] as keyof typeof color
          return (
            <g key={`${r}-${k}`}>
              <rect x={x} y={y} width={size} height={size} rx="1.5" fill={color[m]} />
              <text
                x={x + size / 2}
                y={y + size / 2 + 2.2}
                textAnchor="middle"
                fontSize="6"
                fontWeight="700"
                fill={m === 'y' ? '#1a1a1a' : '#fff'}
              >
                {ch === '*' ? '×' : ch}
              </text>
            </g>
          )
        })
      })}
    </svg>
  )
}

/** 카드 위 미리보기: 흑이 넷을 이은 판, 오른쪽 위에는 블라인드 오목의 색 돌. */
function GomokuPreview() {
  const n = 9
  const step = 100 / (n + 1)
  const pos = (i: number) => step * (i + 1)
  const black = [[2, 6], [3, 5], [4, 4], [5, 3], [3, 3]]
  const white = [[1, 7], [4, 5], [2, 4], [5, 5]]
  const colored: [number, number, string][] = [
    [6, 6, '#dc2626'],
    [7, 5, '#dc2626'],
    [6, 4, '#2563eb'],
    [7, 7, '#2563eb'],
    [5, 6, '#eab308'],
  ]
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="100" height="100" fill="#e2c084" />
      {Array.from({ length: n }, (_, i) => (
        <g key={i} stroke="#6b4f22" strokeOpacity="0.6" strokeWidth="0.45">
          <line x1={pos(0)} x2={pos(n - 1)} y1={pos(i)} y2={pos(i)} />
          <line y1={pos(0)} y2={pos(n - 1)} x1={pos(i)} x2={pos(i)} />
        </g>
      ))}
      {black.map(([c, r]) => (
        <circle key={`b${c}${r}`} cx={pos(c)} cy={pos(r)} r="4.2" fill="#161616" />
      ))}
      {white.map(([c, r]) => (
        <circle key={`w${c}${r}`} cx={pos(c)} cy={pos(r)} r="4.2" fill="#fafaf6" stroke="#bdbdb4" strokeWidth="0.4" />
      ))}
      {colored.map(([c, r, fill]) => (
        <circle key={`c${c}${r}`} cx={pos(c)} cy={pos(r)} r="4.2" fill={fill} />
      ))}
      <circle cx={pos(6)} cy={pos(2)} r="5.4" fill="none" stroke="#dc2626" strokeWidth="0.9" strokeDasharray="1.6 1.2" />
    </svg>
  )
}

/** 카드 위 미리보기: 나란히 놓인 두 판. 바닥에 쌓인 블록과 회색 공격 줄, 떨어지는 블록 하나씩. */
function BlocksPreview() {
  const color = ['', '#26a69a', '#f2b632', '#8e6cc9', '#5aae5f', '#e0605e', '#4a7fd1', '#ee8a3c', '#8a8f86']
  // 아래에서 위로 적은 줄. 숫자는 칸 색, 0 은 빈칸
  const boards: { rows: string[]; falling: [number, number, number][] }[] = [
    {
      rows: ['8888088888', '6644405577', '6122335507', '0110330000'],
      falling: [[4, 9, 3], [3, 10, 3], [4, 10, 3], [5, 10, 3]],
    },
    {
      rows: ['8888888088', '8888888088', '5524477602', '0552441600', '0000001000'],
      falling: [[7, 8, 1], [7, 9, 1], [7, 10, 1], [7, 11, 1]],
    },
  ]
  const s = 4.6
  const cols = 10
  const rowsN = 13
  const w = cols * s
  const h = rowsN * s
  const top = (75 - h) / 2
  return (
    <svg viewBox="0 0 100 75" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width="100" height="75" fill="#1d2a1f" />
      {boards.map((b, k) => {
        const x0 = k === 0 ? 50 - w - 2.5 : 52.5
        const cell = (x: number, yFromBottom: number, c: string, key: string) => (
          <rect key={key} x={x0 + x * s + 0.3} y={top + h - (yFromBottom + 1) * s + 0.3} width={s - 0.6} height={s - 0.6} rx="0.5" fill={c} />
        )
        return (
          <g key={k}>
            <rect x={x0} y={top} width={w} height={h} fill="#0f1711" />
            {b.rows.flatMap((row, y) =>
              [...row].map((ch, x) => (ch === '0' ? null : cell(x, y, color[Number(ch)], `${y}-${x}`))),
            )}
            {b.falling.map(([x, y, c], i) => cell(x, rowsN - 1 - y + 0, color[c], `f${i}`))}
          </g>
        )
      })}
    </svg>
  )
}

/** 카드 위 미리보기: 식탁 위에 놓인 요리 카드 세 장과 재료들. */
function FeastPreview() {
  const cards = [
    { x: 14, color: '#b7791f', tint: '#fdf3d7', icon: '🌾', points: 1 },
    { x: 39, color: '#7e4aa8', tint: '#f3eafa', icon: '🍇', points: 3 },
    { x: 64, color: '#2b6cb0', tint: '#e4effa', icon: '🐟', points: 5 },
  ]
  return (
    <svg viewBox="0 0 100 75" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width="100" height="75" fill="#f3f8f3" />
      <rect x="6" y="9" width="88" height="57" rx="6" fill="#e2c084" />
      {cards.map((c) => (
        <g key={c.x}>
          <rect x={c.x} y="15" width="22" height="30" rx="2.5" fill={c.tint} stroke={c.color} strokeWidth="0.8" />
          <text x={c.x + 3} y="22.5" fontSize="6" fontWeight="700" fill={c.color}>
            {c.points}
          </text>
          <text x={c.x + 11} y="37" fontSize="11" textAnchor="middle">
            {c.icon}
          </text>
        </g>
      ))}
      {['🌾', '🍇', '🫒', '🐟', '🍯', '🧂'].map((icon, i) => (
        <text key={icon} x={20 + i * 12} y="59" fontSize="7.5" textAnchor="middle">
          {icon}
        </text>
      ))}
    </svg>
  )
}

function CatacombPreview() {
  return (
    <svg viewBox="0 0 100 75" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <rect width="100" height="75" fill="#f3f8f3" />
      <rect x="6" y="9" width="88" height="57" rx="6" fill="#8d7f6a" />
      {[12, 39, 66].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 60V30a11 11 0 0 1 22 0V60Z`} fill="#3d352b" />
          <rect x={x + 4} y="31" width="14" height="21" rx="2" fill={i === 1 ? '#fdf6dc' : '#7440a0'} stroke="#f3ebfa" strokeWidth="0.7" />
          <text x={x + 11} y="45.5" fontSize="9" textAnchor="middle" fontWeight="700" fill="#f3ebfa">
            {i === 1 ? '👑' : '?'}
          </text>
        </g>
      ))}
    </svg>
  )
}
