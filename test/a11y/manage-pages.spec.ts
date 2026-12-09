// test/a11y/manage-pages.spec.ts
//
// The signed in manage pages that had no browser spec of their own, signed in as the made-up people of
// test/unit/fixtures/navPersonas.ts (the planted session of test/a11y/signedIn.ts), at 390 by 844 and at 1280 by 800,
// in light mode and, on the build that has it, dark:
// - Admin › a tournament's manage page (an LCA admin) and the same page for a tournament director;
// - the Workspace and Your club's manage page (a club rep);
// - My region (a regional rep, and an LCA admin).
// Each page: one h1, axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in main, every control in main
// has a name and is at least 44 by 44 pixels (but a link inside running text), the page does not scroll sideways at
// 390, and there is no script error and no request to another host. The tournaments and clubs are the local
// database's made-up ones; the people's own answers are given in the browser, and anything the page would write is
// never sent.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona, type PersonaKey } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const MIN = 44

async function axeFindings(page: Page): Promise<string[]> {
  await page.evaluate(() => window.scrollTo(0, 0))
  const results = await new AxeBuilder({ page }).include('main').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

/** Every control drawn in main under 44 pixels either way, but a link inside running text, and Admin's own section menu. */
function smallTargets(page: Page) {
  return page.evaluate((min) => {
    const small: string[] = []
    for (const el of Array.from(document.querySelectorAll('main a, main button, main select, main input:not([type="hidden"]), main textarea, main [role="button"], main summary'))) {
      if (el.closest('nav[aria-label="Admin sections"]') || el.id === 'admin-section') continue
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      // The Help mark draws 24 pixels with a 44 pixel pressable area (src/areas/clubs/components/HelpMark.tsx, held by clubs-help.spec.ts).
      if (el.tagName === 'BUTTON' && (el.getAttribute('aria-label') ?? '').startsWith('Help: ')) continue
      // A tick box in a label: the label is the target.
      const around = el.closest('label')
      if (around && el.tagName === 'INPUT') {
        const label = around.getBoundingClientRect()
        if (label.width >= min && label.height >= min) continue
      }
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') {
        const block = el.closest('p, li, td, blockquote, label')
        if (block && (block.textContent ?? '').trim().length > (el.textContent ?? '').trim().length) continue
      }
      if (box.width < min || box.height < min) small.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 50)}" ${Math.round(box.width)}x${Math.round(box.height)}`)
    }
    return small
  }, MIN)
}

/** Every button, link, field and select in main that has no accessible name of its own. */
function unnamedControls(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    for (const el of Array.from(document.querySelectorAll('main a[href], main button, main select, main input:not([type="hidden"]), main textarea'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')
        || (el as HTMLInputElement).labels?.length || (el.textContent ?? '').trim() || el.querySelector('img[alt]:not([alt=""])')
      if (!labelled) out.push(`${el.tagName.toLowerCase()} ${(el.outerHTML).slice(0, 90)}`)
    }
    return out
  })
}


const CLUB_ID = 'fx-club-capital'
const clubRow = {
  id: CLUB_ID, name: 'Fixture Capital Chess Club', city: 'Baton Rouge', location: 'Fixture Library', description: 'A made-up club.', meeting_schedule: 'Tuesdays at 7:00 PM',
  contact_email: 'club@example.org', created_at: '2026-01-01 12:00:00', color: '#1f4e79', image_url: null, region: 'Baton Rouge / East Central', latitude: null, longitude: null,
  slug: 'fixture-capital-chess-club', about_text: 'A made-up club for the tests.', how_we_meet_text: 'Tuesdays at 7:00 PM.', cost_text: null, welcome_text: null, weekend_play: 0, scholastic_friendly: 0,
  contact_name_public: null, facebook_url: null, website_url: null, other_url: null, told_updated_at: '2026-11-15 01:00:00', told_by: 'fx-m-rep',
  last_confirmed_at: '2026-11-15 01:00:00', confirmed_by: 'fx-m-rep',
}
const regionCard = (id: string, name: string, needsCheck: boolean) => ({
  id, name, city: 'Example City', region: 'Baton Rouge / East Central', color: '#1f4e79', logoUrl: null, statement: null,
  lastConfirmedAt: needsCheck ? null : '2026-11-02 15:00:00', lastCheckWords: needsCheck ? 'Not checked yet' : 'Checked Nov 2026', needsCheck, events: 1, openItems: [],
})
const REGION = {
  clubs: [regionCard('fx-club-capital', 'Fixture Capital Chess Club', true), regionCard('fx-club-bayou', 'Fixture Bayou Chess Club', false)],
  thisMonth: { nextCheck: { day: '2026-12-07', date: 'Mon, Dec 7, 2026', time: '8:00 AM' }, checked: 1, notChecked: 1 },
  regions: [{ region: 'Baton Rouge / East Central', keepers: [] }],
}
const json = (body: unknown) => ({ status: 200, json: body })

/** Answers what the local server cannot (it cannot read the planted session): the manage pages' own reads. Nothing is written. */
async function standIn(page: Page) {
  await page.route((url) => url.pathname === '/api/admin/tournaments/fx-t-open/manage', async (route) => {
    const origin = new URL(route.request().url()).origin
    const answer = await (await route.fetch({ url: `${origin}/api/tournaments/fx-t-open` })).json() as Record<string, unknown>
    const tournament = (answer.tournament ?? answer) as Record<string, unknown>
    const roster = [
      { registration_id: 'fx-r-1', member_id: 'fx-m-p1', section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, rating_at_entry: 1500, waitlisted_at: null, grade: null, uscf_expiration: null, full_name: 'Player One', uscf_id: null, uscf_rating: 1500 },
      { registration_id: 'fx-r-2', member_id: 'fx-m-p2', section: 'Open', payment_status: 'pending', bye_rounds: [], withdrawn_at: null, checked_in_at: null, rating_at_entry: null, waitlisted_at: null, grade: null, uscf_expiration: null, full_name: 'Player Two', uscf_id: null, uscf_rating: null },
    ]
    return route.fulfill(json({ tournament: { created_by: 'fx-m-admin', club_name: null, club_color: null, ...tournament }, roster, games: [], standings: [], prizes: [], directors: [{ member_id: 'fx-m-director', full_name: 'Sample Director', email: 'director@example.org' }] }))
  })
  await page.route((url) => url.pathname === '/api/workspace/region', (route) => route.fulfill(json(REGION)))
  await page.route((url) => url.pathname.startsWith('/api/admin/clubs/'), (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, json: { error: 'Not in this test' } })
    return route.fulfill(json({ club: clubRow, officers: [], roster: [], tournaments: [], places: [] }))
  })
}

const PAGES: { name: string; person: PersonaKey; route: string; ready: (page: Page) => Promise<void> }[] = [
  { name: 'a tournament\'s manage page, as an LCA admin', person: 'admin', route: '/admin/tournaments/fx-t-open', ready: async (page) => { await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 }) } },
  { name: 'a tournament\'s manage page, as a director', person: 'director', route: '/admin/tournaments/fx-t-open', ready: async (page) => { await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 }) } },
  { name: 'the Workspace', person: 'club-rep', route: '/workspace', ready: async (page) => { await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 }) } },
  { name: 'Your club\'s manage page', person: 'club-rep', route: `/my/club/${CLUB_ID}`, ready: async (page) => { await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 }) } },
  { name: 'My region, as a regional rep', person: 'regional-rep', route: '/workspace/region', ready: async (page) => { await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 }) } },
  { name: 'My region, as an LCA admin', person: 'admin', route: '/workspace/region', ready: async (page) => { await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 }) } },
]

for (const area of PAGES) {
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${area.name} at ${size.width} by ${size.height}, ${scheme}: one h1, named controls, 44 pixels, nothing for axe`, async ({ page, external, baseURL }, testInfo) => {
        test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.setViewportSize(size)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        await standIn(page)
        const visit = await signInAs(page, navPersona(area.person), baseURL!)
        await page.goto(area.route)
        await waitForMemberAnswers(visit)
        await area.ready(page)
        await page.waitForLoadState('networkidle')
        expect(await page.locator('main h1').count()).toBe(1)
        expect(await axeFindings(page)).toEqual([])
        expect(await unnamedControls(page)).toEqual([])
        expect(await smallTargets(page)).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(errors).toEqual([])
        expect(external).toEqual([])
      })
    }
  }
}
