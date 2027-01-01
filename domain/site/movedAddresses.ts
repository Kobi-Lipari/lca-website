// domain/site/movedAddresses.ts
//
// The old addresses that have moved, for a server redirect, by the switches
// the site is built with. The build writes them beside its pages
// (MOVED_ADDRESSES_FILE, vite.config.ts) and functions/_middleware.ts reads
// that file, so the server moves an address only where the app it serves
// does. The app's own redirects (src/App.tsx) stay for a move made inside it.
// Plain code that imports nothing.

export const MOVED_ADDRESSES_FILE = 'moved-addresses.json'

/** An old address, in small letters with no slash at its end, and where it is now. A key ending in "/*" stands for any one part there. */
export type MovedAddresses = Record<string, string>

export function movedAddresses(on: { newAbout: boolean; newMembership: boolean; championsPage: boolean; recordsPage: boolean; chrome: boolean }): MovedAddresses {
  return {
    '/state-champions': '/champions',
    ...(on.chrome ? { '/signup': '/register' } : {}),
    ...(on.newMembership ? { '/donate': '/give', '/donate/success': '/give/thanks' } : {}),
    ...(on.championsPage ? { '/about/champions': '/champions' } : {}),
    ...(on.newAbout
      ? {
          '/governance': '/about/board',
          '/governance/board': '/about/board',
          '/governance/bylaws': '/about/bylaws',
          '/governance/minutes': on.recordsPage ? '/about/records' : '/about/minutes',
          '/governance/rules': '/about/bylaws#tournament-rules',
          '/governance/*': '/about',
          ...(on.recordsPage ? { '/about/minutes': '/about/records' } : {}),
        }
      : {}),
  }
}

/** Where an address has moved to, with the query it came with, or null for an address that has not. */
export function movedTo(url: URL, moved: MovedAddresses): string | null {
  const path = url.pathname.toLowerCase().replace(/\/+$/, '') || '/'
  // The Champions tab asked for its scholastic list, which is a part of the page it moved to.
  if (path === '/about/champions' && moved[path] && url.searchParams.get('title') === 'scholastic') return `${moved[path]}#scholastic-champions`
  const any = path.replace(/\/[^/]+$/, '/*')
  const has = (key: string) => Object.prototype.hasOwnProperty.call(moved, key)
  const to = has(path) ? moved[path] : has(any) ? moved[any] : null
  if (to === null) return null
  const [target, hash] = to.split('#')
  return `${target}${url.search}${hash ? `#${hash}` : ''}`
}
