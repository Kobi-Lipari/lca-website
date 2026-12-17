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
export function HomeHeroSearch({ round = false, glass }: { round?: boolean; glass?: 'a' | 'b' | 'c' } = {}) {
  const navigate = useNavigate()
  // The full words only while the site search page is open; until then the box searches the tournaments alone.
  const words = searchOn() && isLive('search') ? 'Search tournaments and clubs' : 'Search tournaments'
  const id = useId()
  const [text, setText] = useState('')
  // The phone looks being compared (heroLook, ?heroGlass=): a slimmer bar (48 px, the field itself 36 plus its padding stays over 44), and for A a frosted fill, for B no fill with a light line, for C the field stays white inside the glass bar.
  const slim = glass ? ' max-[600px]:!py-1.5' : ''
  const formGlass = glass === 'a' ? ' max-[600px]:!bg-white/25 max-[600px]:backdrop-blur-md max-[600px]:!border-white/40 max-[600px]:!text-white' : glass === 'b' ? ' max-[600px]:!bg-transparent max-[600px]:!border-white/60 max-[600px]:!text-white' : glass === 'c' ? ' max-[600px]:!mt-0' : ''
  const inputGlass = glass === 'a' || glass === 'b' ? ' max-[600px]:!text-white max-[600px]:placeholder:!text-white' : ''
  function send(event: FormEvent) {
    event.preventDefault()
    navigate(heroSearchAddress(text))
  }
  return (
    <form
      role="search"
      onSubmit={send}
      data-slot="home-hero-search"
      // White in the light look; in the dark look a dark field with a visible edge (the --hero-search tokens in src/index.css).
      className={(round ? 'mt-[22px] flex items-center gap-2.5 rounded-2xl py-1 pr-1 pl-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 max-[900px]:py-2.5 max-[900px]:pr-4' : 'mt-[22px] flex items-center gap-2.5 rounded-[10px] py-1 pr-1 pl-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 max-[900px]:py-2.5 max-[900px]:pr-4') + slim + formGlass}
      style={{ background: 'var(--hero-search-bg, #FFFFFF)', color: 'var(--hero-search-ink, #5A6275)', border: '1px solid var(--hero-search-edge, transparent)', outlineColor: '#E2C873' }}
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
        className={`min-h-9 min-w-0 flex-1 bg-transparent ${lighterHomeOn(FEATURES) ? 'text-base' : 'text-[15px]'} outline-none${inputGlass}`}
        style={{ color: 'var(--hero-search-field-ink, #1A2744)' }}
      />
      <button
        type="submit"
        className={round ? 'min-h-11 flex-none rounded-xl px-5 text-sm font-bold max-[900px]:hidden' : 'min-h-11 flex-none rounded-md px-3.5 text-sm font-semibold max-[900px]:hidden'}
        style={{ background: 'var(--hero-search-button, #1A2744)', color: 'var(--hero-search-button-ink, #FFFFFF)' }}
      >
        Search
      </button>
    </form>
  )
}
