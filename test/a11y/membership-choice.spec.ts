// test/a11y/membership-choice.spec.ts
//
// The Membership page's tier choice for a signed-in member (decision 115),
// in both test builds, at 375 pixels wide and at 1280, light and dark. The
// active member of test/unit/fixtures/navPersonas.ts holds Senior, so the
// choice starts on Senior and the box to tick is drawn. Axe finds nothing at
// WCAG 2.2 AA; the box is at least 24 pixels and its panel, which toggles it
// anywhere it is tapped, at least 44 tall; the checkout button is at least 44
// tall, full width on a phone, and waits until the box is ticked; the page
// does not scroll sideways. On a phone a pick of Scholastic draws the panel
// in view under the card, without moving the page or taking the focus.
// Every answer comes from the browser; nothing reaches a database.
import AxeBuilder from '@axe-core/playwright'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

for (const width of [375, 1280]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the tier choice at ${width} pixels, ${scheme}: clean under axe, a 24 pixel box in a panel at least 44 tall, and a checkout button at least 44 tall that waits for the tick`, async ({ page, external, baseURL }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: scheme })
      const visit = await signInAs(page, navPersona('active-member'), baseURL!)
      await page.goto('/membership')
      await waitForMemberAnswers(visit)

      const group = page.getByRole('group', { name: 'Choose your membership' })
      await expect(group.getByRole('radio', { name: /^LCA Senior Membership / })).toBeChecked({ timeout: 15_000 })
      const box = group.getByRole('checkbox', { name: 'Only for ages 65 and up. That is me.' })
      const button = page.getByRole('button', { name: /^Renew as Senior, \$\d+ a year$/ })
      await expect(box).not.toBeChecked()
      // It can be pressed while it waits, and says what it is waiting for; a press goes to the box.
      await expect(button).toBeEnabled()
      await expect(button).toHaveAccessibleDescription('Tick the box above to continue.')
      await button.click()
      await expect(box).toBeFocused()
      await expect(box).not.toBeChecked()

      const boxSize = (await box.boundingBox())!
      expect(boxSize.width).toBeGreaterThanOrEqual(24)
      expect(boxSize.height).toBeGreaterThanOrEqual(24)
      const panel = box.locator('xpath=ancestor::label[1]')
      expect((await panel.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      const buttonSize = (await button.boundingBox())!
      expect(buttonSize.height).toBeGreaterThanOrEqual(44)
      if (width < 640) {
        const groupSize = (await group.boundingBox())!
        expect(Math.round(buttonSize.width)).toBe(Math.round(groupSize.width))
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}`))).toEqual([])

      // A tap at the panel's far end, away from the box and its words, ticks the box and lets the button go.
      const at = (await panel.boundingBox())!
      await panel.click({ position: { x: at.width - 8, y: at.height / 2 } })
      await expect(box).toBeChecked()
      await expect(button).toHaveAccessibleDescription('')
      expect(visit.signInCalls).toEqual([])
      expect(external).toEqual([])
    })
  }
}

test('on a phone, a pick of Scholastic draws the panel in view under its card, without moving the page or taking the focus', async ({ page, external, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const visit = await signInAs(page, navPersona('active-member'), baseURL!)
  await page.goto('/membership')
  await waitForMemberAnswers(visit)
  const group = page.getByRole('group', { name: 'Choose your membership' })
  const scholastic = group.getByRole('radio', { name: /^LCA Scholastic Membership / })
  await expect(group.getByRole('radio', { name: /^LCA Senior Membership / })).toBeChecked({ timeout: 15_000 })
  await scholastic.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => window.scrollY)
  await scholastic.click()
  const box = group.getByRole('checkbox', { name: 'Only for someone under 18 and a student in kindergarten through grade 12. That is me.' })
  await expect(box).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  await expect(scholastic).toBeFocused()
  const card = (await scholastic.locator('xpath=ancestor::div[1]').boundingBox())!
  const panel = (await box.locator('xpath=ancestor::label[1]').boundingBox())!
  expect(panel.y).toBeGreaterThan(card.y + card.height - 1)
  expect(panel.y + panel.height).toBeLessThanOrEqual(740)
  expect(external).toEqual([])
})
