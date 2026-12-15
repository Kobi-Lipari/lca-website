// src/pages/SearchPage.tsx
//
// /search (WS02 step 10, behind siteSearch): the search as a page. A form
// with one text field (the address's q), a chip for each group in group
// order (type=), the answer as headings and lists of real links, and the
// US Chess row for a name or an ID. The page is what the phone's Search
// button opens (/search?q=). With siteSearch off there is no such page, and
// the address shows the not-found page.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHero } from '@/components/PageHero'
import { FilterChip } from '@/components/ui/filter-chip'
import { ResultsLinks } from '@/components/search/SearchResults'
import { GROUP_LABELS, GROUP_ORDER, SEARCH_MAX, SEARCH_MIN, resultsSentence, tooLong, usChessLookup, isIdLike, isNameLike, type GroupType } from '@/components/search/searchModel'
import { startingPoints } from '@/components/search/startingPoints'
import { useSearch } from '@/components/search/useSearch'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { searchOn } from '@/lib/nav'
import { NotFoundPage } from '@/pages/NotFoundPage'

/** No index of the page while it is drawn: every text gives it an address of its own, and none of them is a page to find. Taken away when it goes. */
function useNoIndex() {
  useEffect(() => {
    const meta = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex, follow' })
    meta.setAttribute('data-search-page', '')
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

function SearchScreen() {
  usePageMeta('search')
  useNoIndex()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const typeParam = params.get('type')
  const type = GROUP_ORDER.find((t) => t === typeParam) ?? null
  const [draft, setDraft] = useState(q)
  const [seen, setSeen] = useState(q)
  if (seen !== q) {
    setSeen(q)
    setDraft(q)
  }
  const search = useSearch(q)

  const chips = GROUP_ORDER.filter((t) => t !== 'tools' || search.groups.some((g) => g.type === 'tools'))
  const shown = type ? search.groups.filter((g) => g.type === type) : search.groups
  const count = shown.reduce((n, g) => n + g.items.length, 0)
  const lookup = isIdLike(q) || isNameLike(q) ? usChessLookup(q) : null

  function submit(event: FormEvent) {
    event.preventDefault()
    const next = new URLSearchParams()
    if (draft.trim() !== '') next.set('q', draft.trim())
    if (type) next.set('type', type)
    setParams(next)
  }
  function pick(next: GroupType | null) {
    const out = new URLSearchParams(params)
    if (next) out.set('type', next)
    else out.delete('type')
    setParams(out)
  }

  return (
    <div>
    <PageHero title={PAGES.search.name} trail={pageTrail('search')} subtitle="Tournaments, clubs, news and more." size="compact" />
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <form role="search" onSubmit={submit} className="flex gap-2">
        <label htmlFor="search-page-q" className="sr-only">
          Search the site
        </label>
        <input
          id="search-page-q"
          type="search"
          name="q"
          value={draft}
          maxLength={80}
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Search tournaments, clubs, news"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-field bg-surface px-3 text-base text-ink placeholder:text-ink-muted focus-visible:ring-2 focus-visible:ring-(--focus) focus-visible:outline-none"
        />
        <button type="submit" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-(--color-brand-navy) px-4 text-sm font-semibold text-white dark:bg-raised">
          Search
        </button>
      </form>
      {search.asked && (
        <div role="group" aria-label="Show" className="mt-4 flex flex-wrap gap-2">
          <FilterChip className="h-auto [&_button]:min-h-11" label="All" pressed={type === null} onPressedChange={() => pick(null)} />
          {chips.map((t) => (
            <FilterChip className="h-auto [&_button]:min-h-11" key={t} label={GROUP_LABELS[t]} pressed={type === t} onPressedChange={() => pick(t)} />
          ))}
        </div>
      )}
      <div role="status" aria-live="polite" className="mt-4 text-sm text-ink-muted">
        {!search.asked
          ? q.trim() === ''
            ? 'Search tournaments, clubs and news, or start with one of these.'
            : tooLong(q)
              ? `Search for ${SEARCH_MIN} to ${SEARCH_MAX} letters or numbers.`
              : 'Search with at least two letters.'
          : search.status === 'loading'
            ? 'Searching…'
            : search.status === 'error'
              ? 'Search is not available right now. Try again in a moment.'
              : resultsSentence(count)}
      </div>
      {search.status === 'error' && (
        <button
          type="button"
          onClick={() => {
            search.retry()
            // The button goes while the page asks again, so the focus goes back to the field.
            document.getElementById('search-page-q')?.focus()
          }}
          className="mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-field bg-surface px-4 text-sm font-semibold text-ink">
          Try again
        </button>
      )}
      {(!search.asked || (search.status === 'ready' && search.groups.length === 0)) && (
        <section aria-labelledby="search-start" className="mt-4">
          <h2 id="search-start" className="text-base font-semibold text-ink">
            {search.asked ? 'Try one of these instead' : 'Popular places'}
          </h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {startingPoints().map((point) => (
              <li key={point.id}>
                <Link to={point.href} className="flex min-h-11 items-center rounded-xl border border-field bg-surface px-4 text-sm font-semibold text-ink hover:bg-raised focus-visible:ring-2 focus-visible:ring-(--focus) focus-visible:outline-none">
                  {point.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mt-4">
        <ResultsLinks groups={shown} extra={lookup ? { id: 'lookup:uschess', title: lookup.label, href: lookup.href, external: true } : null} />
      </div>
    </div>
    </div>
  )
}

export function SearchPage() {
  return searchOn() ? <SearchScreen /> : <NotFoundPage />
}
