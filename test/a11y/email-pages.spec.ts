// test/a11y/email-pages.spec.ts
//
// The one Email page and the pages around it (mailOnePage and mailRequestsTab on, both off in the app itself), on the
// a11y-email build alone, at 390 and 1280 pixels wide, in light and in dark. Three views, each checked for its role:
//
// - An LCA admin: the Email page with its three tabs, Write, Requests and Sent, and its three cards; the Requests
//   tab's list and the Sent tab; and My LCA, where "Your tools" replaces the tools card and carries the Email row with
//   the count of waiting requests.
// - The Media manager: the same page and tabs; the letter to chosen people offered by name only, with no box for typed
//   addresses; and Your tools with the Email row.
// - A club rep: Your tools with a row for each event, in the words of its announcement state, and the asker's view of
//   the Email page for one event. No Email page for them: its address sends them to their workspace.
//
// Everyone signed in sees "My LCA" in the header. Each page loads with its headings, passes axe at WCAG 2.2 AA, does not
// scroll sideways, and makes no request to another host. The people are the made-up ones of
// test/unit/fixtures/navPersonas.ts; their answers, and the server's answers about requests and sends, are given in
// the browser, since the test server cannot read the planted session. Nothing reaches a database or another host.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { NEW_NAMES, ifNew, menuSheet, myLcaControl } from './chrome'
import { A11Y_EMAIL_VARIANT } from './global-setup'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona, type NavPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const DAY = 24 * 60 * 60 * 1000
const dayFrom = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
const stampFrom = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 19).replace('T', ' ')

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Two requests waiting for an LCA sender, oldest first, as the server lists them. */
const OPEN_REQUESTS = {
  mode: 'open',
  requests: [
    {
      id: 'fx-req-1', version: 1, eventKind: 'tournament', eventId: 'fx-t-open', eventName: 'Fixture Fall Open', startDate: dayFrom(24), endDate: dayFrom(25),
      clubName: 'Fixture Capital Chess Club', askedBy: 'Cameron Fixture', askedAt: stampFrom(-2), subject: 'Fixture Fall Open, entries open', status: 'asked', startedBy: null, startFault: null,
    },
    {
      id: 'fx-req-2', version: 1, eventKind: 'tournament', eventId: 'fx-t-quads', eventName: 'Fixture Saturday Quads', startDate: dayFrom(10), endDate: dayFrom(10),
      clubName: 'Fixture North Chess Club', askedBy: 'Harper Fixture', askedAt: stampFrom(-1), subject: 'Saturday Quads', status: 'being_written', startedBy: 'Blake Fixture', startFault: null,
    },
  ],
}

const NEWSLETTER = (name: string) => ({
  list: { id: `fx-list-${name}`, name },
  from: 'LCA <news@example.org>',
  sendsThrough: 'ses',
  summary: {
    addresses: 120, turnedOff: 4, stoppedAll: 2, doNotSend: 1, willGet: 113,
    recent: [{ id: 'fx-send-1', subject: 'The November newsletter', totalRecipients: 113, sentCount: 113, failedCount: 0, skippedCount: 0, status: 'completed', createdAt: stampFrom(-20), completedAt: stampFrom(-20) }],
    waits: null,
  },
})

const CAMPAIGNS = {
  campaigns: [
    { id: 'fx-send-1', subject: 'The November newsletter', total_recipients: 113, sent_count: 113, failed_count: 0, status: 'completed', created_at: stampFrom(-20), completed_at: stampFrom(-20), list_id: 'fx-list-newsletter' },
  ],
}

const NOT_DELIVERED = { since: stampFrom(-60), addresses: [], more: false, bounceRate: { bounces: 0, sent: 113, percent: 0 } }

/** The events a club rep runs, with where each one's request stands, as GET announce-requests?mine=1 lists them. */
const MINE = {
  mode: 'mine',
  events: [
    { eventId: 'fx-t-open', eventName: 'Fixture Fall Open', startDate: dayFrom(24), state: 'none', askedAt: null, sentCount: null, sentAt: null, canAsk: true },
    { eventId: 'fx-t-quads', eventName: 'Fixture Saturday Quads', startDate: dayFrom(10), state: 'asked', askedAt: stampFrom(-1), sentCount: null, sentAt: null, canAsk: false },
  ],
}

/** One event's request, as the asker's view reads it: nothing asked yet, and a draft made from the event's facts. */
const EVENT_READ = {
  mode: 'event', eventKind: 'tournament', eventId: 'fx-t-open', state: 'none', request: null, sentCount: null, sentAt: null, sent: null, closedReason: null,
  canAsk: true, whyNot: null,
  draft: { subject: 'Fixture Fall Open', bodyHtml: '<p>Join us for the Fixture Fall Open.</p>' },
  event: { name: 'Fixture Fall Open', clubName: 'Fixture Capital Chess Club', startDate: dayFrom(24), endDate: dayFrom(25) },
}

/** The people: the admin and the club rep as the fixtures have them, and a member who holds the Media manager seat. */
const ADMIN = navPersona('admin')
const CLUB_REP = navPersona('club-rep')
const MEDIA_MANAGER: NavPersona = (() => {
  const base = navPersona('active-member')
  const seat = { id: 'fx-seat-media', slug: 'fixture-media-manager', role: 'Fixture Media Manager', category: 'officer' as const, started_at: stampFrom(-90), regions: [] as string[] }
  return {
    ...base,
    title: 'the holder of the Media manager seat',
    answers: { ...base.answers!, mySeats: { seats: [seat], managedClubs: [] } },
    holds: { ...base.holds!, isBoardMember: true },
  }
})()

/** Answers, in the browser, what the server would answer this person for the Email pages. */
async function answerFor(page: Page, who: 'admin' | 'media-manager' | 'club-rep') {
  const answers: Record<string, unknown> = {}
  const sends = who === 'admin' || who === 'media-manager'
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const url = new URL(route.request().url())
    const key = `${route.request().method()} ${url.pathname}`
    if (route.request().method() !== 'GET') return route.fallback()
    if (url.pathname === '/api/me/media-manager') return route.fulfill(json({ mediaManager: who === 'media-manager', secondFactor: true }))
    if (url.pathname === '/api/me/children') return route.fulfill(json({ children: [] }))
    if (url.pathname === '/api/admin/mail/announce-requests') {
      if (url.searchParams.get('mine') === '1') return route.fulfill(json(MINE))
      if (url.searchParams.get('eventId')) return route.fulfill(json(EVENT_READ))
      return sends ? route.fulfill(json(OPEN_REQUESTS)) : route.fulfill(json({ error: 'Not found' }, 404))
    }
    if (url.pathname === '/api/admin/mail/newsletter') return route.fulfill(json(NEWSLETTER(url.searchParams.get('kind') === 'tournament' ? 'tournament' : 'newsletter')))
    if (url.pathname === '/api/admin/campaigns') return route.fulfill(json(CAMPAIGNS))
    if (url.pathname === '/api/admin/mail/not-delivered') return route.fulfill(json(NOT_DELIVERED))
    answers[key] = true
    return route.fallback()
  })
  return answers
}

async function open(page: Page, baseURL: string, person: NavPersona, who: Parameters<typeof answerFor>[1], address: string) {
  const visit = await signInAs(page, person, baseURL)
  await answerFor(page, who)
  await page.goto(address)
  await waitForMemberAnswers(visit)
  return visit
}

/**
 * The email's preview is a frame with sandbox="" (src/areas/admin/newsletter/SidePreview.tsx), which axe cannot be
 * put into: it waits for it for ever. It is the email as members will get it, a document of its own, so it is left
 * out of the page's check; the page around it is checked as for any other.
 */
const PREVIEW_FRAME = 'iframe[title="The email as members will get it"]'

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).exclude(PREVIEW_FRAME).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

/** What every page here must be: clean under axe, no sideways page scroll, nothing asked of another host or the sign-in service. */
async function mustBeSound(page: Page, visit: Awaited<ReturnType<typeof open>>, external: string[]) {
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways page scroll').toBe(true)
  expect(await axeFaults(page)).toEqual([])
  expect(visit.signInCalls).toEqual([])
  expect(external).toEqual([])
}

/** The tab row under the Email page's title: the links named Write, Requests and Sent, the open one marked. */
async function expectTabs(page: Page, open: 'Write' | 'Requests' | 'Sent') {
  const row = page.getByRole('navigation', { name: 'Email', exact: true })
  await expect(row).toBeVisible()
  await expect(row.getByRole('link')).toHaveText([/^Write$/, /^Requests/, /^Sent$/])
  await expect(row.getByRole('link', { name: open })).toHaveAttribute('aria-current', 'page')
  for (const box of await row.getByRole('link').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(44)
  }
}

/** The email build is made with the chrome switches of a11y-on, so it draws the chrome that build draws, which the chrome helper's table names. */
const CHROME_BUILD = 'a11y-on'

/**
 * "My LCA" for everyone signed in: the new header's button from 1024 pixels up; below that the header gives the Menu
 * sheet, whose My LCA link goes to the dashboard. The sheet is closed again, so the page is read as it was.
 */
async function expectMyLcaInHeader(page: Page, width: number) {
  if (width >= 1024) {
    await expect(myLcaControl(page)).toBeVisible()
    return
  }
  await page.getByRole('button', { name: NEW_NAMES.menu, exact: true }).first().click()
  const sheet = menuSheet(page)
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('link', { name: NEW_NAMES.myLca, exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    test.describe(`the Email pages at ${width} pixels, ${scheme}`, () => {
      test.beforeEach(async ({ page }, testInfo) => {
        expect(testInfo.project.name).toBe(A11Y_EMAIL_VARIANT.name)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        await page.setViewportSize({ width, height: width > 800 ? 900 : 844 })
      })

      test('LCA admin: Write has the three cards and the page its three tabs', async ({ page, baseURL, external }) => {
        const visit = await open(page, baseURL!, ADMIN, 'admin', '/admin/mail')
        await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toBeVisible()
        await expectTabs(page, 'Write')
        await expect(page.getByRole('heading', { level: 2, name: 'What are you sending?' })).toBeVisible()
        await expect(page.getByRole('heading', { level: 3 })).toHaveText(['The newsletter', 'A tournament advertisement', 'A letter to chosen people'])
        await expect(page.getByRole('link', { name: /^Start/ })).toHaveCount(3)
        await expect(page).toHaveTitle(/Email · Write/)
        await mustBeSound(page, visit, external)
        expect(visit.apiErrors).toEqual([])
      })

      test('LCA admin: Requests lists the clubs\' requests, oldest first, with the count on the tab', async ({ page, baseURL, external }) => {
        const visit = await open(page, baseURL!, ADMIN, 'admin', '/admin/mail?tab=requests')
        await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toBeVisible()
        await expect(page.getByRole('heading', { level: 2, name: 'Requests' })).toBeVisible()
        await expect(page.getByText('Fixture Fall Open').first()).toBeVisible()
        await expect(page.getByText('Fixture Saturday Quads').first()).toBeVisible()
        await expectTabs(page, 'Requests')
        // One of the two waits for a sender; the other is being written.
        await expect(page.getByRole('navigation', { name: 'Email' }).getByText('1 waiting')).toBeAttached()
        await mustBeSound(page, visit, external)
        expect(visit.apiErrors).toEqual([])
      })

      test('LCA admin: Sent lists the sends, with the Not delivered list under them', async ({ page, baseURL, external }) => {
        const visit = await open(page, baseURL!, ADMIN, 'admin', '/admin/mail?tab=sent')
        await expect(page.getByRole('heading', { level: 2, name: 'Sent' })).toBeVisible()
        await expect(page.getByText('The November newsletter').first()).toBeVisible()
        await expect(page.getByRole('heading', { level: 2, name: 'Not delivered' })).toBeVisible()
        await expectTabs(page, 'Sent')
        await mustBeSound(page, visit, external)
        expect(visit.apiErrors).toEqual([])
      })

      test('LCA admin: My LCA is in the header, and Your tools takes the place of the tools card, with an Email row', async ({ page, baseURL, external }, testInfo) => {
        const visit = await open(page, baseURL!, ADMIN, 'admin', '/dashboard')
        await ifNew(testInfo, 'header', width, 'My LCA in the new header', () => expectMyLcaInHeader(page, width), CHROME_BUILD)
        const tools = page.getByRole('region', { name: 'Your tools' })
        await expect(tools).toBeVisible({ timeout: 15_000 })
        // Under the rail's Home panel (the h2 of My LCA's page), so the heading is a level 3.
        await expect(page.getByRole('heading', { level: 3, name: 'Your tools' })).toBeVisible()
        await expect(tools.locator('[data-tool="email"]').getByRole('link', { name: 'Email', exact: true })).toHaveAttribute('href', '/admin/mail')
        await expect(tools.locator('[data-tool="email"]').getByRole('link', { name: /1 request from a club waiting/ })).toHaveAttribute('href', '/admin/mail?tab=requests')
        await expect(page.getByRole('heading', { name: /^(Admin tools|Your tools card|Tools)$/ })).toHaveCount(0)
        await mustBeSound(page, visit, external)
      })

      test('Media manager: the same page and tabs, and a letter to chosen people by name only', async ({ page, baseURL, external }) => {
        const visit = await open(page, baseURL!, MEDIA_MANAGER, 'media-manager', '/admin/mail')
        await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toBeVisible({ timeout: 15_000 })
        await expectTabs(page, 'Write')
        await expect(page.getByRole('heading', { level: 3 })).toHaveText(['The newsletter', 'A tournament advertisement', 'A letter to chosen people'])
        await mustBeSound(page, visit, external)

        await page.goto('/admin/mail?tab=write&kind=people')
        await expect(page.getByRole('heading', { level: 2, name: 'A letter to chosen people' })).toBeVisible({ timeout: 15_000 })
        // By name only: the box takes a member's name, and the words about typed addresses are not there.
        await expect(page.getByRole('combobox', { name: 'Add a member by name', exact: true }).or(page.getByLabel('Add a member by name', { exact: true })).first()).toBeVisible()
        await expect(page.getByText('or type email addresses')).toHaveCount(0)
        await page.waitForLoadState('networkidle')
        expect(await axeFaults(page)).toEqual([])
        expect(visit.apiErrors).toEqual([])
      })

      test('Media manager: Sent and My LCA, with My LCA in the header and an Email row in Your tools', async ({ page, baseURL, external }, testInfo) => {
        const visit = await open(page, baseURL!, MEDIA_MANAGER, 'media-manager', '/admin/mail?tab=sent')
        await expect(page.getByRole('heading', { level: 2, name: 'Sent' })).toBeVisible({ timeout: 15_000 })
        await expectTabs(page, 'Sent')
        await mustBeSound(page, visit, external)

        await page.goto('/dashboard')
        await waitForMemberAnswers(visit)
        await ifNew(testInfo, 'header', width, 'My LCA in the new header', () => expectMyLcaInHeader(page, width), CHROME_BUILD)
        const tools = page.getByRole('region', { name: 'Your tools' })
        await expect(tools).toBeVisible({ timeout: 15_000 })
        await expect(tools.locator('[data-tool="email"]').getByRole('link', { name: 'Email', exact: true })).toBeVisible()
        await mustBeSound(page, visit, external)
      })

      test('Club rep: Your tools has a row for each event with its announcement state, and no Email row', async ({ page, baseURL, external }, testInfo) => {
        const visit = await open(page, baseURL!, CLUB_REP, 'club-rep', '/dashboard')
        await ifNew(testInfo, 'header', width, 'My LCA in the new header', () => expectMyLcaInHeader(page, width), CHROME_BUILD)
        const tools = page.getByRole('region', { name: 'Your tools' })
        await expect(tools).toBeVisible({ timeout: 15_000 })
        const open_ = tools.locator('[data-tool="ask-fx-t-open"]')
        const asked = tools.locator('[data-tool="ask-fx-t-quads"]')
        await expect(open_.getByRole('link', { name: 'Ask LCA to announce Fixture Fall Open' })).toHaveAttribute('href', '/admin/tournaments/fx-t-open/announce')
        await expect(open_).toContainText('Write the email you would like LCA to send about it.')
        await expect(asked.getByRole('link', { name: 'Ask LCA to announce Fixture Saturday Quads' })).toBeVisible()
        await expect(asked).toContainText(/^.*Asked on /)
        await expect(tools.locator('[data-tool="email"]')).toHaveCount(0)
        await mustBeSound(page, visit, external)
      })

      test('Club rep: the asker\'s view of the Email page, and no Email page of their own', async ({ page, baseURL, external }) => {
        const visit = await open(page, baseURL!, CLUB_REP, 'club-rep', '/admin/tournaments/fx-t-open/announce')
        await expect(page.getByRole('heading', { level: 1, name: 'Ask LCA to announce Fixture Fall Open' })).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('button', { name: 'Send to LCA to check' })).toBeVisible()
        await expect(page.getByRole('link', { name: 'Back to the event' })).toBeVisible()
        await page.waitForLoadState('networkidle')
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways page scroll').toBe(true)
        expect(await axeFaults(page)).toEqual([])
        expect(visit.signInCalls).toEqual([])
        expect(external).toEqual([])

        // The Email page is for the people who send; a club rep's address for it sends them to their workspace.
        await page.goto('/admin/mail')
        await expect(page).not.toHaveURL(/\/admin\/mail/)
        await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toHaveCount(0)
      })
    })
  }
}
