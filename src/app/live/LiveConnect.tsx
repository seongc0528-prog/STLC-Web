'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Status = 'connecting' | 'offline' | 'error'

const RETRY_MS = 20_000

/**
 * Asks the live-token Edge Function for a display link and moves to the
 * translation engine's caption screen. The link carries a 10-minute token, so
 * it is fetched fresh on every visit and never cached. location.replace keeps
 * /live out of the back history.
 */
export function LiveConnect() {
  const [status, setStatus] = useState<Status>('connecting')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined
    createClient()
      .functions.invoke('live-token', { body: { role: 'display' } })
      .then(({ data, error }) => {
        if (cancelled) return
        if (!error && typeof data?.url === 'string') {
          window.location.replace(data.url)
          return
        }
        setStatus(!error && data?.offline ? 'offline' : 'error')
        retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS)
      })
    return () => {
      cancelled = true
      clearTimeout(retry)
    }
  }, [attempt])

  function tryAgain() {
    setStatus('connecting')
    setAttempt((n) => n + 1)
  }

  return (
    <div className="card mx-auto max-w-xl px-7 py-12 text-center md:px-12">
      {status === 'connecting' ? (
        <>
          <p className="text-lg font-medium text-ink">Connecting…</p>
          <p className="mt-3 text-sm text-ink-muted">The live captions will open in a moment.</p>
        </>
      ) : (
        <>
          <p className="text-lg font-medium text-ink">
            {status === 'offline'
              ? 'Live translation is not available right now.'
              : 'We could not connect to live translation.'}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            It runs during the sermon. This page keeps trying on its own.
          </p>
          <button type="button" onClick={tryAgain} className="btn btn-primary mt-8">
            Try again
          </button>
        </>
      )}
    </div>
  )
}
