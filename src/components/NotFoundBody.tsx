// src/components/NotFoundBody.tsx
//
// What a "not found" page draws: the navy hero with a title, one plain line, and the ways out. NotFoundPage draws it
// for an unknown address; the event page draws it, with its own title and a button back to Tournaments, for an event
// address that has no event. With a `back` button that button is the gold primary and Home is outlined; without one
// Home is the gold primary and Tournaments is outlined. With site search on a link to /search follows. Every control
// is at least 44 pixels tall and wraps onto its own line before the page would scroll sideways.
import { Link } from 'react-router-dom'
import { ArrowLeft, Home, Search, Trophy } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { searchOn } from '@/lib/nav'

export interface NotFoundBack {
  to: string
  label: string
}

export function NotFoundBody({ title, line, back }: { title: string; line: string; back?: NotFoundBack }) {
  // Read on every draw, so the switches a test sets are the ones it sees.
  const search = searchOn()

  return (
    <div>
      <PageHero title={title} />

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        <p className="max-w-xl text-base leading-relaxed text-ink">{line}</p>

        <div className="mt-6 flex flex-wrap gap-3">
          {back ? (
            <>
              <Button asChild variant="do" className="min-h-11 px-4">
                <Link to={back.to}>
                  <ArrowLeft aria-hidden="true" />
                  {back.label}
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11 px-4">
                <Link to="/">
                  <Home aria-hidden="true" />
                  Home
                </Link>
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="do" className="min-h-11 px-4">
                <Link to="/">
                  <Home aria-hidden="true" />
                  Home
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11 px-4">
                <Link to="/tournaments">
                  <Trophy aria-hidden="true" />
                  Tournaments
                </Link>
              </Button>
            </>
          )}
        </div>

        {search && (
          <p className="mt-6">
            <Link
              to="/search"
              className="inline-flex min-h-11 items-center gap-2 rounded-md text-base font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus"
            >
              <Search className="size-4" aria-hidden="true" />
              Search the site
            </Link>
          </p>
        )}
      </section>
    </div>
  )
}
