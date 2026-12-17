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
import { HERO_LOOK_TEXT_SHADOW } from '@/components/home/heroLook'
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
export function HomeHeroSearch({ round = false }: { round?: boolean } = {}) {
  const navigate = useNavigate()
  // The full words only while the site search page is open; until then the box searches the tournaments alone.
  const words = searchOn() && isLive('search') ? 'Search tournaments and clubs' : 'Search tournaments'
  const id = useId()
  const [text, setText] = useState('')
  // heroLook (round): outline only, a clear field with a light line and light words, a soft halo behind them, a bar 50 px tall on a phone (the field itself, 36 px, with its padding stays over 44), and more room above the field from 901 pixels.
  const look = round
  const formLook = look ? ' !bg-transparent !border-white/60 min-[601px]:!border-[1.5px] min-[601px]:!border-white/72 !text-white max-[600px]:!py-1.5 min-[901px]:mt-9' : ''
  const inputLook = look ? ` !text-white placeholder:!text-white ${HERO_LOOK_TEXT_SHADOW}` : ''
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
      className={(round ? 'mt-[22px] flex items-center gap-2.5 rounded-2xl py-1 pr-1 pl-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 max-[900px]:py-2.5 max-[900px]:pr-4' : 'mt-[22px] flex items-center gap-2.5 rounded-[10px] py-1 pr-1 pl-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 max-[900px]:py-2.5 max-[900px]:pr-4') + formLook}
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
        className={`min-h-9 min-w-0 flex-1 bg-transparent ${lighterHomeOn(FEATURES) ? 'text-base' : 'text-[15px]'} outline-none${inputLook}`}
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
