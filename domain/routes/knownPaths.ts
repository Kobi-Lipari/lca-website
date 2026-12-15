// domain/routes/knownPaths.ts
//
// Every address the single page app (src/App.tsx) draws a page for, as patterns, so the server can tell an unknown
// address from a real one and answer the unknown one with status 404 (functions/[[path]].ts). A ":name" segment stands
// for any one segment; every other segment must match as written, ignoring case and a trailing slash, as the app's
// router does.
//
// The list is written for the largest set of routes any switch can make: a route that exists only while a switch is on
// (/glossary, /privacy, /give ...) is listed whatever the switch says, because the server cannot read the site's
// switches. While such a switch is off its address draws the Page not found page, as it always did, with status 200
// until the switch is on. test/unit/known-paths.test.ts reads every path in src/App.tsx and holds this list to it, so a
// route added there and not here fails the test rather than answering 404 to real visitors.
//
// The three admin screens and every other page that is not for search engines are listed too: this list says what
// exists, not what is public.
export const KNOWN_APP_PATHS: readonly string[] = [
  '/about', '/about/board', '/about/bylaws', '/about/champions', '/about/minutes',
  '/accessibility',
  '/account/security',
  '/admin', '/admin/:section', '/admin/clubs/:id', '/admin/household-orders', '/admin/mail', '/admin/mail/newsletter',
  '/admin/mail/people', '/admin/newsletter', '/admin/payments', '/admin/site-settings', '/admin/tournaments/:id',
  '/admin/tournaments/:id/announce',
  '/board/inbox',
  '/champions',
  '/clubs', '/clubs/:id', '/clubs/confirm/:token', '/clubs/reply/:token', '/clubs/suggest',
  '/contact',
  '/dashboard', '/dashboard/card', '/dashboard/games', '/dashboard/games/:id',
  '/donate', '/donate/success',
  '/email/preferences/:token', '/email/unsubscribe/:token',
  '/family/:childId',
  '/finish-profile',
  '/forgot-password',
  '/g/:slug',
  '/give', '/give/thanks',
  '/glossary',
  '/governance', '/governance/:tab', '/governance/board', '/governance/bylaws', '/governance/minutes', '/governance/rules',
  '/join',
  '/login',
  '/manage/club',
  '/meeting',
  '/membership', '/membership/success',
  '/my/club/:slug',
  '/news', '/news/:slug',
  '/privacy',
  '/register',
  '/renew',
  '/reset-password',
  '/results',
  '/run-a-tournament',
  '/scanner', '/scanner/kit', '/scanner/kit/:sheet',
  '/scholastic',
  '/search',
  '/series/:id',
  '/signup',
  '/state-champions',
  '/support',
  '/terms',
  '/tournaments', '/tournaments/:id', '/tournaments/:id/pairings', '/tournaments/:id/print', '/tournaments/:id/register',
  '/tournaments/:id/standings', '/tournaments/:id/tv', '/tournaments/p/:slug',
  '/workspace', '/workspace/region', '/workspace/region/clubs/:id',
]

/** The segments of an address as the router reads them: no empty segments, lower case. */
function segmentsOf(path: string): string[] {
  return path.toLowerCase().split('/').filter((part) => part !== '')
}

const COMPILED = KNOWN_APP_PATHS.map((pattern) => pattern.split('/').filter((part) => part !== ''))

/** Whether an address (a pathname, such as "/tournaments/abc/pairings/") is one the app has a page for. "/" is. */
export function isKnownAppPath(pathname: string): boolean {
  const parts = segmentsOf(pathname)
  if (parts.length === 0) return true
  return COMPILED.some((pattern) => pattern.length === parts.length && pattern.every((part, i) => part.startsWith(':') || part === parts[i]))
}
