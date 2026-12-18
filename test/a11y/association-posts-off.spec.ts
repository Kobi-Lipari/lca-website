// test/a11y/association-posts-off.spec.ts
//
// The News page and a post's own address with the orgNews switch off, as the site ships it: read on the a11y-off build, which
// holds the switch off and runs from the tree's functions/ with ORG_NEWS_ON off. The builds that show the association's own
// posts (a11y-on, a11y-news and a11y-seal) hold orgNews on and run from a copy of functions/ with it set; their specs are
// the on path. Here:
//
// - /news is the association's social feed alone: no "LCA announcements", none of the seeded association posts, and no
//   heading with nothing under it;
// - the association's posts are not in the public list, and a post's own address answers 404 with the site's Page not found;
// A Facebook post given a page of its own keeps its page with the switch off; test/integration/org-news-off.test.ts holds that.
// Reads only. The Facebook answer is the two made-up posts of test/a11y/support.ts; the seeded rows are the shared seed's.
import type { TestInfo } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const offBuildOnly = (testInfo: TestInfo) => test.skip(testInfo.project.name !== 'a11y-off', 'the switch is held off on the a11y-off build alone')

test('/news is the social feed alone, with no association post and no empty heading', async ({ page }, testInfo) => {
  offBuildOnly(testInfo)
  await openDrawn(page, '/news', [page.getByRole('heading', { level: 1, name: 'News' }), page.locator('main').getByText(/A made-up post for tests: club night moves to Thursday this week, 7:00 PM/).first()])
  const main = page.locator('main')
  await expect(page.getByRole('heading', { name: 'Latest from Facebook' })).toBeVisible()
  await expect(main.getByText('LCA announcements')).toHaveCount(0)
  await expect(main.getByText('Fixture notice: the annual meeting moves online')).toHaveCount(0)
  await expect(main.getByText('Fixture Summer Championship recap')).toHaveCount(0)
  // Every heading under the page's own has something after it.
  for (const heading of await page.locator('main h2').all()) {
    const next = await heading.evaluate((el) => (el.nextElementSibling?.textContent ?? '').trim().length)
    expect(next, await heading.innerText()).toBeGreaterThan(0)
  }
})

test('the association\'s own posts are not in the public list, and a post\'s address is a missing page', async ({ page, request }, testInfo) => {
  offBuildOnly(testInfo)
  const { posts } = (await (await request.get('/api/posts?limit=50')).json()) as { posts: Array<{ slug: string }> }
  expect(posts.map((p) => p.slug)).not.toContain('fixture-pinned-notice')
  expect((await request.get('/api/posts/fixture-pinned-notice')).status()).toBe(404)

  const response = await page.goto('/news/fixture-pinned-notice')
  expect(response?.status(), 'the address answers 404').toBe(404)
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await expect(page.getByText('Fixture notice: the annual meeting moves online')).toHaveCount(0)
})
