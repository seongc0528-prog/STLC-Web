'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Fireworks } from '@/components/Fireworks'
import {
  ASSASSIN,
  BISHOP,
  CARDS,
  CLEAR_AFTER_MS,
  GENERAL,
  GOAL,
  MAGICIAN,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLES,
  SKIP_AFTER_MS,
  THIEF,
  TYPES,
  destroyCost,
  has,
  incomeOf,
  sameNameBuilt,
  score,
  type Action,
  type LobbyView,
  type MatchView,
  type PlayerView,
  type View,
} from '../../../../../supabase/functions/catacomb/rules'

/**
 * 판에는 비밀(고른 직업, 손의 카드)이 있어서 브라우저는 규칙을 계산하지 않는다.
 * 동작 하나를 Edge Function 'catacomb' 에 보내고, 내가 봐도 되는 만큼 가려진 판을 돌려받는다.
 * 모두에게 보이는 것은 game_signals 의 version 뿐이고, 그것이 바뀌면 내 판을 다시 묻는다.
 */

const ROOM_ID = 'catacomb'
const POLL_MS = 4000

/** 세로 화면에서는 이 안의 글자를 모두 한 단계쯤 키운다. */
const PORTRAIT_TEXT =
  'portrait:[--text-xs:0.875rem] portrait:[--text-sm:1rem] portrait:[--text-base:1.125rem] portrait:[--text-lg:1.25rem] portrait:[--text-xl:1.4rem] portrait:[--text-2xl:1.75rem]'

type Reply = { view: View; version: number; idle: number; rejected?: boolean }
type Room = { view: View; version: number; since: number }
type Send = (action: Action) => void

export function CatacombGame() {
  const [supabase] = useState(createClient)
  const [room, setRoom] = useState<Room | null>(null)
  const [now, setNow] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const sending = useRef(false)
  const seen = useRef(-1)

  const ask = useCallback(
    async (action?: Action): Promise<Reply | null> => {
      const { data, error } = await supabase.functions.invoke<Reply>('catacomb', { body: { action } })
      if (error || !data) return null
      const at = Date.now()
      setNow(at)
      // 늦게 온 옛 답이 새 판을 덮지 않게
      if (data.version >= seen.current) {
        seen.current = data.version
        setRoom({ view: data.view, version: data.version, since: at - data.idle })
      }
      return data
    },
    [supabase],
  )

  useEffect(() => {
    let loading = false
    const refresh = async () => {
      if (loading) return
      loading = true
      const { data } = await supabase.from('game_signals').select('version').eq('id', ROOM_ID).maybeSingle()
      const ok = data && data.version === seen.current ? true : (await ask()) !== null
      setMessage((m) => (ok ? (m.startsWith('게임방에') ? '' : m) : '게임방에 연결하지 못했어요. 잠시 뒤 다시 시도합니다.'))
      loading = false
    }
    const first = setTimeout(refresh, 0)
    const poll = setInterval(() => {
      setNow(Date.now())
      if (!document.hidden) refresh()
    }, POLL_MS)
    document.addEventListener('visibilitychange', refresh)
    const channel = supabase
      .channel('catacomb-room')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'game_signals', filter: `id=eq.${ROOM_ID}` },
        refresh,
      )
      .subscribe()
    return () => {
      clearTimeout(first)
      clearInterval(poll)
      document.removeEventListener('visibilitychange', refresh)
      supabase.removeChannel(channel)
    }
  }, [supabase, ask])

  const send: Send = async (action) => {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setMessage('')
    const reply = await ask(action)
    if (!reply) setMessage('보내지 못했어요. 다시 눌러 주세요.')
    else if (reply.rejected) setMessage('그 사이 판이 바뀌었어요. 다시 골라 주세요.')
    sending.current = false
    setBusy(false)
  }

  if (!room) return <p className="py-20 text-center text-sm text-ink-muted">{message || '게임방에 들어가는 중…'}</p>

  const { view } = room
  const idle = now - room.since
  return (
    <div aria-busy={busy} className={PORTRAIT_TEXT}>
      <p role="status" className="mb-3 min-h-5 text-center text-sm text-red-700">
        {message}
      </p>
      {view.phase === 'lobby' ? (
        <Lobby view={view} idle={idle} busy={busy} send={send} />
      ) : (
        <Board view={view} idle={idle} busy={busy} send={send} />
      )}
    </div>
  )
}

type Props<V> = { view: V; idle: number; busy: boolean; send: Send }

const smallButton =
  'rounded-full px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-35'
const quiet = `${smallButton} border border-line bg-white text-ink-soft hover:border-brand-500`
const solid = `${smallButton} bg-brand-600 text-white hover:bg-brand-700`

// ── 대기실 ─────────────────────────────────────────────────

function Lobby({ view, idle, busy, send }: Props<LobbyView>) {
  const count = view.seats.length
  const full = count >= MAX_PLAYERS
  return (
    <div className="card mx-auto max-w-md p-8">
      <p className="eyebrow">Waiting room</p>
      <h2 className="display mt-2 text-xl">
        대기실 {count}/{MAX_PLAYERS}
      </h2>
      <ul className="mt-6 grid grid-cols-2 gap-2">
        {Array.from({ length: MAX_PLAYERS }, (_, i) => (
          <li
            key={i}
            className={`truncate rounded-lg border px-4 py-3 text-sm ${
              view.seats[i] ? 'border-brand-200 bg-brand-50 font-medium' : 'border-dashed border-line text-ink-muted'
            }`}
          >
            {view.seats[i] ? `${view.seats[i].name}${view.me?.index === i ? ' (나)' : ''}` : '빈자리'}
          </li>
        ))}
      </ul>

      {view.me ? (
        <div className="mt-6 grid gap-3">
          <button
            className="btn btn-primary w-full disabled:opacity-40"
            disabled={busy || count < MIN_PLAYERS}
            onClick={() => send({ type: 'start' })}
          >
            {count < MIN_PLAYERS ? '한 명 더 기다리는 중…' : `${count}명으로 시작`}
          </button>
          <button className={quiet} disabled={busy} onClick={() => send({ type: 'leave' })}>
            자리 비우기
          </button>
        </div>
      ) : (
        <button
          className="btn btn-primary mt-6 w-full disabled:opacity-40"
          disabled={busy || full}
          onClick={() => send({ type: 'sit' })}
        >
          {full ? '자리가 다 찼어요' : '자리에 앉기'}
        </button>
      )}
      {count > 0 && idle > CLEAR_AFTER_MS && (
        <button className={`${quiet} mt-3 w-full`} disabled={busy} onClick={() => send({ type: 'clear' })}>
          오래 비어 있던 방이면 모두 비우기
        </button>
      )}
    </div>
  )
}

// ── 게임 화면 ──────────────────────────────────────────────

function Board({ view, idle, busy, send }: Props<MatchView>) {
  const { me, stage, turn, called } = view
  const playing = view.phase === 'playing'
  const player = me ? view.players[me.index] : null
  const active = player !== null && !player.left
  const mine = playing && active && view.current === me!.index
  const waitingFor = playing ? view.seats[view.current].name : ''
  // 끝나는 순간을 함께 본 사람에게만 폭죽을 터뜨린다
  const [sawPlaying] = useState(playing)

  // 휴대폰에서는 플레이어 정보가 위에 있어 누를 것이 화면 밖일 수 있다. 내 차례가 오면 안내 띠로 데려간다
  const band = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const top = band.current?.getBoundingClientRect().top ?? 0
    if (mine && (top < 80 || top > window.innerHeight * 0.6)) band.current?.scrollIntoView({ block: 'start' })
  }, [mine, stage, called])

  const status = !playing
    ? `완성! ${view.winners.map((i) => view.seats[i].name).join(', ')} 님이 이겼어요 🎉`
    : stage === 'pick'
      ? mine
        ? view.pickAct === 'take'
          ? '이번 라운드에 맡을 직업을 몰래 고르세요.'
          : '쓰지 않을 직업 하나를 몰래 버리세요.'
        : `${waitingFor} 님이 직업을 고르는 중이에요.`
      : mine
        ? turn.choosing
          ? '카드 하나를 골라 가지세요.'
          : !turn.gathered
            ? `내 차례예요(${ROLES[called].name}). 은을 받거나 카드를 뽑으세요.`
            : `${ROLES[called].name}: 건물을 짓고 차례를 마치세요.`
        : `${ROLES[called].icon} ${ROLES[called].name} ${waitingFor} 님의 차례예요.`

  return (
    <div className="grid gap-8 portrait:gap-5 landscape:lg:grid-cols-[minmax(0,1fr)_21rem] landscape:lg:items-start">
      {!playing && sawPlaying && <Fireworks />}
      {/* 남이 고르는 동안에는 띄우지 않는다. 여덟 번이나 화면을 가리게 된다 */}
      {playing && (mine || stage === 'turn') && (
        <div
          key={`${view.round}-${stage}-${called}-${view.current}-${view.pickAct}`}
          aria-hidden
          className="pointer-events-none fixed inset-0 z-50 flex animate-turn-flash items-center justify-center p-6 motion-reduce:hidden"
        >
          <span
            className={`rounded-2xl px-8 py-5 text-center text-3xl font-bold shadow-[var(--shadow-brand)] ${
              mine ? 'bg-brand-600 text-white' : 'bg-white text-brand-700'
            }`}
          >
            {stage === 'pick'
              ? view.pickAct === 'take'
                ? '직업을 고르세요!'
                : '하나를 버리세요!'
              : `${ROLES[called].icon} ${mine ? '내 차례예요!' : `${ROLES[called].name} ${waitingFor}`}`}
          </span>
        </div>
      )}

      <div className="min-w-0">
        <div
          key={`${view.phase}-${view.round}-${stage}-${called}-${view.current}`}
          ref={band}
          className={`mb-5 scroll-mt-28 animate-turn-pulse rounded-xl px-5 py-3 text-center text-sm font-medium motion-reduce:animate-none ${
            mine ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-700'
          }`}
        >
          {status}
          {playing && !active && ' (구경 중)'}
          {playing && view.first >= 0 && ' · 마지막 라운드'}
        </div>

        {playing && active && !mine && idle > SKIP_AFTER_MS && (
          <button className={`${quiet} mb-4 w-full`} disabled={busy} onClick={() => send({ type: 'skip' })}>
            {waitingFor} 님 대신 넘기기
          </button>
        )}
        {playing && idle > CLEAR_AFTER_MS && (
          <button
            className={`${quiet} mb-4 w-full`}
            disabled={busy}
            onClick={() => {
              if (window.confirm('진행 중이던 게임을 지우고 방을 비울까요?')) send({ type: 'clear' })
            }}
          >
            멈춘 게임 지우고 방 비우기
          </button>
        )}
        {!playing && (
          <>
            <Results view={view} />
            <div className="mb-6 text-center">
              <button className="btn btn-primary" disabled={busy} onClick={() => send({ type: 'reopen' })}>
                대기실로 돌아가기
              </button>
            </div>
          </>
        )}

        {playing && <RoleStrip view={view} />}
        {mine && me!.pool && <PickPanel view={view} pool={me!.pool} busy={busy} send={send} />}
        {/* 차례가 바뀌면 고르던 것을 비운다 */}
        {mine && stage === 'turn' && <TurnPanel key={`${view.round}-${called}`} view={view} busy={busy} send={send} />}
        {me && player && <MyArea view={view} canAct={mine && stage === 'turn' && !turn.choosing && !busy} send={send} />}

        {playing && active && (
          <button
            className={`${quiet} mt-4 w-full`}
            disabled={busy}
            onClick={() => {
              if (window.confirm('게임에서 나갈까요? 이번 판에는 다시 들어올 수 없어요.')) send({ type: 'leave' })
            }}
          >
            게임에서 나가기
          </button>
        )}
      </div>

      <aside className="grid min-w-0 gap-3 portrait:order-first portrait:grid-cols-2">
        {view.players.map((p, i) => (
          <PlayerCard key={i} view={view} player={p} index={i} />
        ))}
        <div className="min-w-0 rounded-xl border border-line bg-white p-4 portrait:col-span-2 portrait:p-3">
          <Heading>지난 일</Heading>
          <ol className="grid max-h-80 gap-1 overflow-y-auto text-xs text-ink-soft portrait:max-h-28">
            {view.log.map((line, i) => <li key={i}>{line}</li>).reverse()}
          </ol>
        </div>
      </aside>
    </div>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-xs font-semibold text-brand-700">{children}</h3>
}

/** 여덟 직업이 이번 라운드에 어떻게 되었는지. 지목당한 직업은 주인이 있는지 없는지 적지 않는다. */
function RoleStrip({ view }: { view: MatchView }) {
  return (
    <section className="mb-6">
      <Heading>{view.round}라운드 · 직업은 1번부터 차례로 불러요</Heading>
      <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
        {ROLES.slice(1).map((role, k) => {
          const r = k + 1
          const owner = view.players.findIndex((p) => p.shown.includes(r))
          const isMine = view.me?.roles.includes(r)
          const now = view.stage === 'turn' && view.called === r
          const note = view.up.includes(r)
            ? '빠짐'
            : view.killed === r
              ? '🗡️ 쉼'
              : owner >= 0
                ? view.seats[owner].name
                : view.called > r
                  ? '없음'
                  : view.robbed === r
                    ? '🥷 노림'
                    : isMine
                      ? '나'
                      : '?'
          return (
            <li
              key={r}
              title={role.text}
              className={`min-w-0 rounded-lg border-2 px-1 py-1.5 text-center text-xs ${
                now ? 'border-brand-600 bg-brand-100' : isMine ? 'border-brand-300 bg-brand-50' : 'border-line bg-white'
              } ${view.up.includes(r) || (view.called > r && owner < 0) ? 'opacity-50' : ''}`}
            >
              <span className="block text-lg leading-tight" aria-hidden>
                {role.icon}
              </span>
              <b className="block truncate">
                {r} {role.name}
              </b>
              <span className="block truncate text-ink-muted">{note}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function PickPanel({ view, pool, busy, send }: { view: MatchView; pool: number[]; busy: boolean; send: Send }) {
  const built = view.players[view.me!.index].built
  const toss = view.pickAct === 'toss'
  return (
    <section className={`mb-6 rounded-2xl border-2 p-4 ${toss ? 'border-red-300 bg-red-50' : 'border-brand-500 bg-white'}`}>
      <Heading>{toss ? '버릴 직업 (아무도 못 써요)' : '남은 직업에서 하나 고르기'}</Heading>
      <div className="grid gap-2 sm:grid-cols-2">
        {pool.map((r) => (
          <button
            key={r}
            disabled={busy}
            onClick={() => send({ type: 'pick', role: r })}
            className="flex items-start gap-3 rounded-xl border border-line bg-white p-3 text-left transition enabled:hover:border-brand-500 disabled:opacity-50"
          >
            <span className="text-2xl" aria-hidden>
              {ROLES[r].icon}
            </span>
            <span className="min-w-0">
              <b className="text-sm">
                {r} {ROLES[r].name}
              </b>
              {incomeOf(built, r) > 0 && <b className="ml-2 text-xs text-brand-600">지금 은 +{incomeOf(built, r)}</b>}
              <span className="mt-0.5 block text-xs text-ink-muted">{ROLES[r].text}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

// ── 내 차례 ────────────────────────────────────────────────

function TurnPanel({ view, busy, send }: { view: MatchView; busy: boolean; send: Send }) {
  const { turn, called } = view
  const me = view.me!
  const player = view.players[me.index]
  const role = ROLES[called]
  const [swapping, setSwapping] = useState<number[]>([])

  if (me.options) {
    return (
      <section className="mb-6 rounded-2xl border-2 border-brand-500 bg-white p-4">
        <Heading>한 장만 가질 수 있어요</Heading>
        <div className="grid grid-cols-2 gap-3">
          {me.options.map((id) => (
            <CardFace key={id} id={id}>
              {sameNameBuilt(player.built, id) && <Warn>이미 지은 건물이에요</Warn>}
              <button className={`${solid} mt-2 w-full`} disabled={busy} onClick={() => send({ type: 'choose', card: id })}>
                갖기
              </button>
            </CardFace>
          ))}
        </div>
      </section>
    )
  }

  const others = view.players.map((_, i) => i).filter((i) => i !== me.index && !view.players[i].left)
  const targets = ROLES.map((_, r) => r).filter(
    (r) => r > called && !view.up.includes(r) && !me.roles.includes(r) && r !== view.killed,
  )
  const hasTargetAbility = called === ASSASSIN || called === THIEF
  const income = incomeOf(player.built, called)

  const end = () => {
    const left = [
      hasTargetAbility && !turn.ability && targets.length > 0 && `${role.name}의 능력을 아직 쓰지 않았어요.`,
      turn.builds > 0 &&
        me.hand.some((c) => CARDS[c].cost <= player.silver && !sameNameBuilt(player.built, c)) &&
        '지금 지을 수 있는 건물이 있어요.',
    ].filter(Boolean)
    if (!left.length || window.confirm(`${left.join('\n')}\n그래도 차례를 마칠까요?`)) send({ type: 'end' })
  }

  return (
    <section className="mb-6 grid gap-4 rounded-2xl border-2 border-brand-500 bg-white p-4">
      <p className="text-sm">
        <b>
          {role.icon} {role.name}
        </b>{' '}
        <span className="text-ink-muted">{role.text}</span>
      </p>

      {!turn.gathered && (
        <div>
          <Heading>① 하나를 고르세요</Heading>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-primary disabled:opacity-40" disabled={busy} onClick={() => send({ type: 'silver' })}>
              🪙 은 2개 받기
            </button>
            <button className="btn btn-primary disabled:opacity-40" disabled={busy} onClick={() => send({ type: 'draw' })}>
              🃏 2장 보고 1장
            </button>
          </div>
        </div>
      )}

      {hasTargetAbility && !turn.ability && (
        <div>
          <Heading>{called === ASSASSIN ? '이번 라운드에 쉬게 할 직업' : '은을 가져올 직업'}</Heading>
          <div className="flex flex-wrap gap-2">
            {targets.map((r) => (
              <button
                key={r}
                className={quiet}
                disabled={busy}
                onClick={() => send({ type: called === ASSASSIN ? 'kill' : 'rob', role: r })}
              >
                {ROLES[r].icon} {ROLES[r].name}
              </button>
            ))}
          </div>
        </div>
      )}

      {called === MAGICIAN && !turn.ability && (
        <div>
          <Heading>손의 카드 통째로 바꾸기 (나는 {me.hand.length}장)</Heading>
          <div className="flex flex-wrap gap-2">
            {others.map((i) => (
              <button
                key={i}
                className={quiet}
                disabled={busy}
                onClick={() => {
                  const theirs = view.players[i].cards
                  if (theirs >= me.hand.length || window.confirm(`내 ${me.hand.length}장을 주고 ${theirs}장을 받아요. 바꿀까요?`))
                    send({ type: 'swap', player: i })
                }}
              >
                {view.seats[i].name} {view.players[i].cards}장
              </button>
            ))}
          </div>
          {me.hand.length > 0 && (
            <div className="mt-3">
              <Heading>또는 버리고 새로 뽑을 카드 고르기</Heading>
              <div className="flex flex-wrap gap-2">
                {me.hand.map((c) => (
                  <button
                    key={c}
                    aria-pressed={swapping.includes(c)}
                    className={swapping.includes(c) ? solid : quiet}
                    disabled={busy}
                    onClick={() => setSwapping((a) => (a.includes(c) ? a.filter((x) => x !== c) : [...a, c]))}
                  >
                    {CARDS[c].icon} {CARDS[c].name}
                  </button>
                ))}
                <button
                  className={solid}
                  disabled={busy || !swapping.length}
                  onClick={() => send({ type: 'redraw', cards: swapping })}
                >
                  {swapping.length}장 새로 뽑기
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {called === GENERAL && !turn.ability && <DestroyList view={view} others={others} busy={busy} send={send} />}

      {has(player.built, 'siloam') && !turn.peeked && (
        <div>
          <Heading>👁️ 실로암 못: 손을 볼 사람</Heading>
          <div className="flex flex-wrap gap-2">
            {others.map((i) => (
              <button key={i} className={quiet} disabled={busy} onClick={() => send({ type: 'peek', player: i })}>
                {view.seats[i].name}
              </button>
            ))}
          </div>
        </div>
      )}
      {me.peek && (
        <p className="text-sm">
          👁️ {view.seats[me.peek.player].name}의 손:{' '}
          {me.peek.hand.map((c) => `${CARDS[c].icon} ${CARDS[c].name}(${CARDS[c].cost})`).join(', ') || '비어 있어요'}
        </p>
      )}

      {role.type !== undefined && !turn.income && income > 0 && (
        <button className={quiet} disabled={busy} onClick={() => send({ type: 'income' })}>
          🪙 {role.name}의 건물에서 은 {income}개 받기 (안 받아도 차례 끝에 들어와요)
        </button>
      )}

      {turn.gathered && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">
            {turn.builds > 0 ? `② 아래 손에서 ${turn.builds}채까지 지을 수 있어요.` : '더 지을 수 없어요.'}
          </p>
          <button className="btn btn-primary disabled:opacity-40" disabled={busy} onClick={end}>
            차례 마치기
          </button>
        </div>
      )}
    </section>
  )
}

function DestroyList({ view, others, busy, send }: { view: MatchView; others: number[]; busy: boolean; send: Send }) {
  const { silver } = view.players[view.me!.index]
  const rows = others.map((i) => {
    const p = view.players[i]
    const bishop = p.shown.includes(BISHOP)
    return {
      i,
      why: bishop ? '주교라 부술 수 없어요' : p.built.length >= GOAL ? '다 지어서 부술 수 없어요' : '부술 수 있는 건물이 없어요',
      cards: p.built.flatMap((card) => {
        const cost = destroyCost(p.built, card, bishop)
        return cost === null ? [] : [{ card, cost }]
      }),
    }
  })
  return (
    <div>
      <Heading>부술 건물 (안 해도 돼요)</Heading>
      <ul className="grid gap-2">
        {rows.map(({ i, why, cards }) => (
          <li key={i} className="flex flex-wrap items-center gap-2 text-xs">
            <b>{view.seats[i].name}</b>
            {cards.length === 0 && <span className="text-ink-muted">{why}</span>}
            {cards.map(({ card, cost }) => (
              <button
                key={card}
                className={quiet}
                disabled={busy || cost > silver}
                onClick={() => {
                  if (window.confirm(`은 ${cost}개를 내고 ${view.seats[i].name} 님의 ${CARDS[card].name}을(를) 부술까요?`))
                    send({ type: 'destroy', player: i, card })
                }}
              >
                {CARDS[card].icon} {CARDS[card].name} 🪙{cost}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── 내 것 ──────────────────────────────────────────────────

function MyArea({ view, canAct, send }: { view: MatchView; canAct: boolean; send: Send }) {
  const me = view.me!
  const player = view.players[me.index]
  const result = score(player.built, view.first === me.index)
  const canBuild = canAct && view.turn.gathered && view.turn.builds > 0

  const build = (id: number) => {
    const next = [...player.built, id]
    const babelLost = next.length === GOAL && view.first < 0 && has(next, 'babel')
    if (!babelLost || window.confirm(`가장 먼저 ${GOAL}채를 지으면 바벨탑이 0점이 돼요. 그래도 지을까요?`))
      send({ type: 'build', card: id })
  }

  return (
    <section className="rounded-2xl border-2 border-brand-300 bg-brand-50 p-4">
      <div className="mb-4 grid grid-cols-3 gap-2 text-center text-xs text-ink-muted">
        <Stat label="내 은" value={`🪙 ${player.silver}`} />
        <Stat label="지은 건물" value={`${player.built.length}/${GOAL}`} />
        <Stat label="지금 점수" value={`${result.total}점`} />
      </div>

      {view.phase === 'playing' && me.roles.length > 0 && (
        <p className="mb-4 text-sm">
          내 직업:{' '}
          <b>{me.roles.map((r) => `${ROLES[r].icon} ${ROLES[r].name}`).join(', ')}</b>
          {me.passed.length > 0 && (
            <span className="block text-xs text-ink-muted">
              내가 넘긴 직업: {me.passed.map((r) => ROLES[r].name).join(', ')}
            </span>
          )}
        </p>
      )}

      <Heading>내 손 {me.hand.length}장 (나만 보여요)</Heading>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {me.hand.map((id) => {
          const short = CARDS[id].cost - player.silver
          const dup = sameNameBuilt(player.built, id)
          return (
            <CardFace key={id} id={id}>
              {dup ? <Warn>이미 지은 건물이에요</Warn> : short > 0 && <Warn>은 {short}개 모자라요</Warn>}
              {view.phase === 'playing' && (
                <button className={`${solid} mt-2 w-full`} disabled={!canBuild || dup || short > 0} onClick={() => build(id)}>
                  짓기
                </button>
              )}
            </CardFace>
          )
        })}
        {me.hand.length === 0 && <p className="text-xs text-ink-muted">손이 비었어요.</p>}
      </div>

      <Heading>
        내가 지은 건물 · 종류 {result.types}/{TYPES.length}
      </Heading>
      <ul className="flex flex-wrap gap-1.5 text-xs">
        {TYPES.map((t, k) => {
          const n = player.built.filter((c) => CARDS[c].type === k).length
          return (
            <li
              key={t.name}
              className={`rounded-full border px-2.5 py-1 font-semibold ${n ? '' : 'opacity-45'}`}
              style={{ borderColor: t.color, color: t.color, background: t.tint }}
            >
              {t.name} {n}
            </li>
          )
        })}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {player.built.map((id) => (
          <CardFace key={id} id={id} />
        ))}
      </div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white py-2">
      {label}
      <b className="block text-lg text-brand-700">{value}</b>
    </div>
  )
}

function Warn({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-xs font-medium text-red-700">{children}</p>
}

function CardFace({ id, children }: { id: number; children?: ReactNode }) {
  const card = CARDS[id]
  const type = TYPES[card.type]
  return (
    <div className="flex min-w-0 flex-col rounded-xl border-2 p-3" style={{ borderColor: type.color, background: type.tint }}>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold break-keep">
          {card.icon} {card.name}
        </span>
        <span className="shrink-0 text-sm font-bold" style={{ color: type.color }} aria-label={`비용 은 ${card.cost}개`}>
          🪙{card.cost}
        </span>
      </div>
      <p className="mt-1 text-xs" style={{ color: type.color }}>
        {type.name}
        {card.verse && ` · ${card.verse}`}
      </p>
      {card.text && <p className="mt-1 text-xs leading-snug break-keep text-ink-soft">{card.text}</p>}
      {children && <div className="mt-auto">{children}</div>}
    </div>
  )
}

function PlayerCard({ view, player, index }: { view: MatchView; player: PlayerView; index: number }) {
  const playing = view.phase === 'playing'
  const current = playing && view.current === index
  return (
    <section
      className={`min-w-0 rounded-xl border-2 bg-white p-3 ${current ? 'border-brand-500' : 'border-line'} ${
        player.left ? 'opacity-50' : ''
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">
          {view.winners.includes(index) && '🏆 '}
          {view.crown === index && <span title="먼저 고르는 사람">👑 </span>}
          {view.seats[index].name}
          {view.me?.index === index && ' (나)'}
          {player.left && ' · 나감'}
        </h3>
        <b className="shrink-0 text-sm text-brand-700">{score(player.built, view.first === index).total}점</b>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-soft">
        <span>🪙 {player.silver}</span>
        <span>🃏 {player.cards}장</span>
        <span>
          🏛️ {player.built.length}/{GOAL}
        </span>
        <span>
          {player.shown.map((r) => ROLES[r].icon).join('')}
          {playing && '❔'.repeat(Math.max(0, player.picked - player.shown.length))}
        </span>
      </p>
      {player.built.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1 text-xs">
          {player.built.map((id) => {
            const { icon, name, cost, type, text } = CARDS[id]
            return (
              <li
                key={id}
                title={text}
                className="rounded border px-1.5 py-0.5"
                style={{ borderColor: TYPES[type].color, background: TYPES[type].tint }}
              >
                {icon} {name} {cost}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Results({ view }: { view: MatchView }) {
  const rows = view.players
    .map((p, i) => ({ i, p, s: score(p.built, view.first === i) }))
    .sort((a, b) => Number(a.p.left) - Number(b.p.left) || b.s.total - a.s.total || b.p.silver - a.p.silver)
  return (
    <table className="mb-6 w-full rounded-xl border border-line bg-white text-center text-sm">
      <thead className="text-xs text-ink-muted">
        <tr>
          {['이름', '건물', '종류', '완성', '합계'].map((h) => (
            <th key={h} className="p-2 font-medium">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ i, p, s }) => (
          <tr key={i} className={`border-t border-line ${view.winners.includes(i) ? 'bg-brand-50 font-semibold' : ''}`}>
            <td className="p-2">
              {view.winners.includes(i) && '🏆 '}
              {view.seats[i].name}
              {p.left && ' (나감)'}
            </td>
            <td>{s.buildings}</td>
            <td>+{s.set}</td>
            <td>+{s.done}</td>
            <td className="text-brand-700">{s.total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
