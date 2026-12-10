// src/pages/ChampionsPage.tsx
//
// The LCA honor roll: the reigning state champion up top with their latest
// photo, upcoming state championships, then two lists, the state champions since 1915 and the
// scholastic section winners since 2009. Each list names every person once,
// ordered by their latest win so the reigning champion is first, with every
// title under their name, and has a "winner of a year" lookup so nobody
// scrolls a century to answer one question. Entered by admins (Admin → State
// champions).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Calendar, Crown, MapPin, Search, Trophy } from 'lucide-react'

import { championsTabOn } from '@/areas/governance/aboutTabs'
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useHeritageHook, useHeritageOrnaments } from '@/contexts/heritage-layout'
import { getChampions, type ApiChampion, type ApiChampionshipEvent } from '@/lib/api'
import { CHESS_TITLE_SHORT, chessTitleOf, groupByPerson, personSlug, winnersOfYear, yearsWon, type ChampionEntry, type ChampionKind, type ChessTitle } from '@/areas/events/champions'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/lib/utils'
import { tabForKey } from '@/components/dashboard/dashboardTabs'

const fmtDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

/** With the Champions tab open (newAbout and aboutChampions) this address leads to it, its hash and all; otherwise it is today's page. */
export function ChampionsPage() {
  const { hash } = useLocation()
  if (championsTabOn()) return <Navigate to={`/about/champions${hash === '#scholastic-champions' ? '?title=scholastic' : ''}`} replace />
  return <ChampionsHonorRollPage />
}

function ChampionsHonorRollPage() {
  usePageTitle('State Champions')
  const [champions, setChampions] = useState<ApiChampion[]>([])
  const [upcoming, setUpcoming] = useState<ApiChampionshipEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  // The two lists are tabs (decision 119): the one an address's #scholastic-champions names, else the state list.
  const { hash } = useLocation()
  const [tab, setTab] = useState<ChampionKind>(hash === '#scholastic-champions' ? 'scholastic' : 'state')
  const [lastHash, setLastHash] = useState(hash)
  if (hash !== lastHash) {
    setLastHash(hash)
    if (hash === '#scholastic-champions' || hash === '#state-champions') setTab(hash === '#scholastic-champions' ? 'scholastic' : 'state')
  }
  // An entry to move to once its tab is drawn: a jump from the reigning card, or the list an address names.
  const pending = useRef<string | null>(hash === '#scholastic-champions' || hash === '#state-champions' ? hash.slice(1) : null)
  const [jumps, setJumps] = useState(0)
  // In the heritage layout the cards and the lists' frames take the look's
  // hooks, and under the new look a thick-thin rule opens the page under its
  // heading band and parts its sections.
  const ornaments = useHeritageOrnaments()
  const hook = useHeritageHook()

  useEffect(() => {
    getChampions()
      .then((d) => { setChampions(d.champions); setUpcoming(d.upcoming) })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load champions'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const anchor = pending.current
    if (!anchor || loading) return
    const el = document.getElementById(anchor)
    if (!el) return
    pending.current = null
    if (anchor.endsWith('-champions')) el.scrollIntoView({ block: 'start' })
    else goToEntry(anchor)
  }, [jumps, loading, tab])

  /** Opens the tab an entry is on, then moves to it. */
  function jump(anchor: string) {
    setTab(anchor.startsWith('scholastic-') ? 'scholastic' : 'state')
    pending.current = anchor
    setJumps((n) => n + 1)
  }

  const stateEntries = useMemo(() => groupByPerson(champions, 'state'), [champions])
  const scholasticEntries = useMemo(() => groupByPerson(champions, 'scholastic'), [champions])

  // The state list's titles in order of how often they've been awarded, the
  // main one first; the latest year's winner(s) of each is reigning, drawn
  // with the latest photo on file for the person and their record.
  const reigning = useMemo(() => {
    const count = new Map<string, number>()
    for (const c of champions) if (c.kind === 'state') count.set(c.title, (count.get(c.title) ?? 0) + 1)
    const titles = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
    return titles.map((t) => {
      const rows = champions.filter((c) => c.kind === 'state' && c.title === t)
      const year = Math.max(...rows.map((r) => r.year))
      const holders = rows.filter((r) => r.year === year).map((r) => ({
        row: r,
        entry: stateEntries.find((e) => e.anchor === `state-${personSlug(r.champion)}`) ?? null,
      }))
      return { title: t, year, holders }
    })
  }, [champions, stateEntries])
  const q = search.trim().toLowerCase()
  // A tab whose list is empty gives way to the other.
  const shownTab: ChampionKind = (tab === 'scholastic' && scholasticEntries.length === 0) || (tab === 'state' && stateEntries.length === 0)
    ? (tab === 'state' ? 'scholastic' : 'state')
    : tab

  return (
    <GovLayout
      title="State Champions"
      subtitle="Louisiana's state champions since 1915, the scholastic section champions since 2009, and the championships coming up."
    >
      <div className="space-y-12">
        {ornaments && <ThickThinRule />}
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}

        {upcoming.length > 0 && (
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
        )}

        {!loading && champions.length === 0 && !error && (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <Trophy className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 font-medium text-ink">The honor roll is being put together.</p>
            <p className="mt-1 text-sm text-muted-foreground">Check back soon for Louisiana's state champions.</p>
          </div>
        )}

        {ornaments && upcoming.length > 0 && reigning.length > 0 && <ThickThinRule />}

        {reigning.length > 0 && (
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
                          <img src={entry.photoUrl} alt={row.champion} width={160} height={200}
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
                            <a href={`#${entry.anchor}`} className="mt-3 inline-block text-sm font-medium text-ink underline underline-offset-4"
                              onClick={(e) => { e.preventDefault(); jump(entry.anchor) }}>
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
        )}

        {ornaments && champions.length > 0 && <ThickThinRule />}

        {champions.length > 0 && (
          <div>
            {/* The two lists as tabs, in the tab style of My LCA, with the name search beside them (decision 119). */}
            <div className="flex flex-col-reverse gap-3 border-b sm:flex-row sm:items-end sm:justify-between">
              <ChampionTabs
                tabs={[
                  ...(stateEntries.length > 0 ? [{ kind: 'state' as const, label: 'State champions' }] : []),
                  ...(scholasticEntries.length > 0 ? [{ kind: 'scholastic' as const, label: 'Scholastic champions' }] : []),
                ]}
                current={shownTab}
                onSelect={setTab}
              />
              <div className="relative pb-2 sm:pb-1.5">
                <label htmlFor="champion-search" className="sr-only">Find a name</label>
                <Search className="pointer-events-none absolute left-3 top-[calc(50%-4px)] size-4 -translate-y-1/2 text-muted-foreground sm:top-[calc(50%-3px)]" aria-hidden="true" />
                <input id="champion-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a name…"
                  className="h-11 w-full rounded-full border bg-background pl-9 pr-3 text-sm outline-none focus:border-ink/50 sm:w-64" />
              </div>
            </div>

            {stateEntries.length > 0 && (
              <HonorRoll
                kind="state"
                heading="State champions"
                intro="Every Louisiana State Champion, listed once, the most recent champion first. A champion who won more than once has each title under their name."
                champions={champions}
                entries={stateEntries}
                query={q}
                frameHook={hook('table')}
                hidden={shownTab !== 'state'}
              />
            )}

            {scholasticEntries.length > 0 && (
              <HonorRoll
                kind="scholastic"
                heading="Scholastic champions"
                intro="The section winners of the Louisiana scholastic championships, each listed once, the most recent first. Sections are named as the records of each year have them: grade bands such as K-8, and from 2021 Lower Elementary, Upper Elementary, Middle School and High School."
                champions={champions}
                entries={scholasticEntries}
                query={q}
                frameHook={hook('table')}
                hidden={shownTab !== 'scholastic'}
              />
            )}
          </div>
        )}
      </div>
    </GovLayout>
  )
}

/** Moves to a person's entry and puts keyboard focus on it, so the jump is real for everyone. */
function goToEntry(anchor: string) {
  const el = document.getElementById(anchor)
  if (!el) return
  el.scrollIntoView({ block: 'start' })
  el.focus({ preventScroll: true })
}

/** The tabs over the two lists: a tab list as the ARIA practices describe it, the arrow keys, Home and End moving between them, as My LCA's tabs do. */
function ChampionTabs({ tabs, current, onSelect }: {
  tabs: { kind: ChampionKind; label: string }[]
  current: ChampionKind
  onSelect: (kind: ChampionKind) => void
}) {
  const buttons = useRef(new Map<ChampionKind, HTMLButtonElement>())
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabForKey(event.key, index, tabs.length)
    if (next === null) return
    event.preventDefault()
    const kind = tabs[next].kind
    onSelect(kind)
    buttons.current.get(kind)?.focus()
  }
  return (
    <div role="tablist" aria-label="Champions" className="-mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t, index) => {
        const selected = t.kind === current
        return (
          <button
            key={t.kind}
            ref={(el) => {
              if (el) buttons.current.set(t.kind, el)
              else buttons.current.delete(t.kind)
            }}
            type="button"
            role="tab"
            id={`${t.kind}-tab`}
            aria-selected={selected}
            aria-controls={`${t.kind}-champions`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(t.kind)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'inline-flex min-h-11 items-center whitespace-nowrap rounded-t-md border-b-4 px-4 text-sm font-semibold',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              selected ? 'border-lca-gold text-ink' : 'border-transparent text-muted-foreground hover:text-ink',
            )}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}

/** The decade a year falls in, as its first year: 1987 is 1980. */
const decadeOf = (year: number) => Math.floor(year / 10) * 10

function HonorRoll({ kind, heading, intro, champions, entries, query, frameHook, hidden }: {
  kind: ChampionKind
  heading: string
  intro: string
  champions: ApiChampion[]
  entries: ChampionEntry[]
  query: string
  frameHook: string | undefined
  hidden: boolean
}) {
  const [year, setYear] = useState('')
  const years = useMemo(() => yearsWon(champions, kind), [champions, kind])
  const picked = year ? winnersOfYear(champions, kind, Number(year)) : []
  // On a list with one title the win lines name only the year; on one with
  // several (the scholastic sections) each win names its section.
  const manyTitles = new Set(champions.filter((c) => c.kind === kind).map((c) => c.title)).size > 1
  const shown = query ? entries.filter((e) => e.name.toLowerCase().includes(query)) : entries
  // The entries by the decade of their latest win, newest first, each decade
  // under a heading the row of decades above the list jumps to (decision 119).
  const decades = useMemo(() => {
    const by = new Map<number, ChampionEntry[]>()
    for (const e of shown) {
      const d = decadeOf(e.lastYear)
      by.set(d, [...(by.get(d) ?? []), e])
    }
    return [...by.entries()].sort((a, b) => b[0] - a[0])
  }, [shown])

  return (
    <section id={`${kind}-champions`} role="tabpanel" aria-labelledby={`${kind}-tab`} hidden={hidden} className="scroll-mt-24 pt-6">
      <h2 id={`${kind}-champions-heading`} className="sr-only">{heading}</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">{intro}</p>

      {/* The year lookup in one row, with its answer beside it. */}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={`${kind}-year`} className="text-sm font-medium text-ink">Winner of a year</label>
        <select id={`${kind}-year`} value={year} onChange={(e) => setYear(e.target.value)}
          className="h-11 rounded-md border bg-background px-3 text-sm text-ink">
          <option value="">Choose a year</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <p role="status" aria-live="polite" className="text-sm text-ink">
          {year && picked.length === 0 && <>No champion is recorded for {year}.</>}
          {year && picked.length > 0 && (
            <>
              <span className="font-semibold">{year}:</span>{' '}
              {picked.map((w, i) => (
                <span key={`${w.anchor}-${w.title}`}>
                  {i > 0 && '; '}
                  {manyTitles && <>{w.title}: </>}
                  <a href={`#${w.anchor}`} className="font-medium underline underline-offset-4"
                    onClick={(e) => { e.preventDefault(); goToEntry(w.anchor) }}>{w.name}</a>
                </span>
              ))}
            </>
          )}
        </p>
      </div>

      {decades.length > 1 && (
        <nav aria-label={`${heading} by decade`} className="mt-4 flex flex-wrap gap-1.5">
          {decades.map(([d]) => (
            <a key={d} href={`#${kind}-${d}s`}
              onClick={(e) => { e.preventDefault(); goToEntry(`${kind}-${d}s`) }}
              className="inline-flex min-h-11 items-center rounded-full border bg-card px-3.5 text-sm font-medium text-ink tabular-nums hover:border-ink/40">
              {d}s
            </a>
          ))}
        </nav>
      )}

      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No names match.</p>
      ) : (
        decades.map(([d, group]) => (
          <div key={d} className="mt-6">
            <h3 id={`${kind}-${d}s`} tabIndex={-1} className="scroll-mt-24 text-base font-bold text-ink tabular-nums outline-none">{d}s</h3>
            <ol data-heritage={frameHook} className="mt-2 divide-y overflow-hidden rounded-xl border">
              {group.map((e) => (
                <li key={e.anchor} id={e.anchor} tabIndex={-1} className="scroll-mt-24 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="flex gap-4">
                    {e.photoUrl ? (
                      <img src={e.photoUrl} alt={e.name} loading="lazy" width={64} height={80}
                        className="h-20 w-16 shrink-0 rounded-md bg-muted object-cover" />
                    ) : (
                      <div aria-hidden="true" className="flex h-20 w-16 shrink-0 items-center justify-center rounded-md bg-muted">
                        <Trophy className="size-6 text-muted-foreground" />
                      </div>
                    )}
                    {/* The name, a summary for a champion of more than one title, then the wins in one row across, under them at every width. One title is said by its own year alone (decision 119). */}
                    <div className="min-w-0 flex-1">
                      <h4 className="text-lg font-bold text-ink">{e.chessTitle && <ChessTitleShort title={e.chessTitle} />}{e.name}</h4>
                      {e.wins.length > 1 && (
                        <p className="text-sm text-muted-foreground">Latest title in {e.lastYear}, first in {e.firstYear}, {e.wins.length} titles in all</p>
                      )}
                      {/* Each win stays one flex item, so its section, mark and note wrap together and its link never sits in running text. */}
                      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink">
                        {e.wins.map((w) => (
                          <li key={w.id} className="flex max-w-full flex-wrap items-baseline gap-x-2">
                            <span className="font-semibold tabular-nums">{w.year}</span>
                            {manyTitles && (
                              w.tournamentId && w.tournamentName
                                ? <Link to={`/tournaments/${w.tournamentId}`} className="hover:underline">{w.title}</Link>
                                : <span>{w.title}</span>
                            )}
                            {!manyTitles && w.tournamentId && w.tournamentName && (
                              <Link to={`/tournaments/${w.tournamentId}`} className="text-muted-foreground hover:underline">{w.tournamentName}</Link>
                            )}
                            {w.shared && <span className="rounded-full bg-lca-gold/20 px-2 text-xs font-medium text-ink">Co-champion</span>}
                            {/* A title is written before the name instead. */}
                            {w.notes && !chessTitleOf(w.notes) && <span className="text-xs text-muted-foreground">{w.notes}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))
      )}
    </section>
  )
}

/**
 * A chess title in its short form, written before a champion's name:
 * sighted readers see "FM Nicholas Matta", and a screen reader, which skips
 * the short form, says "FIDE Master Nicholas Matta". The space after it
 * keeps the title and the name apart in both.
 */
function ChessTitleShort({ title }: { title: ChessTitle }) {
  return (
    <>
      <abbr title={title} aria-hidden="true" className="no-underline">{CHESS_TITLE_SHORT[title]}</abbr>
      <span className="sr-only">{title}</span>{' '}
    </>
  )
}
