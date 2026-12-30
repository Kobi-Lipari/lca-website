// test/unit/route-access.test.ts
// Every file under functions/api either calls one of the access checks in
// GUARD_FILES or is named below with the reason it needs none. A new
// route that does neither fails here, so leaving a route open is always a
// choice someone wrote down.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')
const API = join(ROOT, 'functions/api')

/** Routes that call no access check, and why. */
const OPEN: Record<string, string> = {
  'announcement': 'public reading',
  'board/seats': 'public reading',
  'champions': 'public reading',
  'clearinghouse': 'public reading',
  'clubs': 'public reading',
  'clubs/[id]': 'public reading',
  'clubs/[id]/contact': 'public form or checkout',
  'clubs/[id]/logo': 'public reading',
  'clubs/[id]/photos/[photoId]': 'public reading',
  'clubs/[id]/reports': 'public form or checkout',
  'clubs/confirm/[token]': 'opened by the token in the address',
  'clubs/reports': 'public form or checkout',
  'donations/checkout': 'public form or checkout',
  'events': 'public reading',
  'events/feed': 'public reading',
  'events/partner/[slug]': 'public reading',
  'facebook-posts': 'public reading',
  'feed-stale-report': 'public form or checkout',
  'games/shared/[slug]': 'public reading',
  'health': 'public reading',
  'home': 'public reading',
  'instagram-posts': 'public reading',
  'letter-images/[name]': 'public reading',
  'live/now': 'public reading',
  'mail/preferences/[token]': 'opened by the token in the address',
  'mail/ses-events': 'signed by the sender, checked in the handler',
  'mail/unsubscribe/[token]': 'opened by the token in the address',
  'me/event-mode': 'public reading',
  'meeting': 'public reading',
  'membership/status-email': 'public form or checkout',
  'news': 'public reading',
  'officer-photos/[key]': 'public reading',
  'post-images/[id]': 'public reading',
  'posts': 'public reading',
  'posts/[slug]': 'public reading',
  'results': 'public reading',
  'round-alerts/unsubscribe/[token]': 'opened by the token in the address',
  'search': 'public reading',
  'series/[id]/standings': 'public reading',
  'site-photos': 'public reading',
  'site-photos/[file]': 'public reading',
  'site-settings': 'public reading',
  'sponsor-logos/[file]': 'public reading',
  'stripe/webhook': 'signed by the sender, checked in the handler',
  'uscf/lookup': 'public lookup',
  'uscf/search': 'public lookup',
}

// The request-signing and spam checks are not access checks, so they are not counted.
const GUARD_FILES = ['functions/utils/auth.ts', 'functions/utils/events/manualAuth.ts', 'functions/utils/admin/moneySeat.ts']
const checks = [...GUARD_FILES.map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n').matchAll(/export (?:async )?function (require\w+)/g)].map((m) => m[1])
const CALLS = new RegExp(`\\b(${checks.join('|')})\\(`)

const routes = (readdirSync(API, { recursive: true }) as string[])
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.ts') && !f.endsWith('_middleware.ts'))
  .map((f) => f.slice(0, -3))

const open = routes.filter((r) => !CALLS.test(readFileSync(join(API, `${r}.ts`), 'utf8'))).sort()

describe('who can reach each /api route', () => {
  it('finds the routes and the checks (guard against a scan that finds nothing)', () => {
    expect(routes.length).toBeGreaterThan(150)
    expect(checks).toContain('requireAdmin')
    expect(checks.length).toBeGreaterThan(15)
  })

  it('every route without an access check is named above', () => {
    expect(open.filter((r) => !(r in OPEN))).toEqual([])
  })

  it('nothing is named above that now has a check or no longer exists', () => {
    expect(Object.keys(OPEN).filter((r) => !open.includes(r))).toEqual([])
  })
})
