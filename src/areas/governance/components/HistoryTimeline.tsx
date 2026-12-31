// src/areas/governance/components/HistoryTimeline.tsx
//
// The two history pages, Our history and The longer history: a year, a short
// sentence, the clipping where there is one, and a link to the page that says
// it. Our history opens with a few sentences and ends with the presidents; the
// longer one ends with what is still missing. One column on a phone; from
// 1024 pixels the year stands at the left of its words. The clippings load as
// they are reached, each with its size written, so nothing moves as they come.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getChampions } from '@/areas/events/api'
import { historyItems, type HistoryItem } from '@/areas/governance/aboutHistory'
import {
  HISTORY_INTRO, HISTORY_PARTS, LONGER_PARTS, PRESIDENTS, withChampionDates,
  type HistoryClipping, type HistoryEntry, type HistoryPart, type HistorySource,
} from '@/areas/governance/historyEntries'
import { TEXT_LINK } from '@/lib/brand'
import { PAGES } from '@/lib/pageNames'
import { focusFromScript } from '@/lib/routeFocus'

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

/** Brings a clipping into view, and gives it the focus, when the address names it. */
function useArrival(id: string | undefined) {
  const figure = useRef<HTMLElement>(null)
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!figure.current || !id || hash !== `#${id}`) return
    figure.current.scrollIntoView?.({ block: 'start', behavior: 'instant' })
    focusFromScript(figure.current)
  }, [id, hash, key])
  return figure
}

function Clipping({ clipping }: { clipping: HistoryClipping }) {
  const figure = useArrival(clipping.id)
  return (
    <figure ref={figure} id={clipping.id} className="mt-3 scroll-mt-60">
      <img
        src={`/press/${clipping.file}`}
        width={clipping.width}
        height={clipping.height}
        alt={`Clipping: ${clipping.words}`}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded border border-hairline"
      />
      <figcaption className="mt-2 text-sm text-ink-muted">
        {clipping.name}.{' '}
        <a href={clipping.href} target="_blank" rel="noopener noreferrer" aria-label={`See the full page: ${clipping.name} (opens in a new tab)`} className={TEXT_LINK}>See the full page</a>
      </figcaption>
    </figure>
  )
}

function Source({ source }: { source: HistorySource }) {
  if (source.href.startsWith('/')) return <Link to={source.href} className={TEXT_LINK}>{source.name}</Link>
  return <a href={source.href} target="_blank" rel="noopener noreferrer" aria-label={`${source.name} (opens in a new tab)`} className={TEXT_LINK}>{source.name}</a>
}

function Entry({ entry }: { entry: HistoryEntry }) {
  return (
    <li className="lg:grid lg:grid-cols-[6rem_minmax(0,1fr)] lg:gap-x-6">
      <h3 className="text-2xl font-bold leading-tight text-ink">{entry.year}</h3>
      <div className="mt-2 lg:mt-0.5">
        <div className="space-y-2 text-base leading-relaxed text-ink">
          {entry.says.map((text) => <p key={text}>{text}</p>)}
        </div>
        {entry.clipping && <Clipping clipping={entry.clipping} />}
        {entry.sources && (
          <ul className="mt-2 space-y-1 text-sm">
            {entry.sources.map((source) => <li key={source.href}><Source source={source} /></li>)}
          </ul>
        )}
      </div>
    </li>
  )
}

const TAP_LINK = `inline-flex min-h-11 items-center ${TEXT_LINK}`
const PART_HEADING = 'mb-6 scroll-mt-24 border-b border-hairline pb-2 text-xs font-bold uppercase tracking-widest text-ink'

function YearLinks({ links }: { links: readonly { id: string; label: string }[] }) {
  return (
    <nav aria-label="Years on this page" className="mb-8">
      <ul className="flex flex-wrap gap-x-6">
        {links.map((link) => (
          <li key={link.id}>
            <a href={`#${link.id}`} className={`${TAP_LINK} text-sm`}>{link.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Parts({ parts }: { parts: readonly HistoryPart[] }) {
  return parts.map((part) => (
    <section key={part.id} aria-labelledby={part.id} className="mt-12 first-of-type:mt-0">
      <h2 id={part.id} className={PART_HEADING}>{part.title}</h2>
      <ol className="space-y-10">
        {part.entries.map((entry) => <Entry key={entry.year} entry={entry} />)}
      </ol>
    </section>
  ))
}

const linksTo = (parts: readonly HistoryPart[]) => parts.map((part) => ({ id: part.id, label: part.short ?? part.title }))

/** The presidents found so far. The two of the 1909 association stand apart: no source joins it to the one of 1947. */
function Presidents() {
  return (
    <section aria-labelledby="presidents" className="mt-12">
      <h2 id="presidents" className={PART_HEADING}>Presidents</h2>
      <p className="mb-4 text-base leading-relaxed text-ink">
        The presidents we can name so far, by the year they were elected or listed. Do you know one we are missing?{' '}
        <Link to={PAGES.contact.path} className={TEXT_LINK}>Write to us.</Link>
      </p>
      {[PRESIDENTS.filter((p) => p.year < 1947), PRESIDENTS.filter((p) => p.year >= 1947)].map((group) => (
        <ol key={group[0].year} className="mt-6 space-y-3 first-of-type:mt-0">
          {group.map((president) => (
            <li key={president.year} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3">
              <span className="text-base font-bold text-ink">{president.year}</span>
              <div className="text-base text-ink">
                <p>{president.home ? `${president.name}, ${president.home}` : president.name}</p>
                <p className="text-sm"><Source source={president.source} /></p>
              </div>
            </li>
          ))}
        </ol>
      ))}
    </section>
  )
}

/** Our history: the association's own story. */
export function HistoryTimeline() {
  // Only the newest champion's date: the opening already says the titles run unbroken from 1946.
  const parts = withChampionDates(useChampionDates().slice(-1), HISTORY_PARTS)
  return (
    <div className="max-w-2xl" data-slot="history">
      <div className="mb-8">
        <div className="space-y-4 text-lg leading-relaxed text-ink">
          {HISTORY_INTRO.map((text) => <p key={text}>{text}</p>)}
        </div>
        <p className="mt-6 text-base leading-relaxed text-ink-muted">Louisiana has had chess clubs since 1838. The longer history starts there.</p>
        <Link to={PAGES.longerHistory.path} className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy/90 sm:w-auto dark:border dark:border-lca-gold">
          Read the longer history
        </Link>
      </div>
      <YearLinks links={[...linksTo(HISTORY_PARTS), { id: 'presidents', label: 'Presidents' }]} />
      <Parts parts={parts} />
      <Presidents />
      <p className="mt-12 flex flex-col items-start text-base">
        <Link to="/champions" className={TAP_LINK}>See every state champion</Link>
        <Link to={PAGES.longerHistory.path} className={TAP_LINK}>Read the longer history</Link>
      </p>
    </div>
  )
}

/** The longer history: every date found. */
export function LongerHistoryTimeline() {
  const parts = withChampionDates(useChampionDates(), LONGER_PARTS)
  return (
    <div className="max-w-2xl" data-slot="history">
      <p className="text-lg leading-relaxed text-ink">
        Every date we have found, with the page that says it: the early New Orleans clubs, visits by world champions, college matches and the state title.
      </p>
      <p className="mb-4 mt-2 text-base">
        <Link to={PAGES.history.path} className={TAP_LINK}>Back to our history</Link>
      </p>
      <YearLinks links={[...linksTo(LONGER_PARTS), { id: 'looking-for', label: 'What we are still looking for' }]} />
      <Parts parts={parts} />
      <section aria-labelledby="looking-for" className="mt-12">
        <h2 id="looking-for" className={PART_HEADING}>What we are still looking for</h2>
        <p className="text-base leading-relaxed text-ink">
          The presidents after 1955, who held the title from 1918 to 1945, and old LCA newsletters, programs and photos. If you have any of these,{' '}
          <Link to={PAGES.contact.path} className={TEXT_LINK}>write to us</Link>.
        </p>
      </section>
      <p className="mt-12 flex flex-col items-start text-base">
        <Link to="/champions" className={TAP_LINK}>See every state champion</Link>
        <Link to={PAGES.history.path} className={TAP_LINK}>Back to our history</Link>
      </p>
    </div>
  )
}
