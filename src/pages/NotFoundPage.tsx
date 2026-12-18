// src/pages/NotFoundPage.tsx
//
// The page every unknown address draws, asked for by the chrome design review
// that followed decision 118. src/App.tsx draws it only with the chrome on
// (newNav and newLook, chromeOn in src/lib/nav.ts); with the chrome off an
// unknown address draws nothing in the main area, as before.
//
// The drawing is in src/components/NotFoundBody.tsx, shared with the event page.
// The site's navy hero reads "Page not found", one plain line sits under it,
// and two buttons lead on: Home, the gold primary (the Button's gold
// variant, navy words on the gold fill), and Tournaments, outlined.
// With site search on (searchOn in src/lib/nav.ts) a link to /search follows;
// with it off nothing about search shows. Every control is at least 44
// pixels tall and wraps onto its own line before the page would scroll
// sideways.
import { NotFoundBody } from '@/components/NotFoundBody'
import { usePageTitle } from '@/hooks/usePageTitle'

/** The page's words, in one place. */
const NOT_FOUND_WORDS = {
  title: 'Page not found',
  line: 'The page you asked for is not here. It may have moved, or the address may have a typo.',
} as const

export function NotFoundPage() {
  usePageTitle(NOT_FOUND_WORDS.title)
  return <NotFoundBody title={NOT_FOUND_WORDS.title} line={NOT_FOUND_WORDS.line} />
}
