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
import { heroSearchAddress } from '@/components/search/heroSearchAddress'
import { FEATURES, lighterHomeOn } from '@/lib/features'; import { isLive, searchOn } from '@/lib/nav'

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
 * The search box of the homepage's top section (build spec 5.2): a white box
 * with a magnifier, "Search tournaments and clubs" and, on desktop, a navy
 * Search button inside it. A form with one field, so Enter sends it on a phone.
 */
export function HomeHeroSearch() {
  const navigate = useNavigate()
  // The full words only while the site search page is open; until then the box searches the tournaments alone.
  const words = searchOn() && isLive('search') ? 'Search tournaments and clubs' : 'Search tournaments'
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
      // White in the light look. In the dark look it is a dark field with a visible edge, so it does not glare on the photo.
      className="mt-[22px] flex items-center gap-2.5 rounded-[10px] border border-transparent bg-white py-1 pr-1 pl-4 text-[#5A6275] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 max-[900px]:py-2.5 max-[900px]:pr-4 dark:border-white/55 dark:bg-[#111a30] dark:text-[#B4BFD6]"
      style={{ outlineColor: '#E2C873' }}
    >
      <SearchIcon aria-hidden="true" className="size-[18px] flex-none" />
      <label htmlFor={id} className="sr-only">{words}</label>
      <input
        id={id}
        type="search"
        name="q"
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="search"
        autoComplete="off"
        placeholder={words}
        className={`min-h-9 min-w-0 flex-1 bg-transparent text-[#1A2744] placeholder:text-[#5A6275] dark:text-white dark:placeholder:text-[#B4BFD6] ${lighterHomeOn(FEATURES) ? 'text-base' : 'text-[15px]'} outline-none`}
      />
      <button
        type="submit"
        className="min-h-11 flex-none rounded-md bg-[#1A2744] px-3.5 text-sm font-semibold text-white max-[900px]:hidden dark:bg-[#C8A94A] dark:text-[#1A2744]"
      >
        Search
      </button>
    </form>
  )
}
