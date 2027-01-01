// src/pages/TournamentPairingsPage.tsx
import { useCallback, useEffect, useState } from 'react'
import { usePhoneScreen } from '@/hooks/useWideScreen'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronRight, Trophy, Printer } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  getTournament,
  type ApiPrizeAward,
  type ApiStanding,
  type ApiTournamentDetail,
  type ApiTournamentPairing,
} from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { StandingsTable } from '@/areas/live/components/StandingsTable'
import { Crosstable } from '@/areas/live/components/Crosstable'
import { PrizeWinners } from '@/areas/events/components/PrizeWinners'
import { PreviewBanner } from '@/areas/events/components/PreviewBanner'
import { formatDate, formatTime } from '@/lib/format'
import { LivePairingsPage } from '@/areas/live/pages/LivePairingsPage'
import { Scoreboard } from '@/areas/live/components/Scoreboard'
import { LoadingBar, LoadingRows } from '@/components/layout/LoadingRows'
import { PageHero } from '@/components/PageHero'
import { useSiteEventSetting } from '@/lib/siteSettings'
import { LoadNotice, SlowPage } from '@/components/LoadNotice'
import { useSlow } from '@/hooks/useSlow'
import { UpdatedLine } from '@/areas/live/components/UpdatedLine'

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatPlayer(name?: string, rating?: number | null) {
  if (!name) return 'BYE'
  return rating != null ? `${name} (${rating})` : name
}

function formatResult(result: string): string {
  if (!result || result === 'pending') return 'Pending'
  if (result === 'bye') return '1'
  if (result === 'bye-half') return '½'
  // Under the new look a drawn game is written with ½, as the print page and
  // the results entry write it; today's list shows the stored 1/2-1/2.
  if (FEATURES.newLook && result === '1/2-1/2') return '½-½'
  if (result === '1-0 F') return '1-0 (F)'
  if (result === '0-1 F') return '0-1 (F)'
  if (result === '0-0 F') return '0-0 (F)'
  return result
}

// ── Round accordion item ─────────────────────────────────────────────────────

function RoundAccordion({
  round,
  pairings,
  roundSchedule,
  defaultOpen,
}: {
  round: number
  pairings: ApiTournamentPairing[]
  roundSchedule: Array<{ round: number; date: string; time: string }>
  defaultOpen: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const schedule = roundSchedule.find((r) => r.round === round)
  const sections = [...new Set(pairings.map((p) => p.section))].sort()
  const complete = pairings.every((p) => !p.black_member_id || (!!p.result && p.result !== 'pending'))

  return (
    <div className="overflow-hidden rounded-xl border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-muted/30',
          open && 'border-b border-border bg-lca-gold/5',
        )}
      >
        <div className="flex items-center gap-2">
          {open ? (
            <ChevronDown className="size-4 text-gold-ink" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
          <span className="font-semibold text-ink">Round {round}</span>
          {schedule && (
            <span className="text-xs text-muted-foreground">
              · {formatDate(schedule.date, { year: true })}{schedule.time ? ` · ${formatTime(schedule.time)}` : ''}
            </span>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          {complete ? 'Completed' : 'In progress'}
        </span>
      </button>

      {open && (
        <div>
          {sections.map((section) => {
            const games = pairings.filter((p) => p.section === section)
            return (
              <div key={section}>
                <div className="border-b border-border bg-lca-gold/5 px-4 py-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink">
                    {section}
                  </span>
                </div>
                <ul className="divide-y">
                  {games.map((game) => (
                    <li
                      key={game.id}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm"
                    >
                      <span className="w-12 flex-shrink-0 text-xs text-muted-foreground">
                        Bd {game.board}
                      </span>
                      <span className="min-w-0 flex-1 text-muted-foreground">
                        {game.black_member_id ? (
                          <>
                            <span className="block"><span className="mr-2 inline-block w-10 text-xs font-semibold">White</span>{formatPlayer(game.white_name, game.white_rating)}</span>
                            <span className="block"><span className="mr-2 inline-block w-10 text-xs font-semibold">Black</span>{formatPlayer(game.black_name, game.black_rating)}</span>
                          </>
                        ) : (
                          <>
                            {formatPlayer(game.white_name, game.white_rating)}
                            <span className="ml-2 text-xs italic">
                              {game.result === 'bye-half'
                                ? 'Requested bye (½ pt)'
                                : game.result === '0-0 F' ? 'Not paired (0 pts)' : 'Bye (1 pt)'}
                            </span>
                          </>
                        )}
                      </span>
                      <span className="w-16 flex-shrink-0 text-right font-medium text-ink">
                        {!game.black_member_id && game.result === '0-0 F' ? '0' : formatResult(game.result)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Main page ────────────────────────────────────────────────────────────────

/** The new pairings page with newLive on for this event (Admin's Site settings choose the events); today's page otherwise, as it always was. */
export function TournamentPairingsPage() {
  const { id } = useParams()
  return useSiteEventSetting('live', id ?? null) ? <LivePairingsPage /> : <TodaysPairingsPage />
}

function TodaysPairingsPage() {
  const { id } = useParams<{ id: string }>()
  const phone = usePhoneScreen()

  const [tournament, setTournament] = useState<ApiTournamentDetail | null>(null)
  const [pairings, setPairings] = useState<ApiTournamentPairing[]>([])
  const [standings, setStandings] = useState<ApiStanding[]>([])
  const [prizes, setPrizes] = useState<ApiPrizeAward[]>([])
  const [view, setView] = useState<'standings' | 'crosstable'>('standings')
  // The route param is known at first render, so a missing id is the state we
  // start in rather than something an effect corrects a render later.
  const [loading, setLoading] = useState(!!id)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(!id)

  usePageTitle(tournament ? `${tournament.name}: Pairings` : 'Pairings')

  // When the answer on screen was read; Refresh reads it again and keeps it if that fails.
  const [checkedAt, setCheckedAt] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [slow, restartSlow] = useSlow(loading)

  const take = useCallback((data: Awaited<ReturnType<typeof getTournament>>) => {
    setTournament(data.tournament)
    setPairings(data.pairings ?? [])
    setStandings(data.standings ?? [])
    setPrizes(data.prizes ?? [])
    setCheckedAt(Date.now())
  }, [])

  useEffect(() => {
    if (!id) return
    // An answer a later ask has overtaken is let go.
    let current = true
    getTournament(id)
      .then((data) => {
        if (!current) return
        take(data)
        setError(null)
      })
      .catch((err) => {
        if (!current) return
        const msg = err instanceof Error ? err.message : ''
        if (msg.toLowerCase().includes('not found')) setNotFound(true)
        else setError('The pairings could not be loaded. Check your connection and try again.')
      })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [id, attempt, take])

  const askAgain = () => {
    restartSlow()
    setError(null)
    setLoading(true)
    setAttempt((n) => n + 1)
  }

  const refresh = () => {
    if (!id) return
    setRefreshing(true)
    getTournament(id)
      .then((data) => { take(data); setRefreshFailed(false) })
      .catch(() => setRefreshFailed(true))
      .finally(() => setRefreshing(false))
  }

  // A slow answer keeps the page's title and the way back,
  // over the notice and its Try again.
  if (slow) return (
    <SlowPage title="Pairings" onRetry={askAgain} />
  )

  if (loading && FEATURES.scoreboard) return (
    <div aria-busy="true">
      <PageHero title="Pairings" trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: 'Pairings and standings' }]} />
      <p role="status" data-loading-line="" className="sr-only">Loading pairings…</p>
      <div aria-hidden="true" className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <LoadingBar />
        <LoadingRows count={6} rowClass="h-14" />
      </div>
    </div>
  )

  if (loading) return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12">
      <p className="text-muted-foreground">Loading pairings…</p>
    </div>
  )

  if (error) return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-center">
      <LoadNotice alert words={error} onRetry={askAgain} />
      <Button asChild className="mt-6" variant="outline">
        <Link to={`/tournaments/${id}`}><ArrowLeft className="size-4" /> Back</Link>
      </Button>
    </div>
  )

  if (notFound || !tournament) return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-center">
      <Trophy className="mx-auto size-12 text-muted-foreground" />
      <h1 className="mt-4 text-2xl font-bold text-ink">Tournament not found</h1>
      <Button asChild className="mt-6" variant="outline">
        <Link to="/tournaments"><ArrowLeft className="size-4" /> Back to tournaments</Link>
      </Button>
    </div>
  )

  const roundSchedule = tournament.round_schedule ?? []
  const pairedRounds = [...new Set(pairings.map((p) => p.round))].sort((a, b) => a - b)
  const allRounds = Array.from({ length: tournament.rounds }, (_, i) => i + 1)
  const isCompleted = tournament.status === 'completed'
  const sectionOrder = tournament.sections.map((s) => s.name)
  const hasScores = standings.some((s) => s.score > 0)

  // Auto-open logic: open each section's latest round, so a section a round behind still shows its boards.
  const openRounds = new Set([...new Set(pairings.map((p) => p.section))]
    .map((section) => Math.max(...pairings.filter((p) => p.section === section).map((p) => p.round))))

  const updated = <UpdatedLine at={checkedAt} busy={refreshing} failed={refreshFailed} onRefresh={refresh} />

  if (pairings.length === 0) return (
    <div>
      <PreviewBanner tournamentId={tournament.id} visible={tournament.is_visible} />
      <section className="border-b-[3px] border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <Link
            to={`/tournaments/${id}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/55 hover:text-lca-gold transition-colors"
          >
            <ArrowLeft className="size-3.5" /> Back to {tournament.name}
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Pairings &amp; results
          </h1>
          <p className="mt-2 text-sm text-white/60">{tournament.name}</p>
        </div>
      </section>
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 text-center">
        <Trophy className="mx-auto size-10 text-muted-foreground" />
        <p className="mt-4 text-lg font-medium text-ink">No pairings published yet</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Check back once the tournament director posts round pairings.
        </p>
        <div className="mx-auto mt-4 max-w-md">{updated}</div>
        <Button asChild className="mt-6" variant="outline">
          <Link to={`/tournaments/${id}`}>Back to tournament details</Link>
        </Button>
      </div>
    </div>
  )

  // The scoreboard (switch scoreboard) draws the same answer: find your board or your place first, then the full tables.
  if (FEATURES.scoreboard) return (
    <>
      <PreviewBanner tournamentId={tournament.id} visible={tournament.is_visible} />
      <Scoreboard
        tournament={tournament} pairings={pairings} standings={standings} updated={updated}
        prizeWinners={(sec) => <PrizeWinners prizes={prizes} standings={standings} sectionName={sec} />}
      />
    </>
  )

  // On a phone during the event the boards come first, in the page's own order, not only on screen.
  const boardsFirst = phone && !isCompleted

  /* Standings: live during the event, final after. */
  const standingsBlock = hasScores && (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-ink">
          {isCompleted ? 'Final standings' : 'Current standings'}
        </h2>
        <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist" aria-label="Standings view">
          {(['standings', 'crosstable'] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={view === v
                ? 'min-h-11 rounded-md bg-brand-navy px-3 py-1 font-medium text-white underline decoration-2 underline-offset-4'
                : 'min-h-11 rounded-md px-3 py-1 text-muted-foreground hover:text-ink'}
            >
              {v === 'standings' ? 'Standings' : 'Crosstable'}
            </button>
          ))}
        </div>
      </div>
      {sectionOrder.map((sec) => (
        <div key={sec}>
          {isCompleted && <PrizeWinners prizes={prizes} standings={standings} sectionName={sec} />}
          {view === 'standings'
            ? <StandingsTable standings={standings} sectionName={sec} />
            : <Crosstable standings={standings} pairings={pairings} sectionName={sec} rounds={tournament.rounds} />}
        </div>
      ))}
    </div>
  )

  /* Pairings by round */
  const roundList = (
    <div>
      <h2 className="mb-4 text-2xl font-bold text-ink">
        {isCompleted ? 'Pairings' : 'Round pairings'}
      </h2>
      <div className="space-y-3">
        {allRounds.map((round) => {
          const roundPairings = pairings.filter((p) => p.round === round)
          const isPaired = roundPairings.length > 0
          const isLatest = openRounds.has(round)

          if (!isPaired) {
            return (
              <div
                key={round}
                className="flex items-center justify-between rounded-xl border border-dashed px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <ChevronRight className="size-4 text-border" />
                  <span className="text-sm font-medium text-muted-foreground">
                    Round {round}
                  </span>
                  {(() => {
                    const sch = roundSchedule.find((r) => r.round === round)
                    return sch ? (
                      <span className="text-xs text-muted-foreground">
                        · {formatDate(sch.date, { year: true })}{sch.time ? ` · ${formatTime(sch.time)}` : ''}
                      </span>
                    ) : null
                  })()}
                </div>
                <span className="text-xs italic text-muted-foreground">Not yet paired</span>
              </div>
            )
          }

          return (
            <RoundAccordion
              key={round}
              round={round}
              pairings={roundPairings}
              roundSchedule={roundSchedule}
              defaultOpen={isCompleted ? false : isLatest}
            />
          )
        })}
      </div>
    </div>
  )

  return (
    <div>
      {/* ── Hero ── */}
      <PreviewBanner tournamentId={tournament.id} visible={tournament.is_visible} />
      <section className="border-b-[3px] border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <Link
            to={`/tournaments/${id}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/55 hover:text-lca-gold transition-colors"
          >
            <ArrowLeft className="size-3.5" /> Back to {tournament.name}
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Pairings &amp; results
          </h1>
          <p className="mt-2 text-sm text-white/60">
            {tournament.name} · {pairedRounds.length} of {tournament.rounds} rounds posted
          </p>
          <Link to={`/tournaments/${id}/print`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-white/70 hover:text-lca-gold">
            <Printer className="size-3.5" /> Print pairings or standings
          </Link>
        </div>
      </section>

      {/* ── Body ── */}
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-10">

        {updated}
        {boardsFirst ? <>{roundList}{standingsBlock}</> : <>{standingsBlock}{roundList}</>}
      </div>
    </div>
  )
}
