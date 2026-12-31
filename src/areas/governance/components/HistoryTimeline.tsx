// src/areas/governance/components/HistoryTimeline.tsx
//
// The History page's dates: a year, a short sentence, the clipping where there
// is one, and a link to the page that says it. One column on a phone; from
// 1024 pixels the year stands at the left of its words. The clippings load as
// they are reached, each with its size written, so nothing moves as they come.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getChampions } from '@/areas/events/api'
import { historyItems, type HistoryItem } from '@/areas/governance/aboutHistory'
import { HISTORY_PARTS, withChampionDates, type HistoryClipping, type HistoryEntry, type HistorySource } from '@/areas/governance/historyEntries'
import { TEXT_LINK } from '@/lib/brand'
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

export function HistoryTimeline() {
  const parts = withChampionDates(useChampionDates())
  return (
    <div className="max-w-2xl" data-slot="history">
      <nav aria-label="Years on this page" className="mb-8">
        <ul className="flex flex-wrap gap-x-6">
          {HISTORY_PARTS.map((part) => (
            <li key={part.id}>
              <a href={`#${part.id}`} className={`inline-flex min-h-11 items-center text-sm ${TEXT_LINK}`}>{part.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      {parts.map((part) => (
        <section key={part.id} aria-labelledby={part.id} className="mt-12 first-of-type:mt-0">
          <h2 id={part.id} className="mb-6 scroll-mt-24 border-b border-hairline pb-2 text-xs font-bold uppercase tracking-widest text-ink">{part.title}</h2>
          <ol className="space-y-10">
            {part.entries.map((entry) => <Entry key={entry.year} entry={entry} />)}
          </ol>
        </section>
      ))}
      <p className="mt-12 text-base">
        <Link to="/champions" className={`inline-flex min-h-11 items-center ${TEXT_LINK}`}>See every state champion</Link>
      </p>
    </div>
  )
}
