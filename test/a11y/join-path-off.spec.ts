// test/a11y/join-path-off.spec.ts
//
// With joinPath off, as the a11y-on and a11y-off builds draw it (src/lib/features.ts turns it off in every accessibility
// build that does not name it), the site is as it was: on those two builds (test/a11y/global-setup.ts),
// signed out, the Membership page's Join and Log in to renew lead where they always have, no link leads into /join or
// /renew, and neither address draws the path.
import { expect, openDrawn, test } from './support'

const PROJECTS = ['a11y-on', 'a11y-off']

test('with joinPath off the Membership page links to sign-up and Log in, and /join and /renew draw no path', async ({ page, external }, testInfo) => {
  test.skip(!PROJECTS.includes(testInfo.project.name), 'joinPath is off on these two builds only')
  await openDrawn(page, '/membership', [page.getByRole('heading', { level: 1 }).first()])
  expect(await page.locator('a[href^="/join"], a[href^="/renew"]').count(), 'links into the path').toBe(0)
  expect(await page.locator('main a[href="/register"]').count(), 'Join links to sign-up').toBeGreaterThan(0)

  for (const route of ['/join?tier=senior', '/renew?tier=family']) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1, name: /^(Join as Senior|Which membership\?|Renew your membership)$/ })).toHaveCount(0)
    await expect(page.getByLabel('First name')).toHaveCount(0)
  }
  expect(external, 'requests to other hosts').toEqual([])
})
