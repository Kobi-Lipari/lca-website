// src/pages/GameReviewPage.tsx
//
// /dashboard/games/:id (WS15 parts 3 to 5, routed with scanner2 behind the
// sign-in): one saved game, for its owner and the owner's guardians. It
// loads the draft (GET /api/games/:id), works the game out in this browser
// from the saved reading with the decoder in a worker (decodeInBackground,
// so opening a draft again never pays for a second reading), replays the
// saved fixes onto it, and draws the review (ReviewPanes, with the fix
// panel inside it).
//
// Each fix is sent to the draft as it is made (PATCH with the fixes and the
// moves left to check), so the same game opened on another device shows
// it; with no connection the fixes wait in this browser (offlineQueue.ts)
// and go when it returns. Once no move is marked Check this, the page also
// sends the game record (the PGN, which the server replays as legal moves)
// and opens the finish card below the review.
//
// The other states in words: Loading; Reading, with Check again (the
// scanner page is the one that asks about a job on its own); Couldn't read;
// Reading stopped; Not found (the same for a game that is someone else's);
// and Couldn't load, with Try again.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2 } from 'lucide-react'

import { STAGE_WORDS, WORDS } from '@domain/scanner/words'
import { EditGameDetails, type GameDetailsValues } from '@/areas/scanner/components/EditGameDetails'
import { FinishCard, type GameProfile } from '@/areas/scanner/components/FinishCard'
import { ReviewPanes } from '@/areas/scanner/components/ReviewPanes'
import { buildGamePgn } from '@/areas/scanner/gamePgn'
import {
  getGame,
  getGamePhotoUrl,
  getMyGames,
  getMyTournamentGames,
  patchGame,
  type ScannedGameDetail,
  type ScannedGamePatchRequest,
  type TournamentGameChoice,
} from '@/areas/scanner/gamesApi'
import { gameStateWords } from '@/areas/scanner/gameWords'
import { NOT_FOUND_WORDS, QUEUED_WORDS, SAVE_FAILED_WORDS, detailsOf } from '@/areas/scanner/myGamesModel'
import { createFixQueue } from '@/areas/scanner/offlineQueue'
import { tagPages } from '@/areas/scanner/reviewModel'
import { replayFixes, summarize, type ReviewFix, type ReviewSnapshot, type ReviewSummary } from '@/areas/scanner/reviewSession'
import type { GameDetails, ReviewPhoto } from '@/areas/scanner/reviewTypes'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { ApiError } from '@/lib/http'
import { decodeInBackground } from '@/lib/scanner/decodeInBackground'
import { mergePages } from '@/lib/scanner/mergePages'
import type { RawScan } from '@/lib/scanner/types'

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; game: ScannedGameDetail }
  | { kind: 'not-found' }
  | { kind: 'failed' }

interface Prepared {
  scan: RawScan
  initial: ReviewSnapshot
  fixes: ReviewFix[]
}

function isFix(value: unknown): value is ReviewFix {
  if (!value || typeof value !== 'object') return false
  const fix = value as Record<string, unknown>
  if (fix.kind === 'keep-result') return true
  if (fix.kind === 'cut') return Number.isInteger(fix.ply)
  return fix.kind === 'move' && Number.isInteger(fix.ply) && typeof fix.san === 'string'
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/** A failure worth keeping the fixes for: no connection, or the server not answering properly. */
const worthQueueing = (err: unknown) => !(err instanceof ApiError) || err.status >= 500

export function GameReviewPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  usePageTitle('Check your game')
  const online = useOnline()
  const queue = useMemo(() => createFixQueue(), [])

  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [prepareFailed, setPrepareFailed] = useState(false)
  const [photoSet, setPhotoSet] = useState<{ key: string; list: ReviewPhoto[] } | null>(null)
  const [summary, setSummary] = useState<ReviewSummary | null>(null)
  const [profiles, setProfiles] = useState<GameProfile[]>([])
  const [choices, setChoices] = useState<TournamentGameChoice[] | null>(null)
  const [choicesFailed, setChoicesFailed] = useState(false)
  const [syncWords, setSyncWords] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const game = load.kind === 'ready' ? load.game : null
  const gameRef = useRef<ScannedGameDetail | null>(null)
  const fixesRef = useRef<ReviewFix[]>([])
  const summaryRef = useRef<ReviewSummary | null>(null)
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const preparedFor = useRef<string | null>(null)
  const finishHeading = useRef<HTMLHeadingElement>(null)
  const lastFlags = useRef<number | null>(null)

  const setGame = useCallback((next: ScannedGameDetail) => {
    gameRef.current = next
    setLoad({ kind: 'ready', game: next })
  }, [])

  // ── Loading the draft ──
  useEffect(() => {
    if (!FEATURES.scanner2) return
    let live = true
    getGame(id)
      .then((g) => live && setGame(g))
      .catch((err: unknown) => live && setLoad({ kind: err instanceof ApiError && err.status === 404 ? 'not-found' : 'failed' }))
    return () => {
      live = false
    }
  }, [id, attempt, setGame])

  const stillReading = game !== null && (game.state === 'reading' || (game.state === 'to_check' && game.reading === null))
  const [checking, setChecking] = useState(false)
  /** Check again, on the member's tap: the scanner page asks about a job on its own; this page waits to be asked. */
  const checkAgain = useCallback(() => {
    setChecking(true)
    getGame(id)
      .then(setGame)
      .catch(() => {})
      .finally(() => setChecking(false))
  }, [id, setGame])

  // ── Sending the fixes ──
  const send = useCallback(
    (fixes: ReviewFix[], next: ReviewSummary) => {
      const current = gameRef.current
      if (!current) return
      const body: ScannedGamePatchRequest = { fixes, flagsOpen: next.flagsOpen }
      if (next.flagsOpen === 0 && next.sans.length > 0) body.pgn = buildGamePgn(next.sans, detailsOf(current))
      chain.current = chain.current.then(async () => {
        try {
          const answer = await patchGame(current.id, body)
          queue.remove(current.id)
          setSyncWords(null)
          if (answer.game) setGame(answer.game)
        } catch (err) {
          if (worthQueueing(err)) {
            queue.put(current.id, fixes)
            setSyncWords(QUEUED_WORDS)
          } else {
            setSyncWords(err instanceof Error ? err.message : SAVE_FAILED_WORDS)
          }
        }
      })
    },
    [queue, setGame],
  )

  const onFixesChange = useCallback(
    (fixes: ReviewFix[], next: ReviewSummary) => {
      fixesRef.current = fixes
      summaryRef.current = next
      setSummary(next)
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const current = gameRef.current
        if (current) queue.put(current.id, fixes)
        setSyncWords(QUEUED_WORDS)
        return
      }
      send(fixes, next)
    },
    [queue, send],
  )

  // ── Working the game out from the saved reading, once per draft ──
  useEffect(() => {
    if (!game || !Array.isArray(game.reading) || game.reading.length === 0) return
    if (preparedFor.current === game.id) return
    preparedFor.current = game.id
    const scan = mergePages(tagPages(game.reading as RawScan[]))
    const waiting = queue.get(game.id)
    const fixes = waiting ? waiting.fixes : (game.fixes ?? []).filter(isFix)
    let live = true
    replayFixes(scan, fixes, decodeInBackground)
      .then((initial) => {
        if (!live) return
        const first = summarize(initial)
        fixesRef.current = fixes
        summaryRef.current = first
        setSummary(first)
        setPrepared({ scan, initial, fixes })
        // The draft learns how many moves are left to check, and gets its record once none is.
        if (waiting || game.flagsOpen !== first.flagsOpen || (first.flagsOpen === 0 && game.pgn === null)) send(fixes, first)
      })
      .catch(() => live && setPrepareFailed(true))
    return () => {
      live = false
      if (preparedFor.current === game.id) preparedFor.current = null
    }
    // Prepared once per draft: later answers about the same draft must not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, game?.reading ? 'read' : 'unread'])

  // Back online: the fixes that waited go now.
  useEffect(() => {
    if (!online) return
    const current = gameRef.current
    if (current && queue.get(current.id) && summaryRef.current) send(fixesRef.current, summaryRef.current)
  }, [online, queue, send])

  // ── The photos, while kept ──
  const photoKey = game ? `${game.id}:${game.photoAvailable ? game.pages : 0}` : ''
  useEffect(() => {
    if (!game || !game.photoAvailable) return
    let live = true
    const made: string[] = []
    const pages = Array.from({ length: game.pages }, (_, i) => i + 1)
    Promise.all(
      pages.map(async (page) => {
        const url = await getGamePhotoUrl(game.id, page)
        made.push(url)
        return { page, url }
      }),
    )
      .then((list) => live && setPhotoSet({ key: photoKey, list }))
      .catch(() => live && setPhotoSet(null))
    return () => {
      live = false
      for (const url of made) URL.revokeObjectURL(url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey])

  // ── Whose game, for a guardian's chips and a junior's line ──
  useEffect(() => {
    if (!FEATURES.scanner2) return
    getMyGames()
      .then((d) => setProfiles(d.profiles))
      .catch(() => {})
  }, [])

  const photos = game?.photoAvailable && photoSet?.key === photoKey ? photoSet.list : null
  const finished = summary !== null && summary.flagsOpen === 0 && game !== null && !stillReading

  const loadChoices = useCallback(() => {
    setChoicesFailed(false)
    setChoices(null)
    getMyTournamentGames()
      .then(setChoices)
      .catch(() => setChoicesFailed(true))
  }, [])
  const wantChoices = finished && choices === null && !choicesFailed
  useEffect(() => {
    if (!wantChoices) return
    getMyTournamentGames()
      .then(setChoices)
      .catch(() => setChoicesFailed(true))
  }, [wantChoices])

  // The finish card takes the focus when the last move is checked, or when the page was opened at it.
  useEffect(() => {
    if (!summary) return
    const before = lastFlags.current
    lastFlags.current = summary.flagsOpen
    const opened = summary.flagsOpen === 0 && ((before !== null && before > 0) || (before === null && location.hash === '#finish'))
    if (opened) requestAnimationFrame(() => finishHeading.current?.focus())
  }, [summary, location.hash])

  if (!FEATURES.scanner2) return <Navigate to="/dashboard" replace />

  async function patchFromCard(patch: ScannedGamePatchRequest) {
    if (!game) return
    setSaving(true)
    setFinishError(null)
    try {
      const answer = await patchGame(game.id, patch)
      if (answer.removed) navigate('/dashboard/games')
      else if (answer.game) setGame(answer.game)
    } catch (err) {
      setFinishError(err instanceof ApiError && err.status < 500 ? err.message : SAVE_FAILED_WORDS)
    } finally {
      setSaving(false)
    }
  }

  async function done(keep: boolean) {
    if (!game) return
    if (keep) {
      navigate('/dashboard/games')
      return
    }
    setSaving(true)
    setFinishError(null)
    try {
      await patchGame(game.id, { keepInMyGames: false })
      navigate('/dashboard/games')
    } catch {
      setFinishError(SAVE_FAILED_WORDS)
    } finally {
      setSaving(false)
    }
  }

  async function saveDetails(values: GameDetailsValues) {
    if (!game) return
    setSaving(true)
    setEditError(null)
    try {
      const answer = await patchGame(game.id, { details: values })
      if (answer.game) {
        gameRef.current = answer.game
        setGame(answer.game)
        // The record's tags follow the details.
        if (summaryRef.current && summaryRef.current.flagsOpen === 0) send(fixesRef.current, summaryRef.current)
      }
      setEditing(false)
    } catch {
      setEditError(SAVE_FAILED_WORDS)
    } finally {
      setSaving(false)
    }
  }

  const owner = game ? profiles.find((p) => p.memberId === game.memberId) : undefined
  const details: GameDetails = game
    ? {
        white: game.whiteName,
        black: game.blackName,
        event: game.eventName,
        section: game.section,
        round: game.round,
        board: game.board,
        playedOn: game.playedOn,
        result: game.result === '*' ? null : game.result,
        matchedFromPairings: game.tournamentGameId !== null,
        juniorFirstName: game.junior && owner ? owner.name : null,
      }
    : {}

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Link to="/dashboard/games" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus">
        <ArrowLeft className="size-4" aria-hidden="true" /> My games
      </Link>
      <h1 className="mt-2 mb-4 text-2xl font-bold text-ink">Check your game</h1>

      {load.kind === 'not-found' ? (
        <div data-slot="review-not-found" className="flex flex-col gap-2">
          <p className="text-lg font-semibold text-ink">{NOT_FOUND_WORDS.title}</p>
          <p className="text-ink">{NOT_FOUND_WORDS.body}</p>
        </div>
      ) : load.kind === 'failed' || prepareFailed ? (
        <ReviewPanes
          scan={null}
          initial={null}
          photos={null}
          details={{}}
          failed
          onRetry={() => {
            preparedFor.current = null
            setPrepareFailed(false)
            setPrepared(null)
            setLoad({ kind: 'loading' })
            setAttempt((n) => n + 1)
          }}
        />
      ) : game && stillReading ? (
        <ReadingCard game={game} checking={checking} onCheck={checkAgain} />
      ) : game && (game.state === 'unreadable' || game.state === 'failed') ? (
        <EndedCard game={game} />
      ) : (
        <>
          <ReviewPanes
            scan={prepared?.scan ?? null}
            initial={prepared?.initial ?? null}
            initialFixes={prepared?.fixes}
            photos={photos}
            details={details}
            offline={!online}
            onFixesChange={onFixesChange}
            onEditDetails={() => {
              setEditError(null)
              setEditing(true)
            }}
          />
          <p role="status" data-slot="review-sync" className="mt-3 text-sm text-ink empty:hidden">
            {syncWords}
          </p>
          {game && finished && summary && (
            <FinishCard
              ref={finishHeading}
              className="mt-8"
              game={game}
              sans={summary.sans}
              pgn={summary.sans.length > 0 ? buildGamePgn(summary.sans, detailsOf(game)) : null}
              finalFen={summary.finalFen}
              flagsOpen={summary.flagsOpen}
              profiles={profiles}
              choices={choices}
              choicesFailed={choicesFailed}
              onRetryChoices={loadChoices}
              saving={saving}
              error={finishError}
              offline={!online}
              onPatch={(patch) => void patchFromCard(patch)}
              onDone={(keep) => void done(keep)}
            />
          )}
          {game && editing && (
            <EditGameDetails open game={game} saving={saving} error={editError} onSave={(v) => void saveDetails(v)} onClose={() => setEditing(false)} />
          )}
        </>
      )}
    </div>
  )
}

function ReadingCard({ game, checking, onCheck }: { game: ScannedGameDetail; checking: boolean; onCheck: () => void }) {
  return (
    <div data-slot="review-reading" className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface p-5">
      <p role="status" className="flex items-center gap-2 font-semibold text-ink">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {gameStateWords(game)}
      </p>
      <p className="text-sm text-ink">{STAGE_WORDS[game.stage]}</p>
      <p className="text-sm text-ink-muted">This usually takes 10 to 30 seconds. We'll email you when it is ready to check.</p>
      <p className="text-sm text-ink-muted">You can leave this screen. The draft waits in My games.</p>
      <button
        type="button"
        disabled={checking}
        onClick={onCheck}
        className="min-h-11 self-start rounded-md border border-hairline bg-surface px-4 text-sm font-medium text-ink outline-none hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-focus disabled:opacity-50"
      >
        {checking ? 'Checking…' : 'Check again'}
      </button>
    </div>
  )
}

function EndedCard({ game }: { game: ScannedGameDetail }) {
  const unreadable = game.state === 'unreadable'
  return (
    <div data-slot="review-ended" className="flex flex-col items-start gap-3 rounded-lg border border-hairline bg-surface p-5">
      <p className="text-lg font-semibold text-ink">{unreadable ? WORDS.unreadable : STAGE_WORDS.failed}</p>
      {game.notes.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-ink">
          {game.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <p className="text-sm text-ink">Nothing counted against today's scans.</p>
      <Link to="/scanner" className="inline-flex min-h-11 items-center rounded-md border border-hairline bg-surface px-4 text-sm font-medium text-ink outline-none hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-focus">
        Try another photo
      </Link>
    </div>
  )
}
