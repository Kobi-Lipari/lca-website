// test/a11y/registration-dialog.spec.ts
//
// The registration confirmation on an event page, in a real browser, signed
// in as a made-up active member (the planted session of
// test/a11y/signedIn.ts), at 390 by 844, on every build:
// - Register now opens a dialog: role dialog, aria-modal, named by its title
//   and described by the event's name;
// - the focus moves into it, and Tab and Shift+Tab keep it inside;
// - Escape closes it, and the focus goes back to Register now; so does Cancel;
// - after a confirmed entry, the focus goes to the box that says the entry
//   was sent, since Register now is gone by then;
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in it;
// - no script error and no request to another host.
// The event and the entry are answered in the browser, so nothing reaches the
// local server's database.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona, type NavPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const EVENT = 'fx-t-open'
const EVENT_NAME = 'Fixture Fall Open'

/** The active member, with a USCF ID, since the event is rated. */
function memberWithUscfId(): NavPersona {
  const person = navPersona('active-member')
  if (!person.answers) throw new Error('the active member has no answers')
  const withId = { ...person.answers.me.member, uscf_id: '12345678' }
  return {
    ...person,
    answers: {
      ...person.answers,
      synced: { ...person.answers.synced, member: withId },
      me: { ...person.answers.me, member: withId },
    },
  }
}

/** Answers the event (with no entry of the member's) and the entry in the browser; counts the entries sent. */
async function standIn(page: Page, origin: string): Promise<string[]> {
  const sent: string[] = []
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT}`, async (route) => {
    // The local server reads the event as a visitor would; the planted session means nothing to it.
    const headers = route.request().headers()
    delete headers.authorization
    const answer = await (await route.fetch({ url: `${origin}/api/tournaments/${EVENT}`, headers })).json() as Record<string, unknown>
    return route.fulfill({ status: 200, json: { ...answer, myRegistration: null } })
  })
  await page.route((url) => url.pathname === '/api/registrations', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    sent.push(route.request().postData() ?? '')
    return route.fulfill({
      status: 201,
      json: {
        registration: { id: 'reg-example', tournament_id: EVENT, section: 'Open', payment_status: 'pending' },
        paymentUrl: null,
        message: 'Registration received.',
      },
    })
  })
  return sent
}

const dialogOf = (page: Page) => page.getByRole('dialog')

// A confirmed entry makes the page read the event again, and that read can still be in the stand-in's route.fetch
// when the test ends; the route then throws "Test ended" into whichever test the worker runs next. Taking the routes
// down at the end, with the reads in flight left to fail quietly, keeps each test's routes to itself.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

async function axeFindings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).include('[data-slot="registration-dialog"]').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

async function openEvent(page: Page, baseURL: string) {
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await signInAs(page, memberWithUscfId(), baseURL)
  await page.goto(`/tournaments/${EVENT}`)
  await waitForMemberAnswers(visit)
  await page.getByLabel('Section', { exact: true }).selectOption('Open')
  const opener = page.getByRole('button', { name: 'Register now' })
  await expect(opener).toBeVisible({ timeout: 15_000 })
  return opener
}

test('the registration dialog: named, modal, focus kept inside, Escape and Cancel close it and the focus goes back, nothing for axe', async ({ page, external, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const sent = await standIn(page, new URL(baseURL!).origin)
  const opener = await openEvent(page, baseURL!)

  await opener.click()
  const dialog = dialogOf(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('aria-modal', 'true')
  await expect(dialog).toHaveAccessibleName('Confirm registration')
  await expect(dialog).toHaveAccessibleDescription(`Registering for ${EVENT_NAME}.`)
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)

  expect(await axeFindings(page)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    expect(await dialog.evaluate((el) => el.contains(document.activeElement)), `the focus left the dialog after ${key}`).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()

  await opener.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()

  await opener.click()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()

  expect(sent).toEqual([])
  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('after a confirmed entry the dialog closes and the focus goes to the box that says it was sent', async ({ page, external, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const sent = await standIn(page, new URL(baseURL!).origin)
  const opener = await openEvent(page, baseURL!)

  await opener.click()
  const dialog = dialogOf(page)
  await expect(dialog).toBeVisible()
  // On an event with a fee the button names it (payAfterEntry). The answer here carries no payment address, so the
  // page stays and the box is shown.
  await dialog.getByRole('button', { name: /^Register and pay \$\d+$/ }).click()
  await expect(dialog).toHaveCount(0)
  expect(sent).toHaveLength(1)
  const box = page.getByText('Registration submitted').locator('xpath=ancestor::div[@tabindex="-1"][1]')
  await expect(box).toBeFocused()

  expect(errors).toEqual([])
  expect(external).toEqual([])
})
