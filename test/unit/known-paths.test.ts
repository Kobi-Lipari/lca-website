// test/unit/known-paths.test.ts
//
// The list of addresses the app has a page for (domain/routes/knownPaths.ts), which the server uses to answer any other
// address with status 404, is held to src/App.tsx: every path a <Route> there names must be on the list, so a route
// added to the app and not to the list fails here rather than answering 404 to real visitors. The matching rules are
// the router's: segments by name, ":name" for any one segment, case and a trailing slash ignored.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KNOWN_APP_PATHS, isKnownAppPath } from '../../domain/routes/knownPaths'

const APP = readFileSync(join(__dirname, '../../src/App.tsx'), 'utf8')
const PAGE_PATHS = [...APP.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*' && p !== '/' && !p.startsWith('/__fixtures'))

describe('KNOWN_APP_PATHS', () => {
  it('reads real routes out of App.tsx', () => {
    expect(PAGE_PATHS.length).toBeGreaterThan(60)
  })

  it.each(PAGE_PATHS)('lists %s', (path) => {
    expect(KNOWN_APP_PATHS).toContain(path)
  })

  it('lists no address the app does not route', () => {
    for (const path of KNOWN_APP_PATHS) expect(PAGE_PATHS, path).toContain(path)
  })
})

describe('isKnownAppPath', () => {
  it.each([
    '/', '/contact', '/Contact', '/contact/', '/tournaments', '/tournaments/some-event', '/tournaments/some-event/pairings',
    '/tournaments/p/some-partner', '/clubs/a-club', '/clubs/confirm/abc123', '/news/a-post', '/admin', '/admin/payments',
    '/admin/tournaments/t1/announce', '/privacy', '/terms', '/accessibility', '/donate', '/give/thanks', '/governance/anything',
  ])('knows %s', (path) => {
    expect(isKnownAppPath(path)).toBe(true)
  })

  it.each([
    '/nope', '/contact/extra', '/tournaments/a/b/c', '/tournaments/a/unknown', '/clubs/a/b', '/about/nothing', '/wp-login.php',
    '/favicon.ico', '/admin/a/b', '/privacy/old', '/donate/other',
  ])('does not know %s', (path) => {
    expect(isKnownAppPath(path)).toBe(false)
  })
})
