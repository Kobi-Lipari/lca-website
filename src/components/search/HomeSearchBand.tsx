// src/components/search/HomeSearchBand.tsx
//
// The search box in the band under the homepage hero (WS03's band, WS02
// step 10; behind homeSearch). The same SearchCombobox as the header's
// panel, drawn inline with its list opening under the box. It draws nothing
// with homeSearch off, so today's page is as it was.
import { useId, useState, type FormEvent } from 'react'
import { Search as SearchIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { SearchCombobox } from '@/components/search/SearchCombobox'
import { DEFAULT_QUERY, tournamentQueryString } from '@/areas/events/tournamentFilters'
import { FEATURES } from '@/lib/features'
import { isLive, navEntry, searchOn } from '@/lib/nav'

export function HomeSearchBand() {
  if (!FEATURES.homeSearch) return null
  return (
    <section aria-labelledby="home-search-heading" data-slot="home-search-band" className="border-b border-hairline bg-surface-2">
      <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
        <h2 id="home-search-heading" className="sr-only">
          Search the site
        </h2>
        <SearchCombobox variant="popup" label="Search the site" />
      </div>
    </section>
  )
}

/**
 * Where the top section's search sends the words: the site search page while
 * that page is open (siteSearch), and the Tournaments page's own search box
 * (its q filter) until then, so the box always goes somewhere that answers.
 * Both addresses come from the nav table.
 */
export function heroSearchAddress(text: string): string {
  const words = text.trim()
  const site = navEntry('search')
  if (searchOn() && isLive('search') && site.href) return words ? `${site.href}?q=${encodeURIComponent(words)}` : site.href
  const tournaments = navEntry('tournaments').href ?? ''
  return `${tournaments}${tournamentQueryString({ ...DEFAULT_QUERY, state: 'all', q: words })}`
}

/**
 * The search box of the homepage's top section (build spec 5.2): a white box
 * with a magnifier, "Search tournaments and clubs" and, on desktop, a navy
 * Search button inside it. A form with one field, so Enter sends it on a phone.
 */
export function HomeHeroSearch() {
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  function send(event: FormEvent) {
    event.preventDefault()
    navigate(heroSearchAddress(text))
  }
  return (
    <form
      role="search"
      onSubmit={send}
      data-slot="home-hero-search"
      className="mt-[22px] flex items-center gap-2.5 rounded-[10px] bg-white py-1.5 pr-1.5 pl-4 text-[#5A6275] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#E2C873] max-[900px]:py-2.5 max-[900px]:pr-4"
    >
      <SearchIcon aria-hidden="true" className="size-[18px] flex-none" />
      <label htmlFor={id} className="sr-only">Search tournaments and clubs</label>
      <input
        id={id}
        type="search"
        name="q"
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="search"
        autoComplete="off"
        placeholder="Search tournaments and clubs"
        className="min-h-9 min-w-0 flex-1 bg-transparent text-[15px] text-[#1A2744] outline-none placeholder:text-[#5A6275]"
      />
      <button
        type="submit"
        className="min-h-9 flex-none rounded-md bg-[#1A2744] px-3.5 text-sm font-semibold text-white max-[900px]:hidden"
      >
        Search
      </button>
    </form>
  )
}
