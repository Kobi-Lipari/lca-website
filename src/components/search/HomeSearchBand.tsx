// src/components/search/HomeSearchBand.tsx
//
// The search box in the band under the homepage hero (WS03's band, WS02
// step 10; behind homeSearch). The same SearchCombobox as the header's
// panel, drawn inline with its list opening under the box. It draws nothing
// with homeSearch off, so today's page is as it was.
import { SearchCombobox } from '@/components/search/SearchCombobox'
import { FEATURES } from '@/lib/features'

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
