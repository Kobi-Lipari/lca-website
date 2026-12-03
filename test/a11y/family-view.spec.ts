// test/a11y/family-view.spec.ts
//
// A child's page (decision 104) at 390 pixels wide, in both test builds, with
// the switch on: axe finds nothing at WCAG 2.2 AA, the banner is a region
// named apart from the h1, the h1 is the child's name and takes the focus on
// arrival, the page does not scroll sideways, and every link and button in
// the page's content is at least 44 pixels tall (a mark's pressable layer
// counted; only a link inside running text is left out).
//
// familyView ships off, and the test builds take the switches they are made
// with, so for this page alone the browser is handed the site's own switches
// file with familyView set, in place of the one the build serves: the one
// change is checked to have been made exactly once. The server's half,
// FAMILY_VIEW_ON, is off too, so the child's read and the list of children
// are answered in the browser for the parent of test/unit/fixtures/navPersonas.ts,
// whose made-up children they are; nothing reaches a database.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const CHILD = { id: 'fx-m-child-1', name: 'Robin Fixture' }

/** Serves the build's switches file with familyView on, and checks the one change was made. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/familyView:!1/g) ?? []
    if (found.length !== 1) throw new Error(`expected familyView:!1 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text.replace('familyView:!1', 'familyView:!0') })
  })
}

/** Answers the child's read and the list of children for the parent, as the server would with FAMILY_VIEW_ON set. */
async function answerFamily(page: Page) {
  const parent = navPersona('parent')
  const children = parent.answers?.me.children ?? []
  await page.route((url) => url.pathname === `/api/me/children/${CHILD.id}`, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'Cache-Control': 'no-store' },
    body: JSON.stringify({
      child: {
        id: CHILD.id, full_name: CHILD.name, uscf_id: '12345678', uscf_rating: 845, uscf_expiration: null,
        membership_status: 'active', membership_expiry: '2027-05-01', membership_type: 'family',
      },
      registrations: [
        {
          id: 'fx-r-coming', tournament_id: 'fx-t-open', section: 'Scholastic', payment_status: 'pending', withdrawn_at: null,
          waitlisted_at: null, registered_at: '2026-11-01 15:00:00', tournament_name: 'Sample Winter Open', tournament_date: '2099-01-10',
          tournament_end_date: null, tournament_location: 'Example City, LA', tournament_status: 'upcoming',
        },
        {
          id: 'fx-r-past', tournament_id: 'fx-t-past', section: 'Scholastic', payment_status: 'paid', withdrawn_at: null,
          waitlisted_at: null, registered_at: '2026-01-01 15:00:00', tournament_name: 'Sample Fall Open', tournament_date: '2026-01-10',
          tournament_end_date: null, tournament_location: 'Example City, LA', tournament_status: 'completed',
        },
      ],
    }),
  }))
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ children }),
  }))
}

test.describe('a child\'s page at 390 pixels, with familyView on', () => {
  test('is clean under axe, names the banner and the h1 apart, and gives the h1 the focus on arrival', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await switchOn(page)
    await answerFamily(page)
    const visit = await signInAs(page, navPersona('parent'), baseURL!)
    await page.goto(`/family/${CHILD.id}`)
    await waitForMemberAnswers(visit)

    const h1 = page.getByRole('heading', { level: 1, name: CHILD.name })
    await expect(h1).toBeVisible({ timeout: 15_000 })
    await expect(h1).toBeFocused()

    const banner = page.getByRole('region', { name: 'Whose page' })
    await expect(banner).toBeVisible()
    await expect(banner).toContainText(`You are on ${CHILD.name}'s page.`)
    await expect(banner.getByRole('link', { name: 'Back to my page' })).toBeVisible()
    expect(await page.getByRole('region', { name: CHILD.name }).count()).toBe(0)
    await expect(page.getByRole('navigation', { name: 'Switch to' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pay now for Sample Winter Open' })).toBeVisible()

    // Nothing scrolls sideways, and every button and link in the page's content is at least 44 pixels tall.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const measured = await page.locator('main a, main button').evaluateAll((els) => {
      /** A link with words of its own beside it, in a sentence, which 2.5.8 leaves out. */
      const inRunningText = (el: Element) => el.tagName === 'A' && Array.from(el.parentElement?.childNodes ?? [])
        .some((node) => node !== el && node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')
      /** How tall the pressable area is: the box, or the layer before it when that layer reaches past the box. */
      const pressable = (el: Element) => {
        const box = el.getBoundingClientRect().height
        const layer = getComputedStyle(el, '::before')
        if (layer.position !== 'absolute' || layer.content === 'none') return box
        return Math.max(box, box - (parseFloat(layer.top) || 0) - (parseFloat(layer.bottom) || 0))
      }
      const kept = els.filter((el) => !inRunningText(el) && el.getBoundingClientRect().height > 0)
      return { count: kept.length, short: kept.filter((el) => pressable(el) < 44).map((el) => el.getAttribute('aria-label') ?? el.textContent) }
    })
    // The banner's link, Me and the children, the Help mark, the edit button, Find a tournament, the two events and Pay now and Withdraw at least.
    expect(measured.count).toBeGreaterThanOrEqual(9)
    expect(measured.short).toEqual([])

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}`))).toEqual([])
    expect(visit.signInCalls).toEqual([])
  })
})
