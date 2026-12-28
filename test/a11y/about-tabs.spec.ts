// test/a11y/about-tabs.spec.ts
//
// WS14: the About page's tabs and the bylaws reader on the a11y-on build
// (newAbout on). The tab on screen says so with aria-current at both widths,
// each tab has "Last updated" and exactly one main landmark, the old
// governance addresses redirect to their tab, and on a phone the bylaws
// contents open as a sheet holding the change log and the contents.
import { expect, openDrawn, test } from './support'

const ON = 'a11y-on'
const TABS = [
  { route: '/about', name: 'About' },
  { route: '/about/board', name: 'Board and regions' },
  { route: '/about/bylaws', name: 'Bylaws and rules' },
  { route: '/about/minutes', name: 'Minutes' },
  { route: '/about/champions', name: 'State champions' },
] as const

test.use({ reducedMotion: 'reduce' })

for (const width of [1280, 390]) {
  for (const tab of TABS) {
    test(`${tab.route} at ${width}: current tab, last updated, one main`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== ON, 'newAbout is on in the a11y-on build only')
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, tab.route, [page.getByRole('navigation', { name: 'About' })])
      await expect(page.getByRole('navigation', { name: 'About' }).locator('[aria-current="page"]')).toHaveText(tab.name)
      await expect(page.getByText(/^Last updated/).first()).toBeVisible()
      await expect(page.locator('main')).toHaveCount(1)
    })
  }
}

test('the old governance addresses open their tab', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'newAbout is on in the a11y-on build only')
  for (const [from, to] of [['/governance/board', '/about/board'], ['/governance/minutes', '/about/minutes'], ['/governance/bylaws', '/about/bylaws']] as const) {
    await page.goto(from)
    await expect(page).toHaveURL(new RegExp(`${to}$`))
  }
})

test('on a phone the bylaws contents open as a sheet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'newAbout is on in the a11y-on build only')
  await page.setViewportSize({ width: 390, height: 844 })
  // The seed records no amendment, so one is answered here for the change log to hold.
  await page.route('**/api/governance/documents?category=amendments', (route) => route.fulfill({
    json: { documents: [{ id: 'fx-doc-amendment', category: 'amendments', title: 'Fixture amendment', content: '<p>Made up.</p>', doc_date: '2026-01-15', year: 2026, created_at: '2026-01-15 00:00:00' }] },
  }))
  await openDrawn(page, '/about/bylaws', [page.getByRole('button', { name: 'Contents' })])
  await page.getByRole('button', { name: 'Contents' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: 'Change log' })).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'Tournament rules' })).toBeVisible()
})

test('with no amendment recorded the contents sheet leaves the change log out', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'newAbout is on in the a11y-on build only')
  await page.setViewportSize({ width: 390, height: 844 })
  await openDrawn(page, '/about/bylaws', [page.getByRole('button', { name: 'Contents' })])
  await page.getByRole('button', { name: 'Contents' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('link', { name: 'Tournament rules' })).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'Change log' })).toHaveCount(0)
  await expect(sheet.getByRole('heading', { name: 'Change log' })).toHaveCount(0)
})
