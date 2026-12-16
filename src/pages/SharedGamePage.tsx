// src/pages/SharedGamePage.tsx
//
// /g/:slug (WS15 part 5, routed with scanner2): a game its owner shares
// with Anyone with the link, read only, for whoever holds the link, signed
// in or not. The board in piece images, the moves, Play through, Open in
// lichess and Download PGN (GameViewer), and never the photo. The page asks
// not to be indexed while it is drawn (a robots meta tag in the head, added
// and taken away as ClubReplyPage does) and carries no structured data; it
// is in no sitemap. Once the owner sets the game back to Only me, the link
// answers 404 and the page says so in words.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'

import { GameViewer } from '@/areas/scanner/components/GameViewer'
import { getSharedGame, type SharedGame } from '@/areas/scanner/gamesApi'
import { LINK_OFF_WORDS } from '@/areas/scanner/myGamesModel'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { ApiError } from '@/lib/http'

/** No index of the page while it is drawn, taken away when it goes. */
function useNoIndex() {
  useEffect(() => {
    const meta = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex, nofollow' })
    meta.setAttribute('data-shared-game', '')
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

type View = { kind: 'loading' } | { kind: 'ready'; game: SharedGame } | { kind: 'gone' } | { kind: 'failed' }

export function SharedGamePage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useNoIndex()
  usePageTitle(view.kind === 'ready' ? `${view.game.whiteName || 'White'} vs ${view.game.blackName || 'Black'}` : 'Shared game')

  useEffect(() => {
    if (!FEATURES.scanner2) return
    let live = true
    getSharedGame(slug)
      .then((game) => live && setView({ kind: 'ready', game }))
      .catch((err: unknown) => live && setView({ kind: err instanceof ApiError && err.status === 404 ? 'gone' : 'failed' }))
    return () => {
      live = false
    }
  }, [slug, attempt])

  const gone = !FEATURES.scanner2 || view.kind === 'gone'

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {gone ? (
        <div data-slot="shared-game-gone" className="flex flex-col items-start gap-3">
          <h1 className="text-2xl font-bold text-ink">{LINK_OFF_WORDS.title}</h1>
          <p className="text-ink">{LINK_OFF_WORDS.body}</p>
          <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus">
            Go to the home page
          </Link>
        </div>
      ) : view.kind === 'loading' ? (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading the game…
        </p>
      ) : view.kind === 'failed' ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <h1 className="text-2xl font-bold text-ink">Couldn't load this game</h1>
          <p className="text-ink">Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => {
              setView({ kind: 'loading' })
              setAttempt((n) => n + 1)
            }}
            className="min-h-11 rounded-md border border-hairline bg-surface px-4 font-medium text-ink outline-none hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-focus"
          >
            Try again
          </button>
        </div>
      ) : view.kind === 'ready' ? (
        <>
          <GameViewer
            pgn={view.game.pgn}
            whiteName={view.game.whiteName}
            blackName={view.game.blackName}
            eventName={view.game.eventName}
            section={view.game.section}
            round={view.game.round}
            board={view.game.board}
            playedOn={view.game.playedOn}
            result={view.game.result}
            headingLevel={1}
          />
          <p className="mt-8 text-sm text-ink-muted">
            Shared from a scoresheet scanned on louisianachess.org. Only people with this link can open it.
          </p>
        </>
      ) : null}
    </div>
  )
}
