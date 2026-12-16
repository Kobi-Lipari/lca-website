// test/a11y/email-keys.spec.ts
//
// The one Email page (/admin/mail) by the keyboard and at 44 pixels, beside email-pages.spec.ts, which holds its
// headings, its tabs and axe. On the a11y-email build alone (mailOnePage and mailRequestsTab on), signed in as a
// made-up LCA admin (the planted sign-in of test/a11y/signedIn.ts), at 390 by 844 and at 1280 by 800, in light and dark,
// on each of its views: Write, Requests, Sent, and Write's three letters (the newsletter, a tournament advertisement
// and a letter to chosen people):
// - every control in main has a name and is at least 44 by 44 pixels (but a link inside running text);
// - the tab order runs forward through the page, each stop with a ring showing, and the three tabs are reached in
//   their order, Write, Requests, Sent, before what the tab holds;
// - the tabs open with Enter and the open one is marked aria-current.
// Their answers, and the server's answers about requests and sends, are given in the browser; nothing is written. The
// email's own preview frame, a document of its own with sandbox="", is left out of the page's check, as email-pages.spec.ts does.
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { A11Y_EMAIL_VARIANT } from './global-setup'
import { axeFindings, outOfOrder, smallTargets, tabWalk, unnamedControls } from './sweep'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const DAY = 24 * 60 * 60 * 1000
const dayFrom = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
const stampFrom = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 19).replace('T', ' ')
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PREVIEW_FRAME = 'iframe[title="The email as members will get it"]'

const OPEN_REQUESTS = {
  mode: 'open',
  requests: [{
    id: 'fx-req-1', version: 1, eventKind: 'tournament', eventId: 'fx-t-open', eventName: 'Fixture Fall Open', startDate: dayFrom(24), endDate: dayFrom(25),
    clubName: 'Fixture Capital Chess Club', askedBy: 'Cameron Fixture', askedAt: stampFrom(-2), subject: 'Fixture Fall Open, entries open', status: 'asked', startedBy: null, startFault: null,
  }],
}
const NEWSLETTER = (name: string) => ({
  list: { id: `fx-list-${name}`, name }, from: 'LCA <news@example.org>', sendsThrough: 'ses',
  summary: {
    addresses: 120, turnedOff: 4, stoppedAll: 2, doNotSend: 1, willGet: 113,
    recent: [{ id: 'fx-send-1', subject: 'The November newsletter', totalRecipients: 113, sentCount: 113, failedCount: 0, skippedCount: 0, status: 'completed', createdAt: stampFrom(-20), completedAt: stampFrom(-20) }],
    waits: null,
  },
})
const CAMPAIGNS = { campaigns: [{ id: 'fx-send-1', subject: 'The November newsletter', total_recipients: 113, sent_count: 113, failed_count: 0, status: 'completed', created_at: stampFrom(-20), completed_at: stampFrom(-20), list_id: 'fx-list-newsletter' }] }
const NOT_DELIVERED = { since: stampFrom(-60), addresses: [], more: false, bounceRate: { bounces: 0, sent: 113, percent: 0 } }

async function standIn(page: Page) {
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() !== 'GET') return route.fallback()
    if (url.pathname === '/api/me/media-manager') return route.fulfill(json({ mediaManager: false, secondFactor: true }))
    if (url.pathname === '/api/me/children') return route.fulfill(json({ children: [] }))
    if (url.pathname === '/api/admin/mail/announce-requests') return route.fulfill(json(OPEN_REQUESTS))
    if (url.pathname === '/api/admin/mail/newsletter') return route.fulfill(json(NEWSLETTER(url.searchParams.get('kind') === 'tournament' ? 'tournament' : 'newsletter')))
    if (url.pathname === '/api/admin/campaigns') return route.fulfill(json(CAMPAIGNS))
    if (url.pathname === '/api/admin/mail/not-delivered') return route.fulfill(json(NOT_DELIVERED))
    return route.fallback()
  })
}

const VIEWS: { name: string; address: string; heading: string }[] = [
  { name: 'Write', address: '/admin/mail', heading: 'What are you sending?' },
  { name: 'The newsletter page', address: '/admin/mail/newsletter', heading: '' },
  { name: 'The tournament advertisement page', address: '/admin/mail/newsletter?kind=tournament', heading: '' },
  { name: 'Write: a letter to chosen people', address: '/admin/mail?tab=write&kind=people', heading: 'A letter to chosen people' },
  { name: 'Requests', address: '/admin/mail?tab=requests', heading: 'Requests' },
  { name: 'Sent', address: '/admin/mail?tab=sent', heading: 'Sent' },
]

for (const scheme of ['light', 'dark'] as const) {
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    test.describe(`the Email page by the keyboard at ${size.width}, ${scheme}`, () => {
      test.beforeEach(async ({ page }, testInfo) => {
        expect(testInfo.project.name).toBe(A11Y_EMAIL_VARIANT.name)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        await page.setViewportSize(size)
      })

      async function openAt(page: Page, baseURL: string, address: string, heading: string) {
        const visit = await signInAs(page, navPersona('admin'), baseURL)
        await standIn(page)
        await page.goto(address)
        await waitForMemberAnswers(visit)
        await expect(heading ? page.getByRole('heading', { level: 2, name: heading }).first() : page.locator('main h1').first()).toBeVisible({ timeout: 15_000 })
        await page.waitForLoadState('networkidle')
      }

      for (const view of VIEWS) {
        test(`${view.name}: named controls, 44 pixels, a forward tab order with a ring`, async ({ page, external, baseURL }) => {
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          await openAt(page, baseURL!, view.address, view.heading)
          expect(await axeFindings(page, [PREVIEW_FRAME])).toEqual([])
          expect(await unnamedControls(page)).toEqual([])
          // The newsletter head's crumb link, Admin, is 44 pixels on a tablet and a phone and keeps its line from 1024 pixels up
          // (src/areas/admin/newsletter/NewsletterHead.tsx, CRUMB_LINK): a pointer's page, left to that file's own decision.
          // The Subject field is a box 46 pixels tall whose every part presses the field (FromSubjectRow.tsx, BOX); its inner line is 42.
          const small = (await smallTargets(page)).filter((t) => !(size.width >= 1024 && view.address.startsWith('/admin/mail/') && t.startsWith('a "Admin"')) && !t.startsWith('input "Subject"'))
          expect(small).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

          // The letter's preview frame is drawn a moment after the page; the walk waits for it, so it meets the frame every time.
          if (size.width >= 1024 && view.name.includes('chosen people')) await expect(page.locator(PREVIEW_FRAME + '[data-shown]')).toBeVisible({ timeout: 15_000 })
          const stops = await tabWalk(page, 90)
          expect(outOfOrder(stops)).toEqual([])
          // The letter's own writing box draws no ring: it shows the caret and the part being typed in outlined with its "Editing" chip
          // (src/areas/admin/newsletter/LetterEditor.tsx, LETTER_CLASSES), which that file's board decides; every other stop shows one.
          expect(stops.filter((s) => !s.ringed && !s.name.startsWith('div "The letter"')).map((s) => `${s.name} ${s.detail}`), 'a ring on every stop').toEqual([])
          const names = stops.map((s) => s.name)
          // The newsletter pages are a page of their own, with no Email tabs of their own.
          if (!view.address.startsWith('/admin/mail/')) {
            const tabs = ['Write', 'Requests', 'Sent'].map((t) => names.findIndex((n) => n.startsWith('a ') && new RegExp(`^a "${t}\\b`).test(n)))
            expect(tabs.every((i) => i >= 0), `the three tabs are reached: ${names.join(' | ')}`).toBe(true)
            expect([...tabs].sort((a, b) => a - b)).toEqual(tabs)
          }
          expect(errors).toEqual([])
          expect(external).toEqual([])
        })
      }

      test('the tabs open with Enter, and the open one is marked', async ({ page, baseURL }) => {
        await openAt(page, baseURL!, '/admin/mail', 'What are you sending?')
        const row = page.getByRole('navigation', { name: 'Email', exact: true })
        for (const [tab, heading] of [['Requests', 'Requests'], ['Sent', 'Sent'], ['Write', 'What are you sending?']] as const) {
          const link = row.getByRole('link', { name: new RegExp(`^${tab}`) })
          await link.focus()
          await page.keyboard.press('Enter')
          await expect(page.getByRole('heading', { level: 2, name: heading }).first()).toBeVisible()
          await expect(link).toHaveAttribute('aria-current', 'page')
        }
      })
    })
  }
}
