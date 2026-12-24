// test/a11y/contact-refused.spec.ts
//
// The Contact page (/contact) when a message cannot be taken, at 390 by 844 and 1280 by 800:
// - a message longer than the server takes is said under its field and in the summary, with how long it is, before
//   anything is sent, and the keyboard goes to the field;
// - a refusal the server makes in words (too many messages from one place) is shown in those words above the Send
//   button, read out as an alert, and not as a lost connection;
// - axe finds nothing in main in either state, and nothing scrolls sideways.
// The page's one request is answered in the browser, so no ticket is opened and no mail is sent. Every name and
// address is made up.
import type { Page } from '@playwright/test'
import { axeFindings } from './sweep'
import { expect, test } from './support'

const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }] as const
const TOO_MANY = 'Too many messages from here. Try again in an hour.'

/** The legacy look's own text colours are held by baseline.json, not by this spec. */
const legacySkips = (projectName: string) => (projectName === 'a11y-off' ? ['color-contrast'] : [])

async function fill(page: Page, message: string) {
  await page.getByLabel('Name', { exact: true }).fill('Pat Example')
  await page.getByLabel('Email', { exact: true }).fill('pat@example.org')
  await page.getByLabel('Subject', { exact: true }).fill('A made-up question')
  await page.getByLabel('Message', { exact: true }).fill(message)
}

for (const size of SIZES) {
  test(`a message that is too long is said under its field before anything is sent, at ${size.width}`, async ({ page }, testInfo) => {
    let sent = 0
    await page.route('**/api/contact', (route) => { sent += 1; return route.fulfill({ status: 500, json: { error: 'Not in this test' } }) })
    await page.setViewportSize(size)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/contact')
    await fill(page, 'x'.repeat(10_012))
    await page.getByRole('button', { name: 'Send message' }).click()
    const words = 'Keep the message to 10,000 characters or fewer. It has 10,012.'
    await expect(page.locator('#body-error')).toHaveText(words)
    await expect(page.locator('[data-slot="error-summary"]')).toContainText(words)
    await expect(page.getByLabel('Message', { exact: true })).toBeFocused()
    expect(sent).toBe(0)
    expect(await axeFindings(page, [], legacySkips(testInfo.project.name))).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test(`a refusal from the server is shown in the server's words, at ${size.width}`, async ({ page }, testInfo) => {
    await page.route('**/api/contact', (route) => route.fulfill({ status: 429, json: { error: TOO_MANY } }))
    await page.setViewportSize(size)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/contact')
    await fill(page, 'A made-up message.')
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: TOO_MANY })).toBeVisible()
    await expect(page.getByText('Check your connection and try again.')).toHaveCount(0)
    // What was typed is still there, so it can be sent again later.
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('A made-up message.')
    expect(await axeFindings(page, [], legacySkips(testInfo.project.name))).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
