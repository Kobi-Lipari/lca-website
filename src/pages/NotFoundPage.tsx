// src/pages/NotFoundPage.tsx
//
// The page every unknown address draws, asked for by the chrome design review
// that followed decision 118. src/App.tsx draws it only with the chrome on
// (newNav and newLook, chromeOn in src/lib/nav.ts); with the chrome off an
// unknown address draws nothing in the main area, as before.
//
// The site's navy hero reads "Page not found", one plain line sits under it,
// and two buttons lead on: Home, the gold primary (the Button's gold
// variant, navy words on the gold fill), and Tournaments, outlined.
// With site search on (searchOn in src/lib/nav.ts) a link to /search follows;
// with it off nothing about search shows. Every control is at least 44
// pixels tall and wraps onto its own line before the page would scroll
// sideways.
import { Link } from 'react-router-dom'
import { Home, Search, Trophy } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { usePageTitle } from '@/hooks/usePageTitle'
import { searchOn } from '@/lib/nav'

/** The page's words, in one place. */
const NOT_FOUND_WORDS = {
  title: 'Page not found',
  line: 'The page you asked for is not here. It may have moved, or the address may have a typo.',
  home: 'Home',
  tournaments: 'Tournaments',
  search: 'Search the site',
} as const

export function NotFoundPage() {
  usePageTitle(NOT_FOUND_WORDS.title)
  // Read on every draw, as App.tsx reads chromeOn, so the switches a test sets are the ones it sees.
  const search = searchOn()

  return (
    <div>
      <PageHero title={NOT_FOUND_WORDS.title} />

      <section className="mx-auto max-w-6xl px-6 py-10">
        <p className="max-w-xl text-base leading-relaxed text-ink">{NOT_FOUND_WORDS.line}</p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="gold" className="min-h-11 px-4">
            <Link to="/">
              <Home aria-hidden="true" />
              {NOT_FOUND_WORDS.home}
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11 px-4">
            <Link to="/tournaments">
              <Trophy aria-hidden="true" />
              {NOT_FOUND_WORDS.tournaments}
            </Link>
          </Button>
        </div>

        {search && (
          <p className="mt-6">
            <Link
              to="/search"
              className="inline-flex min-h-11 items-center gap-2 rounded-md text-base font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus"
            >
              <Search className="size-4" aria-hidden="true" />
              {NOT_FOUND_WORDS.search}
            </Link>
          </p>
        )}
      </section>
    </div>
  )
}
