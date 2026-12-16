// src/areas/events/components/HonorBoard.tsx
//
// The Champions tab's honor roll (WS14): the state champions and the
// scholastic champions as two tabs, each grouped by title and year, with a
// title filter, a decade filter and a name search, "Show all N years" under
// a long title, co-champions sharing a row, and a detail under each
// champion's name with every title they have won. Names are plain text; the
// detail is a disclosure, so the list reads the same without it. The filter
// bar, its status line and each list's room are laid out before the data
// arrives, so nothing moves when it does.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Search, Trophy } from 'lucide-react'

import { MissingYears } from './MissingYears'

import { ChampionPhoto } from '@/components/ChampionPhoto'
import { tabForKey } from '@/components/dashboard/dashboardTabs'
import { useHeritageHook } from '@/contexts/heritage-layout'
import type { ApiChampion } from '@/lib/api'
import { cn } from '@/lib/utils'
import { CHESS_TITLE_SHORT, chessTitleOf, groupByPerson, personSlug, type ChampionEntry, type ChampionKind, type ChessTitle } from '../champions'
import { applyFilter, decadeOf, decadesOf, groupByTitle, missingRanges, rangesInWords, winsOf, type HonorTitle } from '../honorRoll'

/** Years shown under a title before "Show all N years". */
export const YEARS_SHOWN = 10

const LISTS: ReadonlyArray<{ kind: ChampionKind; label: string; intro: string }> = [
  { kind: 'state', label: 'State champions', intro: 'Every Louisiana State Champion since 1915, by title and year. A year with two names was shared.' },
  { kind: 'scholastic', label: 'Scholastic champions', intro: 'The section winners of the Louisiana scholastic championships, by section and year. A year with two names was shared.' },
]

const SELECT = 'h-11 w-full rounded-md border bg-background px-3 text-sm text-ink sm:w-auto'

export function HonorBoard({ champions, title, onTitle, query, onQuery }: {
  champions: readonly ApiChampion[]
  /** The title filter, a title's slug, from the address's ?title=. */
  title: string
  onTitle: (slug: string) => void
  /** The name search, held by the page so the reigning cards' "Every title" can fill it. */
  query: string
  onQuery: (query: string) => void
}) {
  const lists = useMemo(() => LISTS.map((l) => ({ ...l, titles: groupByTitle(champions, l.kind), people: new Map(groupByPerson([...champions], l.kind).map((e) => [e.anchor, e])) })).filter((l) => l.titles.length > 0), [champions])
  const [picked, setPicked] = useState<ChampionKind>('state')
  // The tab the address's title is on, else the one picked; a list that is empty gives way to the other.
  // ?title= names a title, or one of the two lists ("state" or "scholastic", which the Scholastic page's link uses).
  const named = lists.find((l) => l.titles.some((t) => t.slug === title)) ?? lists.find((l) => l.kind === title)
  const current = named ?? lists.find((l) => l.kind === picked) ?? lists[0]
  const [decade, setDecade] = useState('')
  const [more, setMore] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)
  const hook = useHeritageHook()
  const buttons = useRef(new Map<ChampionKind, HTMLButtonElement>())

  if (!current) return null
  const filter = { title: title && current.titles.some((t) => t.slug === title) ? title : '', decade, query }
  const shown = applyFilter(current.titles, filter)
  const filtered = Boolean(filter.title || decade || query.trim())
  const wins = shown.reduce((n, t) => n + t.years.reduce((m, y) => m + y.champions.length, 0), 0)

  function select(kind: ChampionKind) {
    setPicked(kind)
    setDecade('')
    setOpen(null)
    if (title) onTitle('')
  }
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabForKey(event.key, index, lists.length)
    if (next === null) return
    event.preventDefault()
    select(lists[next].kind)
    buttons.current.get(lists[next].kind)?.focus()
  }
  function clear() {
    setDecade('')
    onQuery('')
    onTitle('')
  }

  return (
    <div id="honor-roll" className="scroll-mt-24">
      <div role="tablist" aria-label="Champions" className="-mb-px flex gap-1 overflow-x-auto border-b">
        {lists.map((l, index) => {
          const selected = l.kind === current.kind
          return (
            <button
              key={l.kind}
              ref={(el) => { if (el) buttons.current.set(l.kind, el); else buttons.current.delete(l.kind) }}
              type="button" role="tab" id={`honor-${l.kind}-tab`}
              aria-selected={selected} aria-controls={selected ? 'honor-panel' : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(l.kind)} onKeyDown={(e) => onKeyDown(e, index)}
              className={cn(
                'inline-flex min-h-11 items-center whitespace-nowrap rounded-t-md border-b-4 px-4 text-sm font-semibold',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                selected ? 'border-lca-gold text-ink' : 'border-transparent text-muted-foreground hover:text-ink',
              )}
            >{l.label}</button>
          )
        })}
      </div>

      <div id="honor-panel" role="tabpanel" aria-labelledby={`honor-${current.kind}-tab`} className="pt-6">
        <p className="max-w-3xl text-sm text-muted-foreground">{current.intro}</p>

        <form role="search" aria-label="Find champions" onSubmit={(e) => e.preventDefault()} className="mt-4 grid gap-3 sm:grid-cols-[auto_auto_minmax(0,1fr)_auto] sm:items-end">
          <div className="flex flex-col gap-1">
            <label htmlFor="honor-title" className="text-sm font-medium text-ink">{current.kind === 'state' ? 'Title' : 'Section'}</label>
            <select id="honor-title" value={filter.title} onChange={(e) => onTitle(e.target.value)} className={SELECT}>
              <option value="">{current.kind === 'state' ? 'All titles' : 'All sections'}</option>
              {current.titles.map((t) => <option key={t.slug} value={t.slug}>{t.title}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="honor-decade" className="text-sm font-medium text-ink">Decade</label>
            <select id="honor-decade" value={decade} onChange={(e) => setDecade(e.target.value)} className={SELECT}>
              <option value="">All decades</option>
              {decadesOf(current.titles).map((d) => <option key={d} value={d}>{d}s</option>)}
            </select>
          </div>
          <div className="relative flex flex-col gap-1">
            <label htmlFor="honor-search" className="text-sm font-medium text-ink">Find a name</label>
            <Search className="pointer-events-none absolute bottom-3.5 left-3 size-4 text-muted-foreground" aria-hidden="true" />
            <input id="honor-search" type="search" value={query} onChange={(e) => onQuery(e.target.value)} autoComplete="off"
              className="h-11 w-full rounded-md border bg-background pl-9 pr-3 text-sm text-ink outline-none focus:border-ink/50" />
          </div>
          <button type="button" onClick={clear} disabled={!filtered}
            className="inline-flex h-11 items-center justify-center rounded-md border px-4 text-sm font-medium text-ink hover:border-ink/40 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60">
            Clear filters
          </button>
        </form>
        <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm text-ink">
          {wins === 0
            ? 'No champions match.'
            : `${wins} ${wins === 1 ? 'champion' : 'champions'} in ${shown.length} ${shown.length === 1 ? (current.kind === 'state' ? 'title' : 'section') : (current.kind === 'state' ? 'titles' : 'sections')}.`}
        </p>

        <div className="mt-4 min-h-[24rem] space-y-8">
          {shown.map((t) => {
            const key = `${current.kind}-${t.slug}`
            const all = filtered || more.has(key) || t.years.length <= YEARS_SHOWN
            const years = all ? t.years : t.years.slice(0, YEARS_SHOWN)
            // The years with no champion on record belong to the whole title, so they are said only on the unfiltered list.
            const gaps = !filtered && current.kind === 'state' ? missingRanges(current.titles.find((x) => x.slug === t.slug) as HonorTitle) : []
            return (
              <section key={key} aria-labelledby={`honor-h-${key}`}>
                <h3 id={`honor-h-${key}`} className="small-caps text-base font-bold text-ink">
                  {t.title} <span className="font-normal text-muted-foreground tabular-nums">· {t.years.length} {t.years.length === 1 ? 'year' : 'years'}</span>
                </h3>
                <ol data-heritage={hook('table')} className="mt-2 divide-y overflow-hidden rounded-xl border">
                  {years.map((y) => (
                    <li key={y.year} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 px-4 py-2.5">
                      <span className="pt-2 text-sm font-semibold text-ink tabular-nums">
                        {y.champions.find((c) => c.results_id)
                          ? <Link to={`/tournaments/${y.champions.find((c) => c.results_id)!.results_id}`} aria-label={`${y.year} results`} className="underline underline-offset-4">{y.year}</Link>
                          : y.year}
                      </span>
                      <ul className="min-w-0 space-y-1">
                        {y.champions.map((c) => (
                          <Champion key={c.id} row={c} shared={y.champions.length > 1} entry={current.people.get(`${current.kind}-${personSlug(c.champion)}`) ?? null}
                            all={winsOf(champions, current.kind, c.champion)} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} />
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
                {!filtered && t.years.length > YEARS_SHOWN && (
                  <button type="button" aria-expanded={more.has(key)}
                    onClick={() => setMore((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })}
                    className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm font-medium text-ink underline underline-offset-4">
                    {more.has(key) ? 'Show fewer years' : `Show all ${t.years.length} years`}
                    <ChevronDown className={cn('size-4', more.has(key) && 'rotate-180')} aria-hidden="true" />
                  </button>
                )}
                {gaps.length > 0 && (
                  <p className="mt-1 text-sm text-muted-foreground">No champion is on record for {rangesInWords(gaps)}.</p>
                )}
              </section>
            )
          })}
        </div>
        {current.kind === 'state' && current.titles.some((t) => missingRanges(t).length > 0) && <MissingYears />}
      </div>
    </div>
  )
}

/** One champion in a year's row: the name, a Co-champion mark for a shared year, and the detail under a button. */
function Champion({ row, shared, entry, all, open, onToggle }: {
  row: ApiChampion
  shared: boolean
  entry: ChampionEntry | null
  all: ApiChampion[]
  open: boolean
  onToggle: () => void
}) {
  const panel = `honor-detail-${row.id.replace(/[^A-Za-z0-9_-]+/g, '-')}`
  const chess = entry?.chessTitle ?? null
  return (
    <li className="min-w-0">
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1">
        <button type="button" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={onToggle}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-left text-base font-semibold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span>{chess && <ChessShort title={chess} />}{row.champion}</span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground', open && 'rotate-180')} aria-hidden="true" />
        </button>
        {shared && <span className="rounded-full bg-lca-gold/20 px-2 text-xs font-medium text-ink">Co-champion</span>}
      </div>
      {open && (
        <div id={panel} role="group" aria-label={`${row.champion}, every title`} className="mb-2 flex gap-4 rounded-lg border bg-card p-3">
          {entry?.photoUrl ? (
            <ChampionPhoto url={entry.photoUrl} alt="" size="thumb" width={64} height={80} className="h-20 w-16 shrink-0 rounded-md bg-muted object-cover" />
          ) : (
            <div aria-hidden="true" className="flex h-20 w-16 shrink-0 items-center justify-center rounded-md bg-muted"><Trophy className="size-6 text-muted-foreground" /></div>
          )}
          <div className="min-w-0 text-sm text-ink">
            <p className="text-muted-foreground">
              {all.length === 1 ? 'One title' : `${all.length} titles`}
              {all.length > 1 && <>, the first in {Math.min(...all.map((w) => w.year))} and the latest in {Math.max(...all.map((w) => w.year))}</>}
            </p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {all.map((w) => (
                <li key={w.id} className="flex max-w-full flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold tabular-nums">{w.year}</span>
                  <span>{w.title}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{decadeOf(w.year)}s</span>
                  {w.tournament_id && w.tournament_name && <Link to={`/tournaments/${w.tournament_id}`} className="text-muted-foreground underline underline-offset-2">{w.tournament_name}</Link>}
                  {w.notes && !chessTitleOf(w.notes) && <span className="text-xs text-muted-foreground">{w.notes}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  )
}

/** A chess title in its short form before a name; a screen reader says it in full. */
function ChessShort({ title }: { title: ChessTitle }) {
  return (
    <>
      <abbr title={title} aria-hidden="true" className="no-underline">{CHESS_TITLE_SHORT[title]}</abbr>
      <span className="sr-only">{title}</span>{' '}
    </>
  )
}

/** The Champions tab's loading room: the same height the list takes, so the footer stays put. */
export function HonorBoardPlaceholder({ children }: { children?: React.ReactNode }) {
  return <div className="min-h-[32rem] text-sm text-muted-foreground" role="status">{children}</div>
}
