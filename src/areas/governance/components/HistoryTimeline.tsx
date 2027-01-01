// src/areas/governance/components/HistoryTimeline.tsx
//
// The two history pages. Our history is a timeline of the most important years:
// each stays open with its sentences, while its clipping (all but the founding
// notice) and a stack of sources fold behind their names. The longer history
// ends with the presidents and is a ledger: each year is a row
// with one short line (src/areas/governance/historyShortLines.ts) that opens to
// the rest, and a year with a clipping starts open. All the words are in the
// page whether a row is open or not, an address naming a year or a clipping
// opens it and goes to it, and printing opens everything. The clippings load as
// they are reached, each with its size written, so nothing moves as they come.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { getChampions } from '@/areas/events/api'
import { historyItems, type HistoryItem } from '@/areas/governance/aboutHistory'
import {
  HISTORY_INTRO, HISTORY_PARTS, LONGER_PARTS, PRESIDENTS, withChampionDates,
  type HistoryClipping, type HistoryEntry, type HistoryPart, type HistorySource,
} from '@/areas/governance/historyEntries'
import { shortLine } from '@/areas/governance/historyShortLines'
import { TEXT_LINK } from '@/lib/brand'
import { PAGES } from '@/lib/pageNames'
import { focusFromScript } from '@/lib/routeFocus'
import { cn } from '@/lib/utils'

/** The dates the champion rows give; none until they arrive, or if they do not. */
function useChampionDates(): readonly HistoryItem[] {
  const [items, setItems] = useState<readonly HistoryItem[]>([])
  useEffect(() => {
    let live = true
    getChampions().then((d) => { if (live) setItems(historyItems(d.champions)) }, () => {})
    return () => { live = false }
  }, [])
  return items
}

/**
 * Goes to what the address names: a year, a clipping or a heading. A year
 * folded into a row is opened, and the row is what comes into view. `drawn`
 * changes when more years arrive, for an address naming one of those.
 */
function useArrival(page: RefObject<HTMLDivElement | null>, drawn: number) {
  const { hash, key } = useLocation()
  const arrived = useRef('')
  useEffect(() => {
    const visit = `${key}${hash}`
    const target = hash ? document.getElementById(hash.slice(1)) : null
    if (arrived.current === visit || !target || !page.current?.contains(target)) return
    arrived.current = visit
    const row = target.closest('details')
    if (row) row.open = true
    ;(row ?? target).scrollIntoView?.({ block: 'start', behavior: 'instant' })
    focusFromScript(row?.querySelector('summary') ?? target)
  }, [page, drawn, hash, key])
}

/** Opens every fold for printing, and shuts again what was shut. */
function usePrintOpen(page: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let shut: HTMLDetailsElement[] = []
    const before = () => {
      shut = [...(page.current?.querySelectorAll<HTMLDetailsElement>('details:not([open])') ?? [])]
      for (const fold of shut) fold.open = true
      for (const img of page.current?.querySelectorAll('img') ?? []) img.loading = 'eager'
    }
    const after = () => {
      for (const fold of shut) fold.open = false
      shut = []
    }
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [page])
}

/** A link on a line of its own, tall enough to tap. */
const OWN_LINE = `inline-flex min-h-11 items-center ${TEXT_LINK}`
/** A summary without the browser's triangle: the chevron stands for it. */
const SUMMARY = 'cursor-pointer list-none [&::-webkit-details-marker]:hidden'
/** A closed fold's words are printed too, where the browser does not fire beforeprint. */
const PRINT_OPEN = 'print:details-content:block print:details-content:[content-visibility:visible]'
const CHEVRON = 'shrink-0 text-ink-muted motion-safe:transition-transform print:hidden'

/** A clipping, framed as a card of its own or lying plain inside an open row. */
function Clipping({ clipping, framed }: { clipping: HistoryClipping; framed?: boolean }) {
  return (
    <figure id={clipping.id} className={cn('mt-4 scroll-mt-60', framed && 'overflow-hidden rounded-lg border border-hairline bg-surface')}>
      <div className={cn(framed && 'bg-surface-2 p-3')}>
        <img
          src={`/press/${clipping.file}`}
          width={clipping.width}
          height={clipping.height}
          alt={`Clipping: ${clipping.words}`}
          loading="lazy"
          decoding="async"
          className="h-auto w-full rounded border border-hairline"
        />
      </div>
      <figcaption className={cn('text-sm text-ink-muted', framed ? 'border-t border-hairline px-3 py-2.5' : 'mt-2 pb-1')}>
        {clipping.name}.{' '}
        {/* Padding on an inline link makes it 44 pixels to tap without pushing the lines apart. */}
        <a href={clipping.href} target="_blank" rel="noopener noreferrer" aria-label={`See the full page: ${clipping.name} (opens in a new tab)`} className={`py-3.5 ${TEXT_LINK}`}>See the full page</a>
      </figcaption>
    </figure>
  )
}

function Source({ source }: { source: HistorySource }) {
  if (source.href.startsWith('/')) return <Link to={source.href} className={OWN_LINE}>{source.name}</Link>
  return <a href={source.href} target="_blank" rel="noopener noreferrer" aria-label={`${source.name} (opens in a new tab)`} className={OWN_LINE}>{source.name}</a>
}

function Sources({ sources, className }: { sources: readonly HistorySource[]; className?: string }) {
  return (
    <ul className={cn('text-sm', className)}>
      {sources.map((source) => <li key={source.href}><Source source={source} /></li>)}
    </ul>
  )
}

function Says({ says }: { says: readonly string[] }) {
  return (
    <div className="space-y-2 text-base leading-relaxed text-ink">
      {says.map((text) => <p key={text}>{text}</p>)}
    </div>
  )
}

/** A closed fold on the timeline, under its name. */
function Fold({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className={cn('group mt-1', PRINT_OPEN)}>
      <summary className={cn(SUMMARY, 'flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-ink-muted')}>
        {label}
        <ChevronDown aria-hidden="true" className={cn(CHEVRON, 'size-4 group-open:rotate-180')} />
      </summary>
      {children}
    </details>
  )
}

/** A year on the timeline: a gold dot on the line, with its words open. */
function RailEntry({ entry }: { entry: HistoryEntry }) {
  const { clipping, sources } = entry
  return (
    <li id={`y${entry.year}`} className="relative scroll-mt-24 pb-9 last:pb-0">
      <span aria-hidden="true" className="absolute -left-7 top-2 size-[11px] rounded-full bg-lca-gold ring-4 ring-ground" />
      <h3 className="mb-2 text-[26px] font-bold leading-tight text-ink">{entry.year}</h3>
      <Says says={entry.says} />
      {/* The founding notice, which the homepage links to, is the one clipping left open. */}
      {clipping && clipping.id && <Clipping clipping={clipping} framed />}
      {clipping && !clipping.id && (
        <Fold label="Clipping">
          <Clipping clipping={clipping} framed />
        </Fold>
      )}
      {sources && sources.length === 1 && <Sources sources={sources} className="mt-1" />}
      {sources && sources.length > 1 && (
        <Fold label={`Sources (${sources.length})`}>
          <Sources sources={sources} />
        </Fold>
      )}
    </li>
  )
}

/** A year in the ledger: a row of the year and its short line, which opens to the rest. */
function LedgerRow({ entry, onToggle }: { entry: HistoryEntry; onToggle: () => void }) {
  return (
    <li>
      <details id={`y${entry.year}`} className={cn('group scroll-mt-24', PRINT_OPEN)} open={!!entry.clipping} onToggle={onToggle}>
        <summary className={cn(SUMMARY, 'grid min-h-15 grid-cols-[3.25rem_minmax(0,1fr)_1.25rem] items-center gap-x-2.5 py-2.5 pl-4 pr-3.5 group-open:border-b group-open:border-hairline group-open:bg-surface-2 group-open:shadow-[inset_3px_0_0_var(--color-lca-gold)] -outline-offset-2')}>
          <h3 className="text-xl font-bold leading-tight text-ink">{entry.year}</h3>
          <span className="text-[15px] leading-snug text-ink">{shortLine(entry.year, entry.says)}</span>
          <ChevronDown aria-hidden="true" className={cn(CHEVRON, 'size-5 group-open:rotate-180')} />
        </summary>
        <div className="px-4 pt-4 pb-2">
          <Says says={entry.says} />
          {entry.clipping && <Clipping clipping={entry.clipping} />}
          {entry.sources && <Sources sources={entry.sources} className="mt-2 border-t border-hairline pt-1" />}
        </div>
      </details>
    </li>
  )
}

const PART_HEADING = 'scroll-mt-24 text-xs font-bold uppercase tracking-widest text-ink'
/** A part's heading on the timeline and the sections after it, with a rule to the edge. */
const RULED_HEADING = `mb-6 flex items-center gap-3 after:h-px after:flex-1 after:bg-hairline ${PART_HEADING}`

function YearLinks({ links }: { links: readonly { id: string; label: string }[] }) {
  return (
    <nav aria-label="Years on this page" className="mb-9">
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.id}>
            <a href={`#${link.id}`} className="inline-flex min-h-11 items-center rounded-full border border-hairline bg-surface px-3.5 text-sm font-medium text-ink hover:border-ink/40">{link.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The timeline's parts: a thin line with each year's dot on it. */
function RailParts({ parts }: { parts: readonly HistoryPart[] }) {
  return parts.map((part) => (
    <section key={part.id} aria-labelledby={part.id} className="mt-11 first-of-type:mt-0">
      <h2 id={part.id} className={RULED_HEADING}>{part.title}</h2>
      <ol className="relative pl-7 before:absolute before:top-2 before:bottom-0 before:left-[5px] before:w-px before:bg-hairline">
        {part.entries.map((entry) => <RailEntry key={entry.year} entry={entry} />)}
      </ol>
    </section>
  ))
}

/** The ledger's parts: a card of rows for each. */
function LedgerParts({ parts, onToggle }: { parts: readonly HistoryPart[]; onToggle: () => void }) {
  return parts.map((part) => (
    <section key={part.id} aria-labelledby={part.id} className="mt-8 first-of-type:mt-0">
      <h2 id={part.id} className={cn('mb-2.5', PART_HEADING)}>{part.title}</h2>
      <ol className="divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-surface">
        {part.entries.map((entry) => <LedgerRow key={entry.year} entry={entry} onToggle={onToggle} />)}
      </ol>
    </section>
  ))
}

const linksTo = (parts: readonly HistoryPart[]) => parts.map((part) => ({ id: part.id, label: part.short ?? part.title }))

/** The presidents found so far, in a closed row. The two of the 1909 association stand apart: no source joins it to the one of 1947. */
function Presidents({ onToggle }: { onToggle: () => void }) {
  return (
    <section aria-labelledby="presidents" className="mt-8">
      <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
        <details className={cn('group', PRINT_OPEN)} onToggle={onToggle}>
          <summary className={cn(SUMMARY, 'grid min-h-15 grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-2.5 py-2.5 pl-4 pr-3.5 group-open:border-b group-open:border-hairline group-open:bg-surface-2 group-open:shadow-[inset_3px_0_0_var(--color-lca-gold)] -outline-offset-2')}>
            <span>
              <h2 id="presidents" className={PART_HEADING}>Presidents</h2>
              <span className="text-[15px] leading-snug text-ink">The presidents we can name so far</span>
            </span>
            <ChevronDown aria-hidden="true" className={cn(CHEVRON, 'size-5 group-open:rotate-180')} />
          </summary>
          <div className="px-4 pt-4 pb-3">
            <p className="mb-4 text-base leading-relaxed text-ink">
              By the year they were elected or listed. Do you know one we are missing?{' '}
              <Link to={PAGES.contact.path} className={TEXT_LINK}>Write to us.</Link>
            </p>
            {[PRESIDENTS.filter((p) => p.year < 1947), PRESIDENTS.filter((p) => p.year >= 1947)].map((group) => (
              <ol key={group[0].year} className="mt-6 space-y-3 first-of-type:mt-0">
                {group.map((president) => (
                  <li key={president.year} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3">
                    <span className="text-base font-bold text-ink">{president.year}</span>
                    <div className="text-base text-ink">
                      <p>{president.home ? `${president.name}, ${president.home}` : president.name}</p>
                      <p className="-mt-1.5 text-sm [&>a]:py-1.5"><Source source={president.source} /></p>
                    </div>
                  </li>
                ))}
              </ol>
            ))}
          </div>
        </details>
      </div>
    </section>
  )
}

/** Our history: the association's own story. */
export function HistoryTimeline() {
  // Only the newest champion's date: the opening already says the titles run unbroken from 1946.
  const newest = useChampionDates().slice(-1)
  const parts = withChampionDates(newest, HISTORY_PARTS)
  const page = useRef<HTMLDivElement>(null)
  useArrival(page, newest.length)
  usePrintOpen(page)
  return (
    <div ref={page} className="max-w-2xl" data-slot="history">
      <div className="mb-8">
        <div className="space-y-4 text-lg leading-relaxed text-ink">
          {HISTORY_INTRO.map((text) => <p key={text}>{text}</p>)}
        </div>
        <p className="mt-6 text-base leading-relaxed text-ink-muted">Louisiana has had chess clubs since 1838. The longer history starts there.</p>
        <Link to={PAGES.longerHistory.path} className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy/90 sm:w-auto dark:border dark:border-lca-gold">
          Read the longer history
        </Link>
      </div>
      <YearLinks links={linksTo(HISTORY_PARTS)} />
      <RailParts parts={parts} />
      <p className="mt-12 flex flex-col items-start text-base">
        <Link to="/champions" className={OWN_LINE}>See every state champion</Link>
        <Link to={`${PAGES.longerHistory.path}#presidents`} className={OWN_LINE}>See the presidents we can name</Link>
        <Link to={PAGES.longerHistory.path} className={OWN_LINE}>Read the longer history</Link>
      </p>
    </div>
  )
}

/** The longer history: every date found. */
export function LongerHistoryTimeline() {
  const items = useChampionDates()
  const parts = withChampionDates(items, LONGER_PARTS)
  const page = useRef<HTMLDivElement>(null)
  useArrival(page, items.length)
  usePrintOpen(page)
  const rows = () => [...(page.current?.querySelectorAll('details') ?? [])]
  // The champion rows with which every row was open: years that arrive later
  // come shut, so the button then offers "Open all" again.
  const [openedWith, setOpenedWith] = useState<readonly HistoryItem[] | null>(null)
  const allOpen = openedWith === items
  const count = () => setOpenedWith(rows().every((row) => row.open) ? items : null)
  const openOrShut = () => {
    for (const row of rows()) row.open = !allOpen
    setOpenedWith(allOpen ? null : items)
  }
  return (
    <div ref={page} className="max-w-2xl" data-slot="history">
      <p className="text-lg leading-relaxed text-ink">
        Every date we have found, with the page that says it: the early New Orleans clubs, visits by world champions, college matches and the state title.
      </p>
      <p className="mb-4 mt-2 text-base">
        <Link to={PAGES.history.path} className={OWN_LINE}>Back to our history</Link>
      </p>
      <YearLinks links={[...linksTo(LONGER_PARTS), { id: 'presidents', label: 'Presidents' }, { id: 'looking-for', label: 'What we are still looking for' }]} />
      <div className="mb-5 flex items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-ink-muted">Tap a year to see more.</p>
        <button type="button" onClick={openOrShut} className="min-h-11 shrink-0 rounded-md border border-hairline bg-surface px-3.5 text-sm font-semibold text-ink hover:border-ink/40">
          {allOpen ? 'Close all' : 'Open all'}
        </button>
      </div>
      <LedgerParts parts={parts} onToggle={count} />
      <Presidents onToggle={count} />
      <section aria-labelledby="looking-for" className="mt-12">
        <h2 id="looking-for" className={RULED_HEADING}>What we are still looking for</h2>
        <p className="text-base leading-relaxed text-ink">
          Most of the presidents between 1955 and 2022, who held the title from 1918 to 1945, and old LCA newsletters, programs and photos. If you have any of these,{' '}
          <Link to={PAGES.contact.path} className={TEXT_LINK}>write to us</Link>.
        </p>
      </section>
      <p className="mt-12 flex flex-col items-start text-base">
        <Link to="/champions" className={OWN_LINE}>See every state champion</Link>
        <Link to={PAGES.history.path} className={OWN_LINE}>Back to our history</Link>
      </p>
    </div>
  )
}
