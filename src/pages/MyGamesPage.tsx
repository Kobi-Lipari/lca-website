// src/pages/MyGamesPage.tsx
//
// /dashboard/games, My games (WS15 part 6, routed with scanner2 behind the
// sign-in): the signed-in person's scanned games and those of the children
// they look after, which only they see. It fetches GET /api/me/games and
// draws it with MyGamesView; the page itself holds the states around the
// answer: Loading, Failure with Try again, and Offline, when the answer
// this browser kept last time is shown with the time it is from ("Showing
// your games as of 7:00 PM"). The kept copy is read and written inside
// try/catch, and the page works without it.
import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Loader2, TriangleAlert } from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { MyGamesView } from '@/areas/scanner/components/MyGamesView'
import { getMyGames, setChildGameSharing, type MyGamesResponse } from '@/areas/scanner/gamesApi'
import { MY_GAMES_KEPT_KEY } from '@/areas/scanner/myGamesModel'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { formatTime } from '@/lib/format'

interface Kept {
  at: string
  data: MyGamesResponse
}

function readKept(): Kept | null {
  try {
    const text = window.localStorage.getItem(MY_GAMES_KEPT_KEY)
    if (!text) return null
    const parsed = JSON.parse(text) as Kept
    return parsed && typeof parsed.at === 'string' && parsed.data && Array.isArray(parsed.data.tournaments) ? parsed : null
  } catch {
    return null
  }
}

function keep(data: MyGamesResponse): void {
  try {
    window.localStorage.setItem(MY_GAMES_KEPT_KEY, JSON.stringify({ at: new Date().toISOString(), data }))
  } catch {
    // Storage refused or full: the next offline visit shows the failure words instead.
  }
}

const offlineNow = () => typeof navigator !== 'undefined' && navigator.onLine === false

type View =
  | { kind: 'loading' }
  | { kind: 'ready'; data: MyGamesResponse; asOf: string | null }
  | { kind: 'failed' }

export function MyGamesPage() {
  usePageTitle('My games')
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [sharingBusy, setSharingBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  /** Asks for the answer; shows the kept one, with its time, when offline. */
  const load = useCallback(
    () =>
      getMyGames()
        .then((data) => {
          keep(data)
          setView({ kind: 'ready', data, asOf: null })
        })
        .catch(() => {
          const kept = offlineNow() ? readKept() : null
          if (kept) setView({ kind: 'ready', data: kept.data, asOf: formatTime(new Date(kept.at)) })
          else setView({ kind: 'failed' })
        }),
    [],
  )

  useEffect(() => {
    if (!FEATURES.scanner2) return
    const back = () => void load()
    // Started on the next tick, so the effect itself sets no state.
    const first = window.setTimeout(back, 0)
    window.addEventListener('online', back)
    return () => {
      window.clearTimeout(first)
      window.removeEventListener('online', back)
    }
  }, [load])

  if (!FEATURES.scanner2) return <Navigate to="/dashboard" replace />

  const self = view.kind === 'ready' ? view.data.profiles.find((p) => p.self) : undefined
  const subtitle = self?.junior ? 'The games you’ve scanned. Only you and your parents can see this list.' : 'The games you’ve scanned. Only you can see this list.'

  async function setSharing(childId: string, allowed: boolean) {
    setSharingBusy(childId)
    setNotice(null)
    try {
      await setChildGameSharing(childId, allowed)
      await load()
    } catch {
      setNotice("Couldn't save that change. Try again.")
    } finally {
      setSharingBusy(null)
    }
  }

  return (
    <div>
      <PageHero title="My games" subtitle={subtitle} backTo={{ to: '/dashboard', label: 'My LCA' }} />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {view.kind === 'loading' && (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading your games…
          </p>
        )}
        {view.kind === 'failed' && (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-md border border-bad-200 bg-bad-50 p-5 text-bad-900">
            <p className="flex items-center gap-2 font-semibold">
              <TriangleAlert className="size-5" aria-hidden="true" /> Couldn't load your games
            </p>
            <p className="text-sm">Your games are safe. Check your connection and try again.</p>
            <Button type="button" variant="gold" className="h-11 px-5" onClick={() => { setView({ kind: 'loading' }); void load() }}>
              Try again
            </Button>
          </div>
        )}
        {notice && (
          <p role="alert" className="mb-4 text-sm text-ink">
            {notice}
          </p>
        )}
        {view.kind === 'ready' && (
          <MyGamesView
            data={view.data}
            offlineAsOf={view.asOf}
            onChanged={() => void load()}
            onDeleted={() => void load()}
            onSetSharing={(childId, allowed) => void setSharing(childId, allowed)}
            sharingBusy={sharingBusy}
          />
        )}
      </div>
    </div>
  )
}
