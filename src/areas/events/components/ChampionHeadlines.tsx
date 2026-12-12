// src/areas/events/components/ChampionHeadlines.tsx
//
// The two blocks that open the champions pages: the upcoming state
// championships and the reigning champions, each title's latest winners with
// their photo and record. Drawn by today's page at /champions and by the
// Champions tab (WS14), so the tab loses nothing when aboutChampions is on.
import { Link } from 'react-router-dom'
import { Calendar, Crown, MapPin, Trophy } from 'lucide-react'

import { ChampionPhoto } from '@/components/ChampionPhoto'
import { useHeritageHook } from '@/contexts/heritage-layout'
import type { ApiChampionshipEvent } from '@/lib/api'
import { cn } from '@/lib/utils'
import { CHESS_TITLE_SHORT, chessTitleOf, type ChampionEntry, type ChessTitle } from '../champions'
import type { Reigning } from '../reigning'

const fmtDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

export function UpcomingChampionships({ upcoming }: { upcoming: readonly ApiChampionshipEvent[] }) {
  const hook = useHeritageHook()
  if (upcoming.length === 0) return null
  return (
    <section>
      <h2 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <Calendar className="size-5 text-gold-ink" aria-hidden="true" /> Upcoming state championships
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {upcoming.map((t) => (
          <Link key={t.id} to={`/tournaments/${t.id}`} data-heritage={hook('card')}
            className="rounded-xl border-l-[3px] border-l-lca-gold bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
            <p className="font-semibold text-ink">{t.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{fmtDate(t.date)}{t.end_date && t.end_date !== t.date ? ` to ${fmtDate(t.end_date)}` : ''}</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-3.5" aria-hidden="true" />{t.location}</p>
          </Link>
        ))}
      </div>
    </section>
  )
}

export function ReigningChampions({ reigning, onEvery }: { reigning: readonly Reigning[]; onEvery: (entry: ChampionEntry) => void }) {
  const hook = useHeritageHook()
  if (reigning.length === 0) return null
  return (
    <section aria-labelledby="reigning-heading">
      <h2 id="reigning-heading" className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <Crown className="size-5 text-gold-ink" aria-hidden="true" /> Reigning {reigning.length === 1 && reigning[0].holders.length === 1 ? 'champion' : 'champions'}
      </h2>
      <div className="space-y-4">
        {reigning.map((r) => (
          <div key={r.title} data-heritage={hook('card')}
            className="rounded-2xl border border-lca-gold/50 border-l-[6px] border-l-lca-gold bg-card p-5 shadow-md sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-gold-ink-badge">{r.title} · {r.year}</p>
            <div className={cn('mt-3 grid gap-6', r.holders.length > 1 && 'sm:grid-cols-2')}>
              {r.holders.map(({ row, entry }) => (
                <div key={row.id} className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {entry?.photoUrl ? (
                    <ChampionPhoto url={entry.photoUrl} alt={row.champion} size="lead" width={160} height={208} eager
                      className="h-52 w-40 shrink-0 rounded-xl border border-lca-gold/50 bg-muted object-cover shadow-sm" />
                  ) : (
                    <div aria-hidden="true" className="flex h-52 w-40 shrink-0 items-center justify-center rounded-xl border border-lca-gold/50 bg-muted">
                      <Trophy className="size-10 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-3xl font-bold tracking-tight text-ink">
                      {entry?.chessTitle && <ChessTitleShort title={entry.chessTitle} />}{row.champion}
                    </p>
                    {row.notes && !chessTitleOf(row.notes) && <p className="mt-1 text-sm text-muted-foreground">{row.notes}</p>}
                    {entry && (entry.wins.length > 1 || r.holders.length > 1) && (
                      <p className="mt-2 text-sm text-ink">
                        {entry.wins.length > 1 && <>{entry.wins.length} state titles, the first in {entry.firstYear}.</>}
                        {r.holders.length > 1 && <> Shared this year.</>}
                      </p>
                    )}
                    {entry && entry.wins.length > 1 && (
                      <a href={`#${entry.anchor}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4"
                        onClick={(e) => { e.preventDefault(); onEvery(entry) }}>
                        Every title
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/**
 * A chess title in its short form, written before a champion's name:
 * sighted readers see "FM Nicholas Matta", and a screen reader, which skips
 * the short form, says "FIDE Master Nicholas Matta". The space after it
 * keeps the title and the name apart in both.
 */
export function ChessTitleShort({ title }: { title: ChessTitle }) {
  return (
    <>
      <abbr title={title} aria-hidden="true" className="no-underline">{CHESS_TITLE_SHORT[title]}</abbr>
      <span className="sr-only">{title}</span>{' '}
    </>
  )
}
