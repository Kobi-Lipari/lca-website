// test/a11y/give-membership-on.spec.ts
//
// Membership with newMembership on and membershipChooser on, read on the a11y-membership build alone (the a11y-on build's switches,
// newMembership and joinPath; test/a11y/global-setup.ts), 320 to 1920 pixels wide, in light and in dark, signed out:
//
// - /membership is one group of four memberships with Adult chosen, the prices and names those the price list and the join path give,
//   no button on any of them, and one gold button that names the choice and its price and follows it into the first question of the
//   join form; the page has that one gold button and no more
// - the page, /give and /give/thanks do not scroll sideways, and every control is 44 pixels each way
// - /give draws the Other box at once, with no blank band between the amounts and the button, the button does not move when Other is
//   chosen, and the last line of "Most help isn't money" is one run of text
// - starting a gift from the page reaches no payment service: with the checkout request answered by the test, the page says so in words
//   and stays where it is
// - Donate in the footer and in the header's About menu is a link to /give
// Reads only; nothing is paid and no outside service is reached.
import { MEMBERSHIP_TIER_PRICES as PRICES } from '../../domain/membership/tiers'
import { expect, openDrawn, test } from './support'
import { NEW_NAMES, onlyNew, siteFooter, siteHeader } from './chrome'
import { goldButtons } from './public-pages'

const PROJECT = 'a11y-membership'
const WIDTHS = [320, 360, 390, 640, 1024, 1280, 1920]
const TIERS = [
  { id: 'adult', name: 'Adult' },
  { id: 'scholastic', name: 'Scholastic' },
  { id: 'senior', name: 'Senior' },
  { id: 'family', name: 'Family' },
] as const

const sideways = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)

/** Controls and links in the page's main under 44 pixels each way. A radio is read through its label. */
async function smallTargets(page: import('@playwright/test').Page): Promise<string[]> {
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

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })

    test(`/membership: one group of four, one gold button that follows the choice, no sideways scroll, 44 pixel targets, at 320 to 1920`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== PROJECT, 'newMembership is on in the a11y-membership build only')
      test.setTimeout(120_000)
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, '/membership', [page.getByRole('heading', { level: 1 })])
        await page.evaluate(() => document.fonts.ready)
        const at = `${width} wide`
        await expect(page.getByRole('heading', { level: 1 }), at).toHaveText('Join 300+ Louisiana chess players')
        const radios = page.locator('input[name="membership-tier"]')
        await expect(radios, `${at}: four memberships in one group`).toHaveCount(4)
        await expect(page.locator('input[name="membership-tier"][value="adult"]'), `${at}: Adult is chosen to start`).toBeChecked()
        for (const tier of TIERS) {
          const row = page.getByTestId(`tier-${tier.id}`)
          await expect(row, `${at}: ${tier.name}'s price`).toContainText(`$${PRICES[tier.id]}`)
          await expect(row.getByRole('link'), `${at}: no link on ${tier.name}`).toHaveCount(0)
          await expect(row.getByRole('button'), `${at}: no button on ${tier.name}`).toHaveCount(0)
        }
        expect(await goldButtons(page), `${at}: gold buttons`).toEqual([`Join as Adult, $${PRICES.adult}`])
        // The button follows the choice, in its words, its price and where it goes.
        for (const tier of TIERS) {
          await page.getByTestId(`tier-${tier.id}`).click()
          const join = page.getByRole('link', { name: /^Join as / })
          await expect(join, `${at}: the button for ${tier.name}`).toHaveText(`Join as ${tier.name}, $${PRICES[tier.id]}`)
          await expect(join).toHaveAttribute('href', `/join?tier=${tier.id}&step=about`)
        }
        expect(await goldButtons(page), `${at}: still one gold button`).toHaveLength(1)
        await expect(page.getByText('Prices are per year and are what you pay. There are no fees on top.'), at).toBeVisible()
        expect(await sideways(page), `${at}: sideways scroll`).toBe(false)
        expect(await smallTargets(page), `${at}: targets under 44 pixels`).toEqual([])
      }
    })

    test(`/membership: the button opens the first question of the join form for the tier chosen`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== PROJECT, 'newMembership is on in the a11y-membership build only')
      await page.setViewportSize({ width: 390, height: 900 })
      await openDrawn(page, '/membership', [page.getByRole('heading', { level: 1 })])
      await page.getByTestId('tier-senior').click()
      await page.getByRole('link', { name: /^Join as / }).click()
      await expect(page).toHaveURL(/\/join\?tier=senior&step=about$/)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      // Renewal: the page's own link goes to the renewal path, which sends a visitor who is not signed in to Log in.
      await page.goBack()
      await page.getByRole('link', { name: 'Renew' }).last().click()
      await expect(page).toHaveURL(/\/renew|\/login/)
    })

    test(`/give: the Other box is there at once, no blank band, the button stays put, and the gift starts no payment`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== PROJECT, 'newMembership is on in the a11y-membership build only')
      test.setTimeout(120_000)
      await page.route('**/api/donations/checkout', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'The payment service is not set up in this test.' }) }))
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, '/give', [page.getByRole('heading', { level: 1 })])
        const at = `${width} wide`
        const other = page.getByLabel('Other amount, in dollars')
        await expect(other, `${at}: the Other box is drawn before Other is chosen`).toBeVisible()
        const gaps = await page.evaluate(() => {
          const amounts = [...document.querySelectorAll<HTMLElement>('main form fieldset label')]
          const lastAmount = Math.max(...amounts.map((l) => l.getBoundingClientRect().bottom))
          const otherLabel = document.querySelector<HTMLElement>('main form label[for]')!
          const button = [...document.querySelectorAll<HTMLElement>('main form button[type="submit"]')][0]
          const box = document.querySelector<HTMLInputElement>('main form input[type="text"]')!
          return { amountsToOther: otherLabel.getBoundingClientRect().top - lastAmount, boxToButton: button.getBoundingClientRect().top - box.getBoundingClientRect().bottom }
        })
        // A margin and a line of words, never a held blank band (112 pixels was held before).
        expect(gaps.amountsToOther, `${at}: between the amounts and the Other box`).toBeLessThan(40)
        expect(gaps.boxToButton, `${at}: between the Other box and the button`).toBeLessThan(48)
        const button = page.getByRole('button', { name: /^Continue to Stripe/ })
        const before = (await button.boundingBox())!.y
        await page.locator('label', { hasText: /^Other$/ }).click()
        expect(Math.abs((await button.boundingBox())!.y - before), `${at}: choosing Other moved the button`).toBeLessThan(1)
        await other.fill('15')
        expect(Math.abs((await button.boundingBox())!.y - before), `${at}: typing moved the button`).toBeLessThan(1)
        await expect(button).toHaveText('Continue to Stripe · $15')
        // "Most help isn't money": the volunteer line is one run of text, so its words and address wrap together.
        const volunteer = page.locator('li', { hasText: 'Volunteer at a scholastic event' })
        await expect(volunteer.locator(':scope > span')).toHaveCount(1)
        expect(await sideways(page), `${at}: sideways scroll`).toBe(false)
        expect(await smallTargets(page), `${at}: targets under 44 pixels`).toEqual([])
      }
      // The gift is started, the answer is the test's, and the page says so in words and stays on /give.
      await page.setViewportSize({ width: 390, height: 900 })
      await openDrawn(page, '/give', [page.getByRole('heading', { level: 1 })])
      await page.getByRole('button', { name: /^Continue to Stripe/ }).click()
      await expect(page.getByRole('alert')).toContainText('The payment service is not set up in this test.')
      await expect(page).toHaveURL(/\/give$/)
    })

    test(`/give/thanks does not scroll sideways at 320 and 1920 and its targets are 44 pixels`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== PROJECT, 'newMembership is on in the a11y-membership build only')
      for (const width of [320, 1920]) {
        await page.setViewportSize({ width, height: 900 })
        await openDrawn(page, '/give/thanks', [page.getByRole('heading', { level: 1 })])
        expect(await sideways(page), `${width} wide`).toBe(false)
        expect(await smallTargets(page), `${width} wide`).toEqual([])
      }
    })
  })
}

test('Donate in the footer and in the About menu is a link to /give, and /donate leads there', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== PROJECT, 'newMembership is on in the a11y-membership build only')
  // The a11y-membership build draws the chrome of the a11y-on build (its switches and two more).
  onlyNew(testInfo, 'header', [1280], 'the About menu is the new header\'s More menu', 'a11y-on')
  await page.setViewportSize({ width: 1280, height: 900 })
  await openDrawn(page, '/membership', [page.getByRole('heading', { level: 1 })])
  const footerDonate = siteFooter(page).getByRole('link', { name: 'Donate' }).first()
  await expect(footerDonate).toHaveAttribute('href', '/give')
  await siteHeader(page).getByRole('button', { name: NEW_NAMES.about }).click()
  await expect(page.locator('[data-slot="about-menu"], [role="menu"]').getByRole('link', { name: 'Donate' }).first()).toHaveAttribute('href', '/give')
  await page.goto('/donate')
  await expect(page).toHaveURL(/\/give$/)
})
