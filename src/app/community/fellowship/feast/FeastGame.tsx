'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  COURSES,
  DISHES,
  EMPTY_ROOM,
  GUESTS,
  GUEST_POINTS,
  HAND_LIMIT,
  INGREDIENTS,
  KEEP_LIMIT,
  MAX_PLAYERS,
  MIN_PLAYERS,
  cook,
  discard,
  handSize,
  keep,
  leave,
  payment,
  pointsOf,
  reopen,
  sit,
  skip,
  start,
  takeBasket,
  tally,
  type FeastState,
  type Lobby,
  type Match,
  type PlayerState,
  type Seat,
} from '@/lib/feast'
import { Fireworks } from '@/components/Fireworks'

/**
 * 방 하나(game_rooms 의 'feast' 줄)를 모두가 함께 본다.
 * 누른 동작은 브라우저에서 계산해 save_game_room 으로 저장하고, 그 사이 판이 바뀌었으면 버리고 새로 읽는다.
 * 새 판은 Realtime 으로 받고, 연결이 끊겨도 따라가도록 몇 초마다 다시 읽는다.
 */

const ROOM_ID = 'feast'
const POLL_MS = 4000
/** 이만큼 멈춰 있으면 차례 건너뛰기·방 비우기를 연다. 방 비우기는 DB 함수의 3분보다 조금 길게. */
const SKIP_AFTER_MS = 90_000
const CLEAR_AFTER_MS = 190_000

/** 세로 화면에서는 이 안의 글자를 모두 한 단계쯤 키운다. */
const PORTRAIT_TEXT =
  'portrait:[--text-xs:0.875rem] portrait:[--text-sm:1rem] portrait:[--text-base:1.125rem] portrait:[--text-lg:1.25rem] portrait:[--text-xl:1.4rem] portrait:[--text-2xl:1.75rem]'

type Room = { state: FeastState; version: number }
type Act = (move: (s: FeastState) => FeastState | null) => void

export function FeastGame({ me }: { me: Seat }) {
  const [supabase] = useState(createClient)
  const [room, setRoom] = useState<Room | null>(null)
  const [idle, setIdle] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const saving = useRef(false)

  const load = useCallback(async (): Promise<Room | null> => {
    const { data, error } = await supabase
      .from('game_rooms')
      .select('state, version, updated_at')
      .eq('id', ROOM_ID)
      .maybeSingle()
    if (error || !data) {
      setMessage('게임방에 연결하지 못했어요. 잠시 뒤 다시 시도합니다.')
      return null
    }
    setMessage((m) => (m.startsWith('게임방에') ? '' : m))
    setIdle(Date.now() - new Date(data.updated_at).getTime())
    const fresh: Room = { state: data.state, version: data.version }
    setRoom((prev) => (prev && prev.version >= fresh.version ? prev : fresh))
    return fresh
  }, [supabase])

  useEffect(() => {
    const first = setTimeout(load, 0)
    const poll = setInterval(() => {
      if (!document.hidden) load()
    }, POLL_MS)
    document.addEventListener('visibilitychange', load)
    const channel = supabase
      .channel('feast-room')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'game_rooms', filter: `id=eq.${ROOM_ID}` },
        load,
      )
      .subscribe()
    return () => {
      clearTimeout(first)
      clearInterval(poll)
      document.removeEventListener('visibilitychange', load)
      supabase.removeChannel(channel)
    }
  }, [supabase, load])

  const save = (version: number, next: FeastState) =>
    supabase.rpc('save_game_room', { p_id: ROOM_ID, p_version: version, p_state: next })

  const act: Act = async (move) => {
    if (!room || saving.current) return
    let next = move(room.state)
    if (!next) return
    saving.current = true
    setBusy(true)
    setMessage('')
    let result = await save(room.version, next)
    if (!result.error && result.data === null) {
      // 둘이 거의 동시에 앉은 경우: 대기실에서는 새 판에 대고 한 번 더 해 본다
      const fresh = await load()
      next = room.state.phase === 'lobby' && fresh?.state.phase === 'lobby' ? move(fresh.state) : null
      if (fresh && next) result = await save(fresh.version, next)
    }
    if (result.error) setMessage('저장하지 못했어요. 다시 눌러 주세요.')
    else if (result.data === null || !next) setMessage('그 사이 판이 바뀌었어요. 다시 골라 주세요.')
    else {
      setIdle(0)
      setRoom({ state: next, version: result.data })
    }
    if (result.error || result.data === null) await load()
    saving.current = false
    setBusy(false)
  }

  if (!room) return <p className="py-20 text-center text-sm text-ink-muted">{message || '게임방에 들어가는 중…'}</p>

  const { state } = room
  return (
    <div aria-busy={busy} className={PORTRAIT_TEXT}>
      <p role="status" className="mb-3 min-h-5 text-center text-sm text-red-700">
        {message}
      </p>
      {state.phase === 'lobby' ? (
        <LobbyView state={state} me={me} idle={idle} busy={busy} act={act} />
      ) : (
        <MatchView state={state} me={me} idle={idle} busy={busy} act={act} />
      )}
    </div>
  )
}

type ViewProps<S> = { state: S; me: Seat; idle: number; busy: boolean; act: Act }

const smallButton =
  'rounded-full px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-35'
const quiet = `${smallButton} border border-line bg-white text-ink-soft hover:border-brand-500`
const solid = `${smallButton} bg-brand-600 text-white hover:bg-brand-700`

// ── 대기실 ─────────────────────────────────────────────────

function LobbyView({ state, me, idle, busy, act }: ViewProps<Lobby>) {
  const seated = state.seats.some((s) => s.uid === me.uid)
  const full = state.seats.length >= MAX_PLAYERS
  return (
    <div className="card mx-auto max-w-md p-8">
      <p className="eyebrow">Waiting room</p>
      <h2 className="display mt-2 text-xl">
        대기실 {state.seats.length}/{MAX_PLAYERS}
      </h2>
      <ul className="mt-6 grid gap-2">
        {Array.from({ length: MAX_PLAYERS }, (_, i) => {
          const seat = state.seats[i]
          return (
            <li
              key={i}
              className={`rounded-lg border px-4 py-3 text-sm ${
                seat ? 'border-brand-200 bg-brand-50 font-medium' : 'border-dashed border-line text-ink-muted'
              }`}
            >
              {seat ? `${seat.name}${seat.uid === me.uid ? ' (나)' : ''}` : '빈자리'}
            </li>
          )
        })}
      </ul>

      {seated ? (
        <div className="mt-6 grid gap-3">
          <button
            className="btn btn-primary w-full disabled:opacity-40"
            disabled={busy || state.seats.length < MIN_PLAYERS}
            onClick={() => act(start)}
          >
            {state.seats.length < MIN_PLAYERS ? '한 명 더 기다리는 중…' : `${state.seats.length}명으로 시작`}
          </button>
          <button className={quiet} disabled={busy} onClick={() => act((s) => leave(s, me.uid))}>
            자리 비우기
          </button>
        </div>
      ) : (
        <button
          className="btn btn-primary mt-6 w-full disabled:opacity-40"
          disabled={busy || full}
          onClick={() => act((s) => sit(s, me))}
        >
          {full ? '자리가 다 찼어요' : '자리에 앉기'}
        </button>
      )}
      {state.seats.length > 0 && idle > CLEAR_AFTER_MS && (
        <button className={`${quiet} mt-3 w-full`} disabled={busy} onClick={() => act(() => EMPTY_ROOM)}>
          오래 비어 있던 방이면 모두 비우기
        </button>
      )}
    </div>
  )
}

// ── 게임 화면 ──────────────────────────────────────────────

function MatchView({ state, me, idle, busy, act }: ViewProps<Match>) {
  const mine = state.seats.findIndex((s) => s.uid === me.uid)
  const player = mine >= 0 ? state.players[mine] : null
  const playing = state.phase === 'playing'
  const myTurn = playing && mine === state.turn
  const canAct = myTurn && !state.discarding && !busy
  const active = player !== null && !player.left
  const turnName = state.seats[state.turn].name
  // 끝나는 순간을 함께 본 사람에게만. 이미 끝난 방에 들어온 사람에게는 터뜨리지 않는다
  const [sawPlaying] = useState(playing)

  /** 이만큼 받으면 버려야 하는 개수 */
  const excess = (gain: number) => (player ? Math.max(0, handSize(player) + gain - HAND_LIMIT) : 0)
  const confirmExcess = (gain: number) => {
    const over = excess(gain)
    return (
      over === 0 ||
      window.confirm(`재료가 ${HAND_LIMIT + over}개가 되어 ${HAND_LIMIT}개를 넘어요. ${over}개를 버려야 하는데 가져올까요?`)
    )
  }

  const card = (id: number, kept = false) => (
    <DishCard key={id} id={id} player={player}>
      {active && playing && (
        <div className="mt-2 flex gap-1.5">
          <button
            className={`${solid} flex-1`}
            disabled={!canAct || !payment(player, DISHES[id])}
            onClick={() => act((s) => cook(s, id))}
          >
            만들기
          </button>
          {!kept && (
            <button
              className={quiet}
              disabled={!canAct || player.kept.length >= KEEP_LIMIT}
              onClick={() => {
                if (confirmExcess(1)) act((s) => keep(s, id))
              }}
            >
              찜
            </button>
          )}
        </div>
      )}
    </DishCard>
  )

  return (
    <div className="grid gap-8 portrait:gap-5 landscape:lg:grid-cols-[minmax(0,1fr)_19rem] landscape:lg:items-start">
      {!playing && sawPlaying && <Fireworks />}
      {playing && (
        <div
          key={state.turn}
          aria-hidden
          className="pointer-events-none fixed inset-0 z-50 flex animate-turn-flash items-center justify-center p-6 motion-reduce:hidden"
        >
          <span
            className={`rounded-2xl px-8 py-5 text-center text-3xl font-bold shadow-[var(--shadow-brand)] ${
              myTurn ? 'bg-brand-600 text-white' : 'bg-white text-brand-700'
            }`}
          >
            {myTurn ? '내 차례예요!' : `${turnName} 님 차례`}
          </span>
        </div>
      )}
      <div className="min-w-0">
        <div
          key={`${state.phase}-${state.turn}`}
          className={`mb-6 animate-turn-pulse rounded-xl px-5 py-3 text-center text-sm font-medium motion-reduce:animate-none ${
            myTurn ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-700'
          }`}
        >
          {!playing
            ? `잔치 끝! ${state.winners.map((i) => state.seats[i].name).join(', ')} 님이 이겼어요 🎉`
            : myTurn
              ? state.discarding
                ? `재료가 ${HAND_LIMIT}개를 넘었어요. 아래 내 재료에서 버릴 것을 눌러 주세요.`
                : '내 차례예요. 바구니·만들기·찜 중 하나를 고르세요.'
              : `${turnName} 님의 차례예요.${active ? '' : ' (구경 중)'}`}
          {playing && state.lastRound && ' · 마지막 바퀴'}
        </div>

        {playing && active && !myTurn && idle > SKIP_AFTER_MS && (
          <button
            className={`${quiet} mb-4 w-full`}
            disabled={busy}
            onClick={() => act(skip)}
          >
            {turnName} 님 차례 건너뛰기
          </button>
        )}
        {playing && idle > CLEAR_AFTER_MS && (
          <button
            className={`${quiet} mb-4 w-full`}
            disabled={busy}
            onClick={() => {
              if (window.confirm('진행 중이던 게임을 지우고 방을 비울까요?')) act(() => EMPTY_ROOM)
            }}
          >
            멈춘 게임 지우고 방 비우기
          </button>
        )}

        {!playing && (
          <div className="mb-6 text-center">
            <button className="btn btn-primary" disabled={busy} onClick={() => act(reopen)}>
              대기실로 돌아가기
            </button>
          </div>
        )}

        <Heading>손님 · {GUEST_POINTS}점씩</Heading>
        <ul className="mb-7 flex flex-wrap gap-2">
          {state.guests.map((g) => (
            <li key={g} className="rounded-xl border border-line bg-white px-3 py-2 text-xs">
              <span className="mr-1 text-base" aria-hidden>
                {GUESTS[g].icon}
              </span>
              <b>{GUESTS[g].name}</b> <span className="text-ink-muted">{GUESTS[g].wants}</span>
              {player && (
                <b className="ml-1.5 text-brand-600">
                  나 {GUESTS[g].have(tally(player))}/{GUESTS[g].need}
                </b>
              )}
            </li>
          ))}
          {state.guests.length === 0 && <li className="text-xs text-ink-muted">손님이 모두 자리에 앉았어요.</li>}
        </ul>

        <Heading>바구니</Heading>
        <div className="mb-7 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {state.baskets.map((b, i) => {
            const over = canAct ? excess(b.length) : 0
            return (
            <button
              key={i}
              disabled={!canAct}
              onClick={() => {
                if (confirmExcess(b.length)) act((s) => takeBasket(s, i))
              }}
              aria-label={`바구니: ${b.map((g) => INGREDIENTS[g].name).join(', ')}${over ? `. 가져오면 ${over}개를 버려야 해요` : ''}`}
              className="rounded-xl border border-[#c9a566] bg-[#f7ead0] py-3 text-2xl transition enabled:hover:-translate-y-0.5 enabled:hover:border-brand-500 disabled:cursor-default disabled:opacity-70"
            >
              {b.map((g) => INGREDIENTS[g].icon).join(' ')}
              {over > 0 && (
                <span className="mt-1 block text-xs font-semibold text-red-700">⚠ {over}개 버려야 해요</span>
              )}
            </button>
            )
          })}
        </div>

        {[2, 1, 0].map((course) => (
          <div key={course} className="mb-6">
            <Heading>{COURSES[course]}</Heading>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {state.table[course].map((id, i) =>
                id === null ? (
                  <div key={`empty-${i}`} className="min-h-32 rounded-xl border border-dashed border-line" />
                ) : (
                  card(id)
                ),
              )}
            </div>
          </div>
        ))}

        {player && (
          <section className="mt-8 rounded-2xl border-2 border-brand-300 bg-brand-50 p-4">
            <Heading>
              내 재료 {handSize(player)}/{HAND_LIMIT}
            </Heading>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {INGREDIENTS.map((g, i) => (
                <button
                  key={g.name}
                  disabled={!myTurn || !state.discarding || busy || !player.hand[i]}
                  onClick={() => act((s) => discard(s, i))}
                  aria-label={`${g.name} ${player.hand[i]}개${state.discarding && myTurn ? ' 버리기' : ''}`}
                  className="rounded-xl border bg-white py-2 text-center text-sm font-semibold enabled:ring-2 enabled:ring-red-400"
                  style={{ borderColor: g.color, color: g.color }}
                >
                  <span className="mr-1 text-xl">{g.icon}</span>
                  {player.hand[i]}
                  <span className="block text-xs font-normal text-ink-muted">
                    {i < 5 ? `단골 ${tally(player).regulars[i]}` : '아무 재료'}
                  </span>
                </button>
              ))}
            </div>
            <MyDishes player={player} />
            {player.kept.length > 0 && (
              <div className="mt-5">
                <Heading>찜한 요리</Heading>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{player.kept.map((id) => card(id, true))}</div>
              </div>
            )}
          </section>
        )}
        {playing && active && (
          <button
            className={`${quiet} mt-4 w-full`}
            disabled={busy}
            onClick={() => {
              if (window.confirm('게임에서 나갈까요? 이번 판에는 다시 들어올 수 없어요.')) act((s) => leave(s, me.uid))
            }}
          >
            게임에서 나가기
          </button>
        )}
      </div>

      <aside className="grid gap-3 portrait:order-first portrait:grid-cols-2">
        {state.seats.map((s, i) => (
          <PlayerCard
            key={s.uid}
            name={`${s.name}${i === mine ? ' (나)' : ''}`}
            player={state.players[i]}
            current={playing && i === state.turn}
            winner={state.winners.includes(i)}
          />
        ))}
        <div className="rounded-xl border border-line bg-white p-4 portrait:col-span-2 portrait:p-3">
          <Heading>지난 일</Heading>
          <ol className="grid gap-1 text-xs text-ink-soft portrait:max-h-28 portrait:overflow-y-auto">
            {state.log
              .map((line, i) => <li key={i}>{line}</li>)
              .reverse()}
          </ol>
        </div>
      </aside>
    </div>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-xs font-semibold text-brand-700">{children}</h3>
}

/** 내가 만든 요리를 단계별로 몇 개인지, 무엇인지 보여 준다. */
function MyDishes({ player }: { player: PlayerState }) {
  const { courses, total } = tally(player)
  return (
    <div className="mt-5">
      <Heading>내가 만든 요리 {total}개</Heading>
      <dl className="grid gap-2 sm:grid-cols-3">
        {[2, 1, 0].map((c) => (
          <div key={c} className="rounded-xl border border-line bg-white px-3 py-2">
            <dt className="flex items-baseline justify-between text-sm font-semibold">
              {COURSES[c]} <span className="text-lg text-brand-700">{courses[c]}개</span>
            </dt>
            <dd className="mt-1 text-xs text-ink-muted">
              {player.dishes
                .map((id) => DISHES[id])
                .filter((d) => d.course === c)
                .map((d) => `${INGREDIENTS[d.gives].icon} ${d.name}`)
                .join(', ') || '아직 없어요'}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** 요리 카드. 비용은 원래 개수로 적고, 내 단골 덕에 덜 드는 만큼은 흐리게 보인다. */
function DishCard({ id, player, children }: { id: number; player: PlayerState | null; children?: ReactNode }) {
  const dish = DISHES[id]
  const gives = INGREDIENTS[dish.gives]
  const regulars = player ? tally(player).regulars : [0, 0, 0, 0, 0]
  return (
    <div className="flex flex-col rounded-xl border-2 p-3" style={{ borderColor: gives.color, background: gives.tint }}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold">{dish.name}</span>
        {dish.points > 0 && (
          <span className="shrink-0 text-lg leading-none font-bold" style={{ color: gives.color }}>
            {dish.points}점
          </span>
        )}
      </div>
      <p className="mt-1 text-xs" style={{ color: gives.color }}>
        {gives.icon} {gives.name} 단골
      </p>
      <ul className="mt-auto flex flex-wrap gap-x-2 gap-y-1 pt-3 text-sm font-semibold">
        {dish.cost.map((n, i) => {
          if (!n) return null
          const need = Math.max(0, n - regulars[i])
          return (
            <li key={i} className={need ? '' : 'opacity-35'} aria-label={`${INGREDIENTS[i].name} ${need}개`}>
              {INGREDIENTS[i].icon}
              {need}
              {need < n && <s className="ml-0.5 text-xs font-normal text-ink-muted">{n}</s>}
            </li>
          )
        })}
      </ul>
      {children}
    </div>
  )
}

function PlayerCard({
  name,
  player,
  current,
  winner,
}: {
  name: string
  player: PlayerState
  current: boolean
  winner: boolean
}) {
  const { regulars, courses } = tally(player)
  return (
    <section
      className={`min-w-0 rounded-xl border-2 bg-white p-4 portrait:p-3 ${current ? 'border-brand-500' : 'border-line'} ${
        player.left ? 'opacity-50' : ''
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">
          {winner && '👑 '}
          {name}
          {player.left && ' · 나감'}
        </h3>
        <span className="shrink-0 text-lg font-bold text-brand-700">{pointsOf(player)}점</span>
      </div>
      <table className="mt-2 w-full text-center text-xs">
        <thead>
          <tr>
            <th className="sr-only">종류</th>
            {INGREDIENTS.map((g) => (
              <th key={g.name} className="text-[12px] font-normal" aria-label={g.name}>
                {g.icon}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th className="text-left font-normal whitespace-nowrap text-ink-muted">재료</th>
            {player.hand.map((n, i) => (
              <td key={i}>{n}</td>
            ))}
          </tr>
          <tr>
            <th className="text-left font-normal whitespace-nowrap text-ink-muted">단골</th>
            {regulars.map((n, i) => (
              <td key={i} className={n ? 'font-bold' : 'text-ink-muted'}>
                {n}
              </td>
            ))}
            <td />
          </tr>
        </tbody>
      </table>
      <p className="mt-2 flex flex-wrap gap-x-2 text-xs" aria-label="만든 요리">
        {COURSES.map((course, i) => (
          <span key={course} className={`whitespace-nowrap ${courses[i] ? '' : 'text-ink-muted'}`}>
            {course.split(' ')[0]} <b>{courses[i]}</b>
          </span>
        ))}
      </p>
      {(player.kept.length > 0 || player.guests.length > 0) && (
        <p className="mt-2 text-xs text-ink-muted">
          {player.guests.map((g) => GUESTS[g].icon).join(' ')}
          {player.kept.length > 0 && ` 찜: ${player.kept.map((id) => DISHES[id].name).join(', ')}`}
        </p>
      )}
    </section>
  )
}
