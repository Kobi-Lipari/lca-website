// functions/utils/appRoutes.ts
//
// Every address the app draws a page at (the routes in src/App.tsx), so the
// server can tell an unknown address from a page. A part that starts with ":"
// stands for any one part. A route added to the app is added here;
// test/unit/unknown-addresses.test.ts says which is missing.

const APP_ROUTES = [
  '/',
  '/tournaments', '/tournaments/p/:slug', '/tournaments/:id', '/tournaments/:id/register', '/tournaments/:id/pairings',
  '/tournaments/:id/standings', '/tournaments/:id/tv', '/tournaments/:id/print', '/series/:id',
  '/scholastic', '/run-a-tournament',
  '/clubs', '/clubs/confirm/:token', '/clubs/suggest', '/clubs/reply/:token', '/clubs/:id',
  '/news', '/news/:slug', '/results',
  '/scanner', '/scanner/kit', '/scanner/kit/:sheet', '/g/:slug',
  '/membership', '/membership/success', '/join', '/renew', '/glossary', '/sponsor',
  '/contact', '/search', '/support', '/login', '/register', '/signup', '/forgot-password', '/reset-password',
  '/donate', '/donate/success', '/give', '/give/thanks',
  '/email/unsubscribe/:token', '/email/preferences/:token',
  '/meeting', '/about', '/history', '/history/longer', '/champions', '/about/board', '/about/bylaws', '/about/minutes', '/about/records', '/about/records/:id', '/about/champions',
  '/governance', '/governance/board', '/governance/bylaws', '/governance/minutes', '/governance/rules', '/governance/:tab', '/state-champions',
  '/dashboard', '/dashboard/card', '/dashboard/games', '/dashboard/games/:id', '/finish-profile', '/family/:childId',
  '/account/security', '/manage/club', '/my/club/:slug', '/board/inbox', '/board/members',
  '/workspace', '/workspace/region', '/workspace/region/clubs/:id',
  '/admin', '/admin/:section', '/admin/clubs/:id', '/admin/tournaments/:id', '/admin/tournaments/:id/announce',
  '/admin/mail', '/admin/mail/newsletter', '/admin/mail/people', '/admin/newsletter',
  '/admin/household-orders', '/admin/payments', '/admin/mail-archive', '/admin/money', '/admin/sponsors',
  '/admin/site-photos', '/admin/site-settings',
  // The test builds' own pages.
  '/__fixtures/:name', '/__fixtures/print/:id',
]

/** The path as the router matches it: in small letters, with no slash at its end. */
const plain = (pathname: string) => pathname.toLowerCase().replace(/\/+$/, '') || '/'

const PATTERNS = APP_ROUTES.map((route) => new RegExp(`^${route.replace(/:\w+/g, '[^/]+')}$`, 'i'))

/** True when the app has a page at the address. */
export function isAppRoute(pathname: string): boolean {
  const path = plain(pathname)
  return PATTERNS.some((pattern) => pattern.test(path))
}
