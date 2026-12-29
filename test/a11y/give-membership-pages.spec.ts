// test/a11y/give-membership-pages.spec.ts
//
// The new Membership page and the Give pages with newMembership on (WS12), read on the a11y-membership build alone
// (the a11y-on build's switches and newMembership; test/a11y/global-setup.ts), in light and in dark, at 1280 and 390
// pixels wide, signed out:
//
// - /membership, /give and /give/thanks pass axe at WCAG 2.2 AA, first drawn and after the page is used (the
//   household questions answered, the Other amount chosen with a bad and then a good amount);
// - every button, radio, select, text box and summary the page draws is at least 44 pixels each way;
// - no sideways scroll;
// - the page does not move as it settles (the layout shift API reads under 0.1), and choosing Other on /give moves
//   nothing below the form's fields;
// - the page asks no host but the local server for anything.
// Reads only; no payment is started, so no outside service is reached.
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

/** Controls under 44 pixels each way, as the browser lays them out. A radio hidden for a label that is the target is read through its label. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = []
    const targets = document.querySelectorAll<HTMLElement>('main button, main select, main input:not([type="radio"]):not([type="checkbox"]), main summary, main label:has(input[type="radio"]), main label:has(input[type="checkbox"]), main a[data-slot="button"]')
    for (const el of targets) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      if (r.width < 43.5 || r.height < 43.5) found.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
    return found
  })
}

const PAGES = [
  { route: '/membership', name: 'Join 300+ Louisiana chess players', words: 'What you get' },
  { route: '/give', name: 'Donate to Louisiana chess', words: 'Most help isn’t money' },
  { route: '/give/thanks', name: 'Thank you', words: 'Back to Membership' },
] as const

test.use({ reducedMotion: 'reduce' })

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    for (const p of PAGES) {
      test(`${p.route} in ${scheme} at ${width}: axe, 44 pixel targets, no sideways scroll, no shift, nothing outside`, async ({ page, external }, testInfo) => {
        test.skip(testInfo.project.name !== PROJECT, 'the new pages draw on the a11y-membership build only')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.addInitScript(() => {
          const w = window as unknown as { __cls: number }
          w.__cls = 0
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              const s = e as unknown as { value: number; hadRecentInput: boolean }
              if (!s.hadRecentInput) w.__cls += s.value
            }
          }).observe({ type: 'layout-shift', buffered: true })
        })
        await page.emulateMedia({ colorScheme: scheme })
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, p.route, [heading(page, p.name), page.locator('main').getByText(p.words).first()])
        await clean(page, 'first draw')

        if (p.route === '/membership') {
          await page.locator('summary', { hasText: 'Not sure? Answer two questions' }).click()
          await page.getByLabel('Me and my children').check()
          await page.getByLabel('How many children?').selectOption('5')
          await expect(page.getByRole('status').first()).toContainText('each extra child is a $5 Scholastic membership')
          // With the questions mid-screen, as they are read: axe counts a radio half under the sticky header as a 10 pixel target.
          await page.getByRole('status').first().evaluate((el) => el.scrollIntoView({ block: 'center' }))
          await clean(page, 'the household questions answered')

          // "Am I a member?": the server's one answer is stood in for, so no mail is sent and nothing outside is reached.
          await page.route('**/api/membership/status-email', (route) => route.fulfill({ json: { message: 'If that address belongs to a member, we have emailed the answer to it.' } }))
          const send = page.getByRole('button', { name: 'Email me the answer' })
          // Measured from the top of the page, so a scroll the click made is not read as a move.
          const top = () => page.locator('#am-i-a-member-heading').evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
          const before = await top()
          await page.getByLabel('Email address').fill('someone@example.org')
          await send.click()
          await expect(page.getByText('If that address belongs to a member, we have emailed the answer to it.').last()).toBeVisible()
          await clean(page, 'the lookup answered')
          expect(Math.abs((await top()) - before), 'the answer moved the lookup').toBeLessThan(1)
        }

        if (p.route === '/give') {
          const button = page.getByRole('button', { name: /^Continue to Stripe/ })
          const before = (await button.boundingBox())!.y
          // The radio is drawn inside its label, as a person reaches it: the label is what is tapped.
          await page.locator('label', { hasText: /^Other$/ }).click()
          await expect(button).toBeDisabled()
          await clean(page, 'Other chosen, blank')
          await page.getByLabel('Other amount, in dollars').fill('0')
          await expect(page.getByText('$1 or more').first()).toBeVisible()
          await clean(page, 'Other amount too small')
          await page.getByLabel('Other amount, in dollars').fill('15')
          await expect(button).toBeEnabled()
          await clean(page, 'Other amount good')
          const after = (await button.boundingBox())!.y
          expect(Math.abs(after - before), 'choosing Other moved the button').toBeLessThan(1)
        }

        expect(await smallTargets(page), 'targets under 44 pixels').toEqual([])
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, 'sideways scroll').toBeLessThanOrEqual(0)
        const cls = await page.evaluate(() => new Promise<number>((r) => setTimeout(() => r((window as unknown as { __cls: number }).__cls), 600)))
        await testInfo.attach('layout-shift.json', { body: JSON.stringify({ cls }), contentType: 'application/json' })
        expect(cls, 'layout shift').toBeLessThan(0.1)
        expect(external, 'requests to other hosts').toEqual([])
        expect(errors, 'page errors').toEqual([])
      })
    }
  }
}
