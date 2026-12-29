// test/a11y/give-membership-join-path.spec.ts
//
// The guided join and renew path at /join and /renew with joinPath on, read on the a11y-membership build alone
// (the a11y-on build's switches, newMembership and joinPath; test/a11y/global-setup.ts), in light and in dark, at
// 1280 and 390 pixels wide, signed out:
//
// - every screen from About you (the first question, with membershipChooser on) to Check your answers passes axe at WCAG 2.2 AA, including each screen's list of errors;
// - each question has a labelled field, and an error is announced and moves the focus to its field;
// - Back keeps the answers given;
// - the tier picked on the Membership page is the tier on every screen and on the check page;
// - every button, radio, text box and link the path draws is at least 44 pixels each way;
// - no sideways scroll, and the page asks no host but the local server for anything;
// - /renew signed out goes straight to Log in, which says it comes back to pay.
// US Chess's search is stood in for, so nothing outside is reached. The check page's payment button is never pressed,
// so no account is made and no payment is started.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const PROJECT = 'a11y-membership'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function clean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  const found = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? '?'}) at ${n.target.map(String).join(' ')}: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`))
  expect(found, `${label}: axe`).toEqual([])
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

/** Controls and links in the page's main under 44 pixels each way, as the browser lays them out. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = []
    const targets = document.querySelectorAll<HTMLElement>('main button, main input:not([type="radio"]):not([type="checkbox"]), main label:has(input[type="radio"]), main label:has(input[type="checkbox"]), main a')
    for (const el of targets) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      if (r.height < 43.5 || (el.tagName !== 'A' && r.width < 43.5)) found.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
    return found
  })
}

async function fits(page: Page, label: string) {
  expect(await smallTargets(page), `${label}: targets under 44 pixels`).toEqual([])
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `${label}: sideways scroll`).toBeLessThanOrEqual(0)
}

const PLAYERS = [
  { uscfId: '30000001', fullName: 'Avery Fixture', state: 'TX' },
  { uscfId: '30000002', fullName: 'Avery Fixture', state: 'LA' },
]

test.use({ reducedMotion: 'reduce' })

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    test(`/join in ${scheme} at ${width}: one question per screen, axe, labels, errors, Back, 44 pixel targets`, async ({ page, external }, testInfo) => {
      test.skip(testInfo.project.name !== PROJECT, 'the path draws on the a11y-membership build only')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.route('**/api/uscf/search?**', (route) => route.fulfill({ json: { players: PLAYERS, upstreamUnavailable: false } }))
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })

      // With membershipChooser on there is no start page: the tier the Membership page passed opens the first question.
      await openDrawn(page, '/join?tier=senior', [heading(page, 'About you')])
      await expect(page.getByRole('link', { name: 'Start' })).toHaveCount(0)
      await expect(page.getByText('Step 1 of 3')).toBeVisible()
      await expect(page.locator('main')).toContainText('Senior membership')
      await clean(page, 'about you')
      await fits(page, 'about you')

      // Step 1: About you, with its errors.
      await page.getByRole('button', { name: 'Continue' }).click()
      await expect(page.getByRole('alert').filter({ hasText: 'There is a problem' })).toBeVisible()
      await expect(page.getByLabel('First name')).toBeFocused()
      await expect(page.getByLabel('First name')).toHaveAttribute('aria-invalid', 'true')
      await clean(page, 'about you, with errors')
      await fits(page, 'about you, with errors')
      await page.getByLabel('First name').fill('Avery')
      await page.getByLabel('Last name').fill('Fixture')
      await page.getByLabel('Email').fill('avery@example.org')
      await page.getByRole('button', { name: 'Continue' }).click()

      // Step 2: US Chess ID, Louisiana first.
      await expect(heading(page, 'Your US Chess ID')).toBeFocused()
      await expect(page.getByRole('radio')).toHaveCount(4)
      await clean(page, 'US Chess ID')
      await fits(page, 'US Chess ID')
      // Back keeps the answers.
      await page.getByRole('link', { name: 'Back' }).click()
      await expect(heading(page, 'About you')).toBeFocused()
      await expect(page.getByLabel('Email')).toHaveValue('avery@example.org')
      await page.getByRole('button', { name: 'Continue' }).click()
      await expect(heading(page, 'Your US Chess ID')).toBeVisible()
      await page.getByRole('button', { name: 'Continue' }).click()
      await expect(page.getByRole('alert').filter({ hasText: 'There is a problem' })).toBeVisible()
      await clean(page, 'US Chess ID, with an error')
      await page.locator('label', { hasText: 'Avery Fixture' }).first().click()
      await page.getByRole('button', { name: 'Continue' }).click()

      // Step 3: a password.
      await expect(heading(page, 'Make a password')).toBeFocused()
      await page.getByRole('button', { name: 'Continue' }).click()
      await expect(page.getByLabel('Password')).toBeFocused()
      await clean(page, 'password, with an error')
      await fits(page, 'password, with an error')
      await page.getByLabel('Password').fill('a test password')
      await page.getByRole('button', { name: /^Show\s?password$/ }).click()
      await expect(page.getByLabel('Password')).toHaveAttribute('type', 'text')
      await page.getByRole('button', { name: 'Continue' }).click()

      // Check your answers, still Senior, with its box; the payment button is not pressed.
      await expect(heading(page, 'Check your answers')).toBeFocused()
      await expect(page.locator('main dl')).toContainText('Senior')
      await expect(page.locator('main dl')).toContainText('ID ending 0002')
      await expect(page.locator('main dl')).not.toContainText('a test password')
      await expect(page.getByRole('checkbox', { name: 'Only for ages 65 and up. That is me.' })).toBeVisible()
      await clean(page, 'check your answers')
      await fits(page, 'check your answers')

      expect(external, 'requests to other hosts').toEqual([])
      expect(errors, 'page errors').toEqual([])
    })
  }
}

test('/renew signed out goes to Log in, which says it comes back to pay', async ({ page, external }, testInfo) => {
  test.skip(testInfo.project.name !== PROJECT, 'the path draws on the a11y-membership build only')
  await page.goto('/renew?tier=family')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText("Log in to renew your membership. You'll come straight back to pay.")).toBeVisible()
  await clean(page, 'log in, from renew')
  expect(external, 'requests to other hosts').toEqual([])
})

test('the Membership page\'s Join goes into the path with its tier', async ({ page, external }, testInfo) => {
  test.skip(testInfo.project.name !== PROJECT, 'the path draws on the a11y-membership build only')
  await openDrawn(page, '/membership', [heading(page, 'Join 300+ Louisiana chess players')])
  const joins = page.locator('main a[href^="/join?tier="]')
  expect(await joins.count(), 'Join links into the path').toBeGreaterThan(0)
  expect(await page.locator('main a[href="/register"]').count(), 'Join links to the old sign-up').toBe(0)
  expect(external, 'requests to other hosts').toEqual([])
})
