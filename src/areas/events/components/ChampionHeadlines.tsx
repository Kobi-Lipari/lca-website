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
import { formatEventDate } from '@/lib/format'
import { CHESS_TITLE_SHORT, chessTitleOf, type ChampionEntry, type ChessTitle } from '../champions'
import type { Reigning } from '../reigning'

const fmtDate = (d: string) => formatEventDate(d.slice(0, 10))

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

/** "2026, 2023, 2019": the years of a champion's titles, newest first, as the honor roll has them. */
const yearsOfTitles = (entry: ChampionEntry) => entry.wins.map((w) => w.year).join(', ')

/**
 * The reigning champion cards. Each puts the photo at the card's left edge, 150 pixels wide (96 on a phone narrower than
 * 360 pixels, so the name has room), and beside it the name, how many titles the person holds and the years of them, from
 * the honor roll itself. With a `next` championship (the soonest one the page lists, shown on the first card, the main
 * title's) a last row says when it is, with a link to it; with none the row is left out.
 */
export function ReigningChampions({ reigning, onEvery, next = null }: { reigning: readonly Reigning[]; onEvery: (entry: ChampionEntry) => void; next?: ApiChampionshipEvent | null }) {
  const hook = useHeritageHook()
  if (reigning.length === 0) return null
  return (
    <section aria-labelledby="reigning-heading">
      <h2 id="reigning-heading" className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <Crown className="size-5 text-gold-ink" aria-hidden="true" /> Reigning {reigning.length === 1 && reigning[0].holders.length === 1 ? 'champion' : 'champions'}
      </h2>
      <div className="space-y-4">
        {reigning.map((r, cardIndex) => (
          <div key={r.title} data-heritage={hook('card')}
            className="overflow-hidden rounded-2xl border border-lca-gold/50 border-l-[6px] border-l-lca-gold bg-card shadow-md">
            <div className={cn('grid', r.holders.length > 1 && 'sm:grid-cols-2')}>
              {r.holders.map(({ row, entry }, holderIndex) => (
                <div key={row.id} className="flex min-w-0">
                  {entry?.photoUrl ? (
                    <ChampionPhoto url={entry.photoUrl} alt={row.champion} size="lead" width={160} height={208} eager
                      className="w-24 shrink-0 self-stretch bg-muted object-cover min-[360px]:w-[150px]" />
                  ) : (
                    <div aria-hidden="true" className="flex w-24 shrink-0 items-center justify-center self-stretch bg-muted min-[360px]:w-[150px]">
                      <Trophy className="size-10 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 p-4 sm:p-5">
                    {holderIndex === 0 && <p className="text-xs font-semibold uppercase tracking-wide text-gold-ink-badge">{r.title} · {r.year}</p>}
                    <p className={cn('break-words text-3xl font-bold tracking-tight text-ink max-[400px]:text-2xl', holderIndex === 0 && 'mt-2')}>
                      {entry?.chessTitle && <ChessTitleShort title={entry.chessTitle} />}{row.champion}
                    </p>
                    {row.notes && !chessTitleOf(row.notes) && <p className="mt-1 text-sm text-muted-foreground">{row.notes}</p>}
                    {entry && (
                      <dl data-slot="champion-titles" className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                        <div>
                          <dt className="text-muted-foreground">Titles</dt>
                          <dd className="font-semibold text-ink">{entry.wins.length > 1 ? entry.wins.length : 'First title'}</dd>
                        </div>
                        {entry.wins.length > 1 && (
                          <div>
                            <dt className="text-muted-foreground">Years</dt>
                            <dd className="font-semibold tabular-nums text-ink">{yearsOfTitles(entry)}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                    {r.holders.length > 1 && <p className="mt-2 text-sm text-ink">Shared this year.</p>}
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
            {cardIndex === 0 && next && (
              <p data-slot="next-championship" className="flex flex-wrap items-center justify-between gap-x-4 border-t border-lca-gold/30 px-4 py-2 text-sm text-ink sm:px-5">
                <span><span className="font-semibold">Next championship</span> · {fmtDate(next.date)}{next.end_date && next.end_date !== next.date ? ` to ${fmtDate(next.end_date)}` : ''}</span>
                <Link to={`/tournaments/${next.id}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                  Details<span className="sr-only">: {next.name}</span>
                </Link>
              </p>
            )}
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
