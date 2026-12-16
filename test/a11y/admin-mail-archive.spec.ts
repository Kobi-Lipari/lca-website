// test/a11y/admin-mail-archive.spec.ts
//
// Admin's Mail archive page (mailArchive), read in the browser on the fixtures at /__fixtures/admin-mail-archive (sixty made-up
// messages) and /__fixtures/admin-mail-archive-empty, which draw the page with its requests answered in the browser, filters
// and paging included, so nothing reaches the server. Every name, address and word is made up. The server's checks (who may
// read, the switch, the audit rows, the filters in SQL) have their own tests (test/integration/mail-archive.test.ts).
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the list, a message open, the empty state and a filtered
//   list with no match, at 1280 and 390 pixels, in light and in dark
// - every button, link, field and summary on the page is at least 44 pixels high, and nothing scrolls sideways
// - the Forwarding addresses section: axe, 44 pixels and no sideways scroll as an editor, while changing one, with the remove
//   question open, as the Treasurer (who only sees it) and with none; adding, changing and removing one; mistakes said in words
//   before anything is sent; the keyboard, the focus after a change and after a remove
// - the filters narrow the list and say how many match; Clear filters brings it all back; Enter in a field searches
// - the list shows 25 messages to a page, and the keyboard turns the page
// - a message opens from its link, shows its headers and its text, names its attachments, and Back returns to the same list
// - a message's text is only ever text: markup in it is shown as the characters it is made of and nothing runs
// - the keyboard reaches the fields, the list's links and the download button, and shows where it is
// - Download original (.eml) saves a file named for the message
// Set MAIL_ARCHIVE_SHOTS to a folder to also write the review pictures there (the last test).
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 900 }, { width: 390, height: 900 }] as const
const SCHEMES = ['light', 'dark'] as const
const ROOT = '[data-slot="mail-archive"]'

async function open(page: Page, size: { width: number; height: number }, scheme: 'light' | 'dark', where = '/__fixtures/admin-mail-archive') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize(size)
  await page.goto(where)
  await expect(page.getByRole('heading', { level: 1, name: 'Mail archive' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('status').filter({ hasText: /message|No messages|No mail/ }).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function axe(page: Page): Promise<unknown[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

/** Controls on the page under 44 pixels high (a disabled button is still a target). */
async function small(page: Page) {
  return page.evaluate((root) => Array.from(document.querySelector(root)!.querySelectorAll<HTMLElement>('button, a[href], input, textarea, summary, select, [role="region"][tabindex]'))
    .map((el) => ({ text: (el.getAttribute('aria-label') ?? el.textContent ?? el.id).trim().slice(0, 40), height: Math.round(el.getBoundingClientRect().height) }))
    .filter((t) => t.height < 44), ROOT)
}

const noSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

test.describe('the Mail archive page', () => {
  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: axe on the list, a message, a list with no match and the empty archive, 44 pixel targets`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
      await expect(page.getByRole('list', { name: 'Messages, newest first' }).getByRole('listitem')).toHaveCount(25)
      const list = await axe(page)
      await testInfo.attach(`axe-list-${size.width}-${scheme}.json`, { body: JSON.stringify(list, null, 2), contentType: 'application/json' })
      expect(list).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await noSideways(page)).toBe(true)

      await page.getByRole('list', { name: 'Messages, newest first' }).getByRole('link').nth(1).click()
      await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
      await expect(page.getByText('receipt.pdf (47 KB)')).toBeVisible()
      const open1 = await axe(page)
      await testInfo.attach(`axe-message-${size.width}-${scheme}.json`, { body: JSON.stringify(open1, null, 2), contentType: 'application/json' })
      expect(open1).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await noSideways(page)).toBe(true)

      await page.getByRole('link', { name: 'Back to the list' }).click()
      await page.getByLabel('Words in the subject or the first lines').fill('zebra')
      await page.getByRole('button', { name: 'Search' }).click()
      await expect(page.getByText('No messages match.')).toBeVisible()
      await expect(page.getByText('No message matches these filters.')).toBeVisible()
      const none = await axe(page)
      await testInfo.attach(`axe-nomatch-${size.width}-${scheme}.json`, { body: JSON.stringify(none, null, 2), contentType: 'application/json' })
      expect(none).toEqual([])
      expect(await small(page)).toEqual([])

      await open(page, size, scheme, '/__fixtures/admin-mail-archive-empty')
      await expect(page.getByText('No mail has been kept yet.')).toBeVisible()
      const empty = await axe(page)
      await testInfo.attach(`axe-empty-${size.width}-${scheme}.json`, { body: JSON.stringify(empty, null, 2), contentType: 'application/json' })
      expect(empty).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await noSideways(page)).toBe(true)
    })
  }

  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: the forwarding addresses, as an editor, while changing one, with the remove question open, and as the Treasurer: axe, 44 pixels`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      const section = page.getByRole('region', { name: 'Forwarding addresses' })
      await expect(section.getByRole('listitem')).toHaveCount(2)
      await expect(section.getByText('Every message is also passed on to the shared inbox')).toBeVisible()
      await expect(section.getByText('verified destination address in Cloudflare Email Routing')).toBeVisible()
      const idle = await axe(page)
      await testInfo.attach(`axe-forwarding-${size.width}-${scheme}.json`, { body: JSON.stringify(idle, null, 2), contentType: 'application/json' })
      expect(idle).toEqual([])
      expect(await small(page)).toEqual([])

      await section.getByRole('button', { name: 'Change treasurer@louisianachess.org' }).click()
      await expect(section.getByLabel(/^People it is passed on to/)).toBeFocused()
      await expect(section.getByLabel('Address (the part before the @)')).toHaveAttribute('readonly', '')
      expect(await axe(page)).toEqual([])
      expect(await small(page)).toEqual([])

      await section.getByRole('button', { name: 'Remove president@louisianachess.org' }).click()
      await expect(page.getByRole('dialog', { name: 'Remove the row for president@louisianachess.org?' })).toBeVisible()
      const asking = await axe(page)
      await testInfo.attach(`axe-forwarding-remove-${size.width}-${scheme}.json`, { body: JSON.stringify(asking, null, 2), contentType: 'application/json' })
      expect(asking).toEqual([])
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(section.getByRole('button', { name: 'Remove president@louisianachess.org' })).toBeFocused()
      expect(await noSideways(page)).toBe(true)

      await open(page, size, scheme, '/__fixtures/admin-mail-archive-reader')
      const reader = page.getByRole('region', { name: 'Forwarding addresses' })
      await expect(reader.getByText('Only an LCA admin or the President can change these.')).toBeVisible()
      await expect(reader.getByRole('button')).toHaveCount(0)
      await expect(reader.getByRole('textbox')).toHaveCount(0)
      await expect(reader.getByRole('listitem')).toHaveCount(2)
      const asReader = await axe(page)
      await testInfo.attach(`axe-forwarding-reader-${size.width}-${scheme}.json`, { body: JSON.stringify(asReader, null, 2), contentType: 'application/json' })
      expect(asReader).toEqual([])
      expect(await small(page)).toEqual([])

      await open(page, size, scheme, '/__fixtures/admin-mail-archive-empty')
      await expect(page.getByRole('region', { name: 'Forwarding addresses' }).getByText('No address has a row yet')).toBeVisible()
      expect(await axe(page)).toEqual([])
      expect(await small(page)).toEqual([])
    })
  }

  test('adds an address with two people, shows it in the list, and says it is saved', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const section = page.getByRole('region', { name: 'Forwarding addresses' })
    await section.getByLabel('Address (the part before the @)').fill('Tournaments')
    await section.getByLabel(/^People it is passed on to/).fill('One.Person@sample.test.lca\ntwo@sample.test.lca')
    await section.getByRole('button', { name: 'Save address' }).click()
    await expect(section.getByRole('status')).toHaveText('tournaments@louisianachess.org is saved. It takes effect for the next message.')
    await expect(section.getByRole('listitem')).toHaveCount(3)
    await expect(section.getByText('tournaments@louisianachess.org', { exact: true })).toBeVisible()
    await expect(section.getByText('Also passed on to one.person@sample.test.lca, two@sample.test.lca')).toBeVisible()
    await expect(section.getByLabel('Address (the part before the @)')).toHaveValue('')
  })

  test('says in words what is wrong before anything is sent: the name, no one, a person that is no address, an LCA address, too many', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const section = page.getByRole('region', { name: 'Forwarding addresses' })
    const name = section.getByLabel('Address (the part before the @)')
    const people = section.getByLabel(/^People it is passed on to/)
    const save = section.getByRole('button', { name: 'Save address' })
    await name.fill('bad name')
    await people.fill('a@sample.test.lca')
    await save.click()
    await expect(section.getByRole('alert')).toContainText('Write the part before the @ of an @louisianachess.org address')
    await name.fill('info')
    await people.fill('')
    await save.click()
    await expect(section.getByRole('alert')).toContainText('at least one person')
    await people.fill('not an address')
    await save.click()
    await expect(section.getByRole('alert')).toContainText('is not an email address')
    await people.fill('loop@louisianachess.org')
    await save.click()
    await expect(section.getByRole('alert')).toContainText('would come straight back here')
    await people.fill('a@sample.test.lca b@sample.test.lca c@sample.test.lca d@sample.test.lca e@sample.test.lca f@sample.test.lca')
    await save.click()
    await expect(section.getByRole('alert')).toContainText('at most 5')
    await expect(section.getByRole('listitem')).toHaveCount(2)
    expect(await axe(page)).toEqual([])
  })

  test('changes an address (its name stays), then removes one after asking, and the keyboard goes to the heading', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const section = page.getByRole('region', { name: 'Forwarding addresses' })
    await section.getByRole('button', { name: 'Change president@louisianachess.org' }).focus()
    await page.keyboard.press('Enter')
    const people = section.getByLabel(/^People it is passed on to/)
    await expect(people).toBeFocused()
    await expect(people).toHaveValue('president.holder@sample.test.lca')
    await people.fill('new.holder@sample.test.lca')
    await section.getByRole('button', { name: 'Save changes' }).click()
    await expect(section.getByText('Also passed on to new.holder@sample.test.lca')).toBeVisible()
    await expect(section.getByRole('listitem')).toHaveCount(2)

    await section.getByRole('button', { name: 'Remove treasurer@louisianachess.org' }).click()
    const dialog = page.getByRole('dialog', { name: 'Remove the row for treasurer@louisianachess.org?' })
    await expect(dialog.getByText('Mail sent to it will go to the shared inbox alone')).toBeVisible()
    await dialog.getByRole('button', { name: 'Remove the row' }).click()
    await expect(section.getByRole('status')).toContainText('The row for treasurer@louisianachess.org is removed. Its mail now goes to the shared inbox alone.')
    await expect(section.getByRole('listitem')).toHaveCount(1)
    await expect(section.getByRole('heading', { level: 2, name: 'Forwarding addresses' })).toBeFocused()
  })

  test('Cancel in the change form puts the form back to adding, and the keyboard reaches Change, Remove, the fields and Save in order', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const section = page.getByRole('region', { name: 'Forwarding addresses' })
    await section.getByRole('button', { name: 'Change president@louisianachess.org' }).click()
    await expect(section.getByRole('heading', { level: 3, name: 'Change president@louisianachess.org' })).toBeVisible()
    await section.getByRole('button', { name: 'Cancel' }).click()
    await expect(section.getByRole('heading', { level: 3, name: 'Add an address' })).toBeVisible()
    await section.getByRole('button', { name: 'Change president@louisianachess.org' }).focus()
    await page.keyboard.press('Tab')
    await expect(section.getByRole('button', { name: 'Remove president@louisianachess.org' })).toBeFocused()
    expect(await page.evaluate(() => { const s = getComputedStyle(document.activeElement as HTMLElement); return `${s.boxShadow} ${s.outlineStyle}` })).not.toMatch(/^none none$/)
    await section.getByLabel('Address (the part before the @)').focus()
    await page.keyboard.press('Tab')
    await expect(section.getByLabel(/^People it is passed on to/)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(section.getByRole('button', { name: 'Save address' })).toBeFocused()
  })

  test('the filters narrow the list and say how many match, Clear filters brings it back, and Enter in a field searches', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByLabel('Sent to this address').fill('president@')
    await page.getByLabel('Sent to this address').press('Enter')
    await expect(page.getByText('15 messages, page 1 of 1.')).toBeVisible()
    await expect(page).toHaveURL(/address=president%40/)
    await page.getByLabel('From (name or address)').fill('riley')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByRole('status').filter({ hasText: /messages?, page 1 of 1\./ })).toBeVisible()
    for (const item of await page.getByRole('list', { name: 'Messages, newest first' }).getByRole('listitem').all()) {
      await expect(item).toContainText('Riley Sample')
      await expect(item).toContainText('president@louisianachess.org')
    }
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await expect(page.getByLabel('Sent to this address')).toHaveValue('')
    await expect(page).not.toHaveURL(/address=/)
  })

  test('the day range filters by day, and the words filter reads the subject and the first lines', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByLabel('From this day').fill('2026-12-14')
    await page.getByLabel('Until this day').fill('2026-12-15')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByText('6 messages, page 1 of 1.')).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await page.getByLabel('Words in the subject or the first lines').fill('PARKING')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByText('10 messages, page 1 of 1.')).toBeVisible()
  })

  test('shows 25 messages to a page and the keyboard turns the page', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const items = page.getByRole('list', { name: 'Messages, newest first' }).getByRole('listitem')
    await expect(items).toHaveCount(25)
    await expect(page.getByRole('button', { name: 'Previous page' })).toHaveAttribute('aria-disabled', 'true')
    const next = page.getByRole('button', { name: 'Next page' })
    await next.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('60 messages, page 2 of 3.')).toBeVisible()
    await expect(items).toHaveCount(25)
    await expect(next).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.getByText('60 messages, page 3 of 3.')).toBeVisible()
    await expect(items).toHaveCount(10)
    await expect(next).toHaveAttribute('aria-disabled', 'true')
    await expect(next).toBeFocused()
    await expect(page).toHaveURL(/page=3/)
    await page.getByRole('button', { name: 'Previous page' }).click()
    await expect(page.getByText('60 messages, page 2 of 3.')).toBeVisible()
  })

  test('a message opens from its link with its headers and text, and Back returns to the same filtered page', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByLabel('Sent to this address').fill('info@')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByText('15 messages, page 1 of 1.')).toBeVisible()
    await page.getByRole('list', { name: 'Messages, newest first' }).getByRole('link').first().click()
    await expect(page).toHaveURL(/message=a+1/)
    await expect(page).toHaveURL(/address=info%40/)
    const header = page.locator(ROOT).getByRole('term')
    await expect(header.filter({ hasText: /^From$/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Message text' })).toContainText('Is there still room in the under 1200 section')
    await expect(page.getByText('This message has attachments')).toHaveCount(0)
    await page.getByRole('link', { name: 'Back to the list' }).click()
    await expect(page.getByText('15 messages, page 1 of 1.')).toBeVisible()
    await expect(page.getByLabel('Sent to this address')).toHaveValue('info@')
  })

  test('a message with attachments names them and says they are only in the original file', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto('/__fixtures/admin-mail-archive?message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2')
    await expect(page.getByText(/This message has attachments: receipt\.pdf \(47 KB\), a-very-long-file-name/)).toBeVisible()
    await expect(page.getByText(/They are only in the original file/)).toBeVisible()
    await expect(page.getByRole('link', { name: /receipt\.pdf/ })).toHaveCount(0)
  })

  test('says so when a message has no original file: no download, and only the saved summary', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto('/__fixtures/admin-mail-archive?message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa22')
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Download original (.eml)' })).toHaveCount(0)
    await expect(page.getByText('There is no original file to download.')).toBeVisible()
    await expect(page.getByText(/only the saved summary is shown/)).toBeVisible()
    expect(await axe(page)).toEqual([])
  })

  test('draws a message text as text only: markup in it is shown as characters, and nothing runs', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto('/__fixtures/admin-mail-archive?message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa6')
    const text = page.getByRole('region', { name: 'Message text' })
    await expect(text).toContainText('<b>not bold</b>')
    await expect(text).toContainText('<script>window.__mailArchiveRan = true</script>')
    expect(await text.locator('b, script, img, a, style, iframe').count()).toBe(0)
    expect(await page.evaluate(() => (window as unknown as { __mailArchiveRan?: boolean }).__mailArchiveRan)).toBeUndefined()
  })

  test('the keyboard reaches the fields, the list and the download, and shows where it is', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByLabel('Sent to this address').focus()
    const ring = async () => page.evaluate(() => { const el = document.activeElement as HTMLElement; const s = getComputedStyle(el); return `${s.boxShadow} ${s.outlineStyle} ${s.outlineWidth}` })
    expect(await ring()).not.toMatch(/^none none 0px$/)
    for (const label of ['From (name or address)', 'Words in the subject or the first lines']) {
      await page.keyboard.press('Tab')
      await expect(page.getByLabel(label)).toBeFocused()
    }
    // A day field is several stops (month, day, year and the calendar button), so Tab until the next control is reached.
    const reach = async (target: ReturnType<Page['getByLabel']>) => {
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab')
        if (await target.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))) return
      }
      throw new Error('the keyboard did not reach the control')
    }
    await reach(page.getByLabel('From this day'))
    await reach(page.getByLabel('Until this day'))
    const search = page.getByRole('button', { name: 'Search' })
    for (let i = 0; i < 8 && !(await search.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(search).toBeFocused()
    expect(await ring()).not.toMatch(/^none none 0px$/)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Clear filters' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('list', { name: 'Messages, newest first' }).getByRole('link').first()).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('link', { name: 'Back to the list' })).toBeVisible()
    await page.getByRole('region', { name: 'Message text' }).focus()
    await expect(page.getByRole('region', { name: 'Message text' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Download original (.eml)' })).toBeFocused()
  })

  test('Download original (.eml) saves a file named for the message', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByRole('list', { name: 'Messages, newest first' }).getByRole('link').first().click()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download original (.eml)' }).click()])
    expect(download.suggestedFilename()).toBe('lca-mail-aaaaaaaaaaaa.eml')
  })

  test('says the second step is needed when the server asks for it', async ({ page }) => {
    await page.setViewportSize(SIZES[0])
    await page.goto('/__fixtures/admin-mail-archive-mfa')
    await expect(page.getByRole('alert').filter({ hasText: 'Two-factor sign-in is needed to read the mail archive.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Set it up in your account security settings' })).toHaveAttribute('href', '/account/security')
    expect(await axe(page)).toEqual([])
  })

  test('pictures for review (only when MAIL_ARCHIVE_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.MAIL_ARCHIVE_SHOTS
    test.skip(!dir, 'set MAIL_ARCHIVE_SHOTS to a folder to write the pictures')
    for (const size of SIZES) {
      const name = (what: string) => `${dir}/mail-archive-${size.width}-light-${what}.png`
      await open(page, size, 'light')
      await page.screenshot({ path: name('list'), fullPage: true })
      await page.getByRole('region', { name: 'Forwarding addresses' }).screenshot({ path: name('forwarding') })
      await page.getByRole('region', { name: 'Forwarding addresses' }).getByRole('button', { name: 'Change treasurer@louisianachess.org' }).click()
      await page.getByRole('region', { name: 'Forwarding addresses' }).screenshot({ path: name('forwarding-change') })
      await page.getByRole('region', { name: 'Forwarding addresses' }).getByRole('button', { name: 'Cancel' }).click()
      await page.getByRole('region', { name: 'Forwarding addresses' }).getByRole('button', { name: 'Remove president@louisianachess.org' }).click()
      await page.screenshot({ path: name('forwarding-remove') })
      await page.keyboard.press('Escape')
      await page.getByLabel('Sent to this address').fill('treasurer@')
      await page.getByLabel('From this day').fill('2026-12-01')
      await page.getByRole('button', { name: 'Search' }).click()
      await expect(page.getByRole('status').filter({ hasText: /messages?, page 1 of 1\./ })).toBeVisible()
      await page.screenshot({ path: name('filters'), fullPage: true })
      await page.goto('/__fixtures/admin-mail-archive?message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2')
      await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
      await page.screenshot({ path: name('message'), fullPage: true })
      await open(page, size, 'light', '/__fixtures/admin-mail-archive-empty')
      await page.screenshot({ path: name('empty'), fullPage: true })
      await open(page, size, 'light', '/__fixtures/admin-mail-archive-reader')
      await page.getByRole('region', { name: 'Forwarding addresses' }).screenshot({ path: name('forwarding-reader') })
    }
  })
})
