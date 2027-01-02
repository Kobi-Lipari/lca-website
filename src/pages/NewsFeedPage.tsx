// src/pages/NewsFeedPage.tsx
//
// The News page with newNews on (WS10): the top story, then More news (one dated list, its
// one pin, category chips and a From switch, both in the address, Load 10 more
// and Browse by year), then Recent tournaments and From the clubs, with Follow
// on Facebook and the feed's link in the rail. Today's page, src/pages/NewsPage.tsx,
// is what the address shows with the switch off. Standings and crosstables are
// never on this page: each tournament card links to the event's own results page.
import { Button } from '@/components/ui/button'
import { LoadNotice } from '@/components/LoadNotice'
import { SLOW_WORDS, useSlow } from '@/hooks/useSlow'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Rss } from 'lucide-react'
import type { NewsFeedResponse } from '@domain/contracts'
import { parseCategory, parseSource, parseYear, type NewsCategory, type NewsSourceFilter } from '@domain/news/categories'
import { FacebookIcon } from '@/components/ui/FacebookIcon'
import { PageHero } from '@/components/PageHero'
import { PageHold } from '@/components/layout/PageHold'
import { cn } from '@/lib/utils'
import { CategoryChips } from '@/areas/events/components/CategoryChips'
import { FromTheClubs } from '@/areas/events/components/FromTheClubs'
import { LatestList } from '@/areas/events/components/LatestList'
import { RecentTournaments } from '@/areas/events/components/RecentTournaments'
import { SourceFilter } from '@/areas/events/components/SourceFilter'
import { leadOf } from '@/areas/events/newsLead'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { getNewsFeed } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { FACEBOOK_URL } from '@/lib/nav'
import { LoadingList } from '@/components/layout/LoadingRows'

export function NewsFeedPage() {
  usePageMeta('news')
  const [params, setParams] = useSearchParams()
  // With orgNews off there is one source, so an address that names the other reads as no choice.
  const source = FEATURES.orgNews ? parseSource(params.get('source')) : 'all'
  const category = parseCategory(params.get('category'))
  const year = parseYear(params.get('year'))

  const [feed, setFeed] = useState<NewsFeedResponse | null>(null)
  const [more, setMore] = useState<NewsFeedResponse['latest']['items']>([])
  const [next, setNext] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  // The filters the data on screen was read for, so a change shows "Loading…" instead of old rows.
  const key = `${source}|${category ?? ''}|${year ?? ''}`
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const current = useRef(key)
  useEffect(() => { current.current = key }, [key])

  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    getNewsFeed({ source, category: category ?? undefined, year })
      .then((answer) => {
        if (cancelled) return
        setFeed(answer); setMore([]); setNext(answer.latest.next); setFailed(false); setLoadedKey(key)
      })
      .catch(() => { if (!cancelled) { setFailed(true); setLoadedKey(key) } })
    return () => { cancelled = true }
  }, [source, category, year, key, attempt])

  const change = (patch: { source?: NewsSourceFilter; category?: NewsCategory | null }) => {
    const nextParams = new URLSearchParams(params)
    if (patch.source !== undefined) { if (patch.source === 'all') nextParams.delete('source'); else nextParams.set('source', patch.source) }
    if (patch.category !== undefined) { if (patch.category === null) nextParams.delete('category'); else nextParams.set('category', patch.category) }
    setParams(nextParams, { replace: false })
  }

  const loadMore = () => {
    if (!next) return
    setLoadingMore(true)
    const asked = key
    getNewsFeed({ source, category: category ?? undefined, year, cursor: next })
      .then((answer) => {
        if (current.current !== asked) return
        setMore((rows) => [...rows, ...answer.latest.items]); setNext(answer.latest.next)
      })
      .catch(() => { if (current.current === asked) setFailed(true) })
      .finally(() => setLoadingMore(false))
  }

  const ready = feed !== null && loadedKey === key
  const [slow, restartSlow] = useSlow(!failed && !ready)
  const askAgain = () => { restartSlow(); setFailed(false); setLoadedKey(null); setAttempt((n) => n + 1) }
  const items = ready ? [...feed.latest.items, ...more] : []
  // Chips that all read 0 are clutter: with orgNews off they wait until a post has a category (or one is chosen).
  const showChips = FEATURES.orgNews || category !== null || (feed !== null && Object.values(feed.latest.categories).some((n) => n > 0))
  // The lead story's heading, from the wait on so the word does not change as it arrives; "Latest" where no story leads.
  const topStory = FEATURES.newsLeadCard && !failed && (!ready || leadOf(feed.latest.pinned, items) !== null)
  const filtered = category !== null || source !== 'all' || year !== null

  return (
    <div>
      <PageHero photo="news"
        title={PAGES.news.name} trail={pageTrail('news')}
        subtitle="The latest from the LCA, our clubs, and the Louisiana chess community."
      />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 py-10 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="latest-heading">
            <h2 id="latest-heading" className="text-xl font-bold text-ink">{topStory ? 'Top story' : 'Latest'}</h2>
            {(showChips || FEATURES.orgNews) && (
              <div className="mt-4 space-y-3">
                {showChips && (
                  <CategoryChips
                    value={category}
                    total={feed?.latest.sources.all ?? 0}
                    counts={feed?.latest.categories ?? { results: 0, announcements: 0, clubs: 0, scholastic: 0, board: 0 }}
                    onChange={(c) => change({ category: c })}
                  />
                )}
                {FEATURES.orgNews && <SourceFilter value={source} counts={feed?.latest.sources ?? { all: 0, facebook: 0, lca: 0 }} onChange={(s) => change({ source: s })} />}
              </div>
            )}
            <div className="mt-6">
              {failed ? (
                <div className="space-y-3 text-center">
                <p role="alert" className="rounded-lg border border-dashed border-hairline px-6 py-8 text-center text-sm text-ink-muted">
                  The news could not be loaded right now. Try again in a moment, or see our posts on{' '}
                  <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">Facebook<span className="sr-only"> (opens in a new tab)</span></a>.
                </p>
                <Button type="button" variant="outline" className="min-h-11" onClick={askAgain}>Try again</Button>
                </div>
              ) : slow ? (
                <LoadNotice words={SLOW_WORDS} onRetry={askAgain} />
              ) : !ready ? (
                <PageHold><LoadingList words="Loading the news…" count={5}><p role="status" className="text-sm text-ink-muted">Loading…</p></LoadingList></PageHold>
              ) : (
                <LatestList
                  pinned={feed.latest.pinned}
                  items={items}
                  next={next}
                  loadingMore={loadingMore}
                  onLoadMore={loadMore}
                  empty={filtered ? 'No stories match these filters.' : (
                    <>
                      No posts to show yet. Our latest are on{' '}
                      <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">Facebook<span className="sr-only"> (opens in a new tab)</span></a>.
                    </>
                  )}
                />
              )}
            </div>
            {ready && feed.latest.years.length > 0 && (
              <nav aria-label="Browse by year" className="mt-8 border-t border-hairline pt-4">
                <h3 className="text-sm font-semibold text-ink">Browse by year</h3>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {feed.latest.years.map((y) => (
                    <li key={y}>
                      <Link to={`/news?year=${y}`} aria-current={year === y ? 'page' : undefined} className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4">{y}</Link>
                    </li>
                  ))}
                  {year && <li><Link to="/news" className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4">All years</Link></li>}
                </ul>
              </nav>
            )}
          </section>

          {ready && !year && <RecentTournaments events={feed.recent} />}
          {ready && !year && <FromTheClubs clubs={feed.clubs} />}
        </div>

        {/* Below 1024 pixels this sits under the list, so it waits for the list: drawn under the held wait, it would jump up the screen when a short list arrives. */}
        <aside aria-label="Follow the LCA" className={cn('space-y-6 lg:border-l lg:border-hairline lg:pl-8', !ready && !failed && 'max-lg:hidden')}>
          <div>
            <h2 className="text-sm font-semibold text-ink">Follow</h2>
            <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink underline underline-offset-4">
              <FacebookIcon className="size-4" />
              Follow on Facebook<span className="sr-only"> (opens in a new tab)</span> ↗
            </a>
          </div>
          <div>
            <a href="/news/rss.xml" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink underline underline-offset-4">
              <Rss className="size-4" aria-hidden="true" /> News feed (RSS)
            </a>
          </div>
        </aside>
      </div>
    </div>
  )
}
