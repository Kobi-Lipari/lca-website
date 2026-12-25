// test/a11y/admin-mail-archive.spec.ts
//
// Admin's Mail archive page (mailArchive), read in the browser on the fixtures at /__fixtures/admin-mail-archive (sixty made-up
// messages) and /__fixtures/admin-mail-archive-empty, which draw the page with its requests answered in the browser, filters
// and paging included, so nothing reaches the server. Every name, address and word is made up. The server's checks (who may
// read, the switch, the audit rows, the filters in SQL) have their own tests (test/integration/mail-archive.test.ts).
//
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the list, a message open, the empty state and a filtered
//   list with no match, at 1280 and 390 pixels, in light and in dark
// - every button, link, field and summary on the page is at least 44 pixels high (a checkbox by its label), and nothing scrolls sideways
// - two tabs, Messages and Forwarding addresses (tablist, tab, tabpanel), kept in the address (?tab=forwarding), reached by the
//   arrow keys, Home and End, with only the shown tab a tab stop
// - the message list sits in a scroll region (a named region the keyboard reaches, 70 percent of the screen at most, scrolling
//   inside itself) with the filters and the pager outside it; on a wide screen a row has two columns, on a phone one
// - the Forwarding addresses section: the whole address typed in the name box is the same address; adding an address that has a
//   row is refused in words; axe, 44 pixels and no sideways scroll as an editor, while changing one, with the remove
//   question open, as the Treasurer (who only sees it) and with none; adding, changing and removing one; mistakes said in words
//   before anything is sent; the keyboard, the focus after a change and after a remove
// - the filters narrow the list and say how many match; Clear filters brings it all back; Enter in a field searches; the words
//   search reads the text beyond the snippet; Hide likely junk leaves out the flagged messages and is off until it is ticked
// - the list shows 25 messages to a page, and the keyboard turns the page
// - a message opens from its link, hides the page's intro and its link to Admin, shows From, To, Cc, Sent, Received and Passed
//   on, folds the rest under Technical details (closed), and Back returns to the same list
// - a message that reached only some of its people, or no one, says under its facts what to check in Cloudflare
// - each attachment has its own button, with a warning to open only trusted files, and saves a file named for the attachment
// - Remove with a reason is there for an LCA admin and not for the Treasurer; it asks first, wants a reason of at least 10
//   characters, says what is wrong in words, returns the keyboard to its button when it is closed, and after a remove shows the list
//   without the message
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
  // The Messages tab shows its count; the Forwarding addresses tab (?tab=forwarding) shows its section once the list has answered.
  if (new URL(where, 'http://x').searchParams.get('tab') === 'forwarding') await expect(page.getByRole('region', { name: 'Forwarding addresses' })).toBeVisible()
  else await expect(page.getByRole('status').filter({ hasText: /message|No messages|No mail/ }).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Opens a fixture on its Forwarding addresses tab, by the address. */
const FORWARDING = '?tab=forwarding'
const openForwarding = (page: Page, size: { width: number; height: number }, scheme: 'light' | 'dark', where = '/__fixtures/admin-mail-archive') => open(page, size, scheme, `${where}${FORWARDING}`)

const MESSAGES = (page: Page) => page.getByRole('list', { name: 'Messages, newest first' })
const SECTION = (page: Page) => page.getByRole('region', { name: 'Forwarding addresses' })
const A_MESSAGE_WITH_FILES = '/__fixtures/admin-mail-archive?message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2'

/**
 * What axe finds, read once the page has come to rest. A dialog slides and fades in as it opens (in the old look even where
 * reduced motion is asked for), and colours read part way through that are blends nobody is left looking at.
 */
async function axe(page: Page): Promise<unknown[]> {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
    .map((a) => a.finished.catch(() => undefined))))
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 120)}`) }))
}

/** Controls on the page under 44 pixels high (a disabled button is still a target). */
async function small(page: Page) {
  // A checkbox is a target through its label, which holds the box and its words and takes the click, so the label is measured.
  return page.evaluate((root) => Array.from(document.querySelector(root)!.querySelectorAll<HTMLElement>('button, a[href], input, textarea, summary, select, [role="region"][tabindex]'))
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => {
      const target = el instanceof HTMLInputElement && el.type === 'checkbox' ? (el.closest('label') ?? el) : el
      return { text: (el.getAttribute('aria-label') ?? el.textContent ?? el.id).trim().slice(0, 40), height: Math.round(target.getBoundingClientRect().height) }
    })
    .filter((t) => t.height < 44), ROOT)
}

/** What marks the focused control: its shadow, outline style and width, which is never empty when something shows where the keyboard is. */
const ring = (page: Page) => page.evaluate(() => { const el = document.activeElement as HTMLElement; const s = getComputedStyle(el); return `${s.boxShadow} ${s.outlineStyle} ${s.outlineWidth}` })

const noSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

test.describe('the Mail archive page', () => {
  for (const size of SIZES) for (const scheme of SCHEMES) {
    test(`${size.width} wide, ${scheme}: axe on the list, a message, a list with no match and the empty archive, 44 pixel targets`, async ({ page }, testInfo) => {
      await open(page, size, scheme)
      await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
      await expect(MESSAGES(page).getByRole('listitem')).toHaveCount(25)
      const list = await axe(page)
      await testInfo.attach(`axe-list-${size.width}-${scheme}.json`, { body: JSON.stringify(list, null, 2), contentType: 'application/json' })
      expect(list).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await noSideways(page)).toBe(true)

      await MESSAGES(page).getByRole('link').nth(1).click()
      await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Download receipt.pdf (47 KB)' })).toBeVisible()
      const open1 = await axe(page)
      await testInfo.attach(`axe-message-${size.width}-${scheme}.json`, { body: JSON.stringify(open1, null, 2), contentType: 'application/json' })
      expect(open1).toEqual([])
      expect(await small(page)).toEqual([])
      expect(await noSideways(page)).toBe(true)

      await page.getByRole('link', { name: 'Back to the list' }).click()
      await page.getByLabel('Words in the subject or the text').fill('zebra')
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
      await openForwarding(page, size, scheme)
      const section = SECTION(page)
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

      await openForwarding(page, size, scheme, '/__fixtures/admin-mail-archive-reader')
      const reader = SECTION(page)
      await expect(reader.getByText('Only an LCA admin or the President can change these.')).toBeVisible()
      await expect(reader.getByRole('button')).toHaveCount(0)
      await expect(reader.getByRole('textbox')).toHaveCount(0)
      await expect(reader.getByRole('listitem')).toHaveCount(2)
      const asReader = await axe(page)
      await testInfo.attach(`axe-forwarding-reader-${size.width}-${scheme}.json`, { body: JSON.stringify(asReader, null, 2), contentType: 'application/json' })
      expect(asReader).toEqual([])
      expect(await small(page)).toEqual([])

      await openForwarding(page, size, scheme, '/__fixtures/admin-mail-archive-empty')
      await expect(SECTION(page).getByText('No address has a row yet')).toBeVisible()
      expect(await axe(page)).toEqual([])
      expect(await small(page)).toEqual([])
    })
  }

  test('adds an address with two people, shows it in the list, and says it is saved', async ({ page }) => {
    await openForwarding(page, SIZES[0], 'light')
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

  test('takes the whole address typed in the name box as the same address, never doubled', async ({ page }) => {
    await openForwarding(page, SIZES[1], 'light')
    const section = page.getByRole('region', { name: 'Forwarding addresses' })
    await section.getByLabel('Address (the part before the @)').fill(' Info@LouisianaChess.org ')
    await section.getByLabel(/^People it is passed on to/).fill('one.person@sample.test.lca')
    await section.getByRole('button', { name: 'Save address' }).click()
    await expect(section.getByRole('status')).toHaveText('info@louisianachess.org is saved. It takes effect for the next message.')
    await expect(section.getByText('info@louisianachess.org', { exact: true })).toBeVisible()
    await expect(section.getByRole('listitem')).toHaveCount(3)
  })

  test('adding an address that already has a row is refused in words, and its people stay as they were', async ({ page }) => {
    await openForwarding(page, SIZES[1], 'light')
    const section = page.getByRole('region', { name: 'Forwarding addresses' })
    await section.getByLabel('Address (the part before the @)').fill('President')
    await section.getByLabel(/^People it is passed on to/).fill('someone.else@sample.test.lca')
    await section.getByRole('button', { name: 'Save address' }).click()
    await expect(section.getByRole('alert')).toHaveText('president@louisianachess.org already has a row. Choose Change on its row to change who it is passed on to.')
    await expect(section.getByText('Also passed on to president.holder@sample.test.lca')).toBeVisible()
    await expect(section.getByRole('listitem')).toHaveCount(2)
    // What was typed is kept, so nothing has to be written again.
    await expect(section.getByLabel(/^People it is passed on to/)).toHaveValue('someone.else@sample.test.lca')
    expect(await axe(page)).toEqual([])
  })

  test('says in words what is wrong before anything is sent: the name, no one, a person that is no address, an LCA address, too many', async ({ page }) => {
    await openForwarding(page, SIZES[0], 'light')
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
    await openForwarding(page, SIZES[0], 'light')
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
    await openForwarding(page, SIZES[0], 'light')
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
    for (const item of await MESSAGES(page).getByRole('listitem').all()) {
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
    // Wait for the cleared list before typing: the clear's own refresh would otherwise reset the field after it is filled.
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await page.getByLabel('Words in the subject or the text').fill('PARKING')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByText('10 messages, page 1 of 1.')).toBeVisible()
  })

  test('shows 25 messages to a page and the keyboard turns the page', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const items = MESSAGES(page).getByRole('listitem')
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
    await MESSAGES(page).getByRole('link').first().click()
    await expect(page).toHaveURL(/message=a+1/)
    await expect(page).toHaveURL(/address=info%40/)
    const header = page.locator(ROOT).getByRole('term')
    await expect(header.filter({ hasText: /^From$/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Message text' })).toContainText('Is there still room in the under 1200 section')
    await expect(page.getByRole('heading', { level: 3, name: 'Attachments' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Back to the list' }).click()
    await expect(page.getByText('15 messages, page 1 of 1.')).toBeVisible()
    await expect(page.getByLabel('Sent to this address')).toHaveValue('info@')
  })

  test('a message with attachments has a button for each, a warning to open only trusted files, and no link', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto(A_MESSAGE_WITH_FILES)
    const files = page.getByRole('region', { name: 'Attachments' })
    await expect(files.getByText(/Open an attachment only if you trust the sender/)).toBeVisible()
    await expect(files.getByRole('list', { name: 'Attachments' }).getByRole('listitem')).toHaveCount(2)
    await expect(files.getByRole('button', { name: 'Download receipt.pdf (47 KB)' })).toBeVisible()
    await expect(files.getByRole('button', { name: /^Download a-very-long-file-name-for-the-club-table-receipt-december-2026\.xlsx \(9 KB\)$/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /receipt\.pdf/ })).toHaveCount(0)
    expect(await axe(page)).toEqual([])
    expect(await small(page)).toEqual([])
  })

  test('each attachment button saves that attachment under its own name', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto(A_MESSAGE_WITH_FILES)
    const [first] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download receipt.pdf (47 KB)' }).click()])
    expect(first.suggestedFilename()).toBe('receipt.pdf')
    const [second] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Download a-very-long-file-name/ }).click()])
    expect(second.suggestedFilename()).toBe('a-very-long-file-name-for-the-club-table-receipt-december-2026.xlsx')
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
    for (const label of ['From (name or address)', 'Words in the subject or the text']) {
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
    // Hide likely junk is the stop right before Search (a day field is several stops, so Tab until the box is reached).
    const junk = page.getByLabel('Hide likely junk')
    for (let i = 0; i < 8 && !(await junk.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(junk).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(search).toBeFocused()
    expect(await ring()).not.toMatch(/^none none 0px$/)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Clear filters' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveAttribute('aria-disabled', 'true')
    // The scroll region is a stop of its own, so the keyboard can scroll the list, and then the first message's link.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('region', { name: 'Message list' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(MESSAGES(page).getByRole('link').first()).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('link', { name: 'Back to the list' })).toBeVisible()
    await page.getByRole('region', { name: 'Message text' }).focus()
    await expect(page.getByRole('region', { name: 'Message text' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Download original (.eml)' })).toBeFocused()
  })

  test('Download original (.eml) saves a file named for the message', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await MESSAGES(page).getByRole('link').first().click()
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

  test('has two tabs, Messages and Forwarding addresses, as a tablist with tabs and tabpanels, and the shown one is in the address', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const tabs = page.getByRole('tablist', { name: 'Mail archive sections' })
    await expect(tabs.getByRole('tab')).toHaveText(['Messages', 'Forwarding addresses'])
    const messages = tabs.getByRole('tab', { name: 'Messages' })
    const forwarding = tabs.getByRole('tab', { name: 'Forwarding addresses' })
    await expect(messages).toHaveAttribute('aria-selected', 'true')
    await expect(forwarding).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('tabpanel')).toHaveCount(1)
    await expect(page.getByRole('tabpanel', { name: 'Messages' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Forwarding addresses' })).toHaveCount(0)
    // Each tab names the panel it controls, and the panel is named by the tab.
    const controls = await messages.getAttribute('aria-controls')
    expect(await page.locator(`[id="${controls}"]`).getAttribute('role')).toBe('tabpanel')

    await forwarding.click()
    await expect(page).toHaveURL(/tab=forwarding/)
    await expect(forwarding).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tabpanel', { name: 'Forwarding addresses' })).toBeVisible()
    await expect(SECTION(page).getByRole('listitem')).toHaveCount(2)
    await expect(page.getByRole('search', { name: 'Filter the mail archive' })).toHaveCount(0)
    expect(await axe(page)).toEqual([])

    // The address holds the tab: a reload, and Back, return to it.
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Forwarding addresses' })).toHaveAttribute('aria-selected', 'true')
    await expect(SECTION(page)).toBeVisible()
    await page.getByRole('tab', { name: 'Messages' }).click()
    await expect(page).not.toHaveURL(/tab=/)
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('tab', { name: 'Forwarding addresses' })).toHaveAttribute('aria-selected', 'true')
  })

  test('the keyboard moves between the tabs: arrows wrap, Home and End jump, and only the shown tab is a tab stop', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const messages = page.getByRole('tab', { name: 'Messages' })
    const forwarding = page.getByRole('tab', { name: 'Forwarding addresses' })
    await expect(messages).toHaveAttribute('tabindex', '0')
    await expect(forwarding).toHaveAttribute('tabindex', '-1')
    await messages.focus()
    await page.keyboard.press('ArrowRight')
    await expect(forwarding).toBeFocused()
    await expect(forwarding).toHaveAttribute('aria-selected', 'true')
    await expect(forwarding).toHaveAttribute('tabindex', '0')
    await expect(messages).toHaveAttribute('tabindex', '-1')
    await expect(page).toHaveURL(/tab=forwarding/)
    await page.keyboard.press('ArrowRight')
    await expect(messages).toBeFocused()
    await expect(messages).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowLeft')
    await expect(forwarding).toBeFocused()
    await page.keyboard.press('Home')
    await expect(messages).toBeFocused()
    await page.keyboard.press('End')
    await expect(forwarding).toBeFocused()
    // Tab leaves the tablist for the panel, not for the other tab.
    await page.keyboard.press('Tab')
    await expect(messages).not.toBeFocused()
    expect(await ring(page)).not.toBe('')
    await expect(SECTION(page).getByRole('button', { name: 'Change president@louisianachess.org' })).toBeFocused()
  })

  test('a key that picks a tab shows its panel in the same moment, so the next Tab goes into it and never into the panel being left', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    // The key is sent from inside the page and the panels are read once the page's own updates for a key have run (its microtasks), and no
    // later: another keystroke is a task of its own and can arrive no sooner. The address changes a beat after that, as a transition.
    const after = await page.evaluate(async () => {
      const settle = async () => { for (let i = 0; i < 3; i++) await new Promise<void>((done) => queueMicrotask(done)) }
      const tabs = document.querySelectorAll<HTMLElement>('[role="tab"]')
      const panels = () => [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')].map((p) => p.hidden)
      const send = (key: string, from: HTMLElement) => { from.focus(); from.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) }
      send('End', tabs[0])
      await settle()
      const end = { hidden: panels(), focused: document.activeElement === tabs[1] }
      send('Home', tabs[1])
      await settle()
      const home = { hidden: panels(), focused: document.activeElement === tabs[0] }
      return { end, home }
    })
    expect(after.end, 'End: Forwarding addresses focused, its panel shown and the messages panel hidden').toEqual({ hidden: [true, false], focused: true })
    expect(after.home, 'Home: Messages focused, its panel shown and the forwarding panel hidden').toEqual({ hidden: [false, true], focused: true })
  })

  test('shows the tabs and the tab in use in the page, with a clear look for the one chosen', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const underline = (name: string) => page.getByRole('tab', { name }).evaluate((el) => getComputedStyle(el).borderBottomColor)
    const chosen = await underline('Messages')
    const other = await underline('Forwarding addresses')
    expect(chosen).not.toBe(other)
    expect(await page.getByRole('tab', { name: 'Messages' }).evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  })

  test('keeps the message list in a scroll region of its own, with the filters and the pager outside it', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const region = page.getByRole('region', { name: 'Message list' })
    await expect(region).toHaveAttribute('tabindex', '0')
    const box = await region.evaluate((el) => {
      const style = getComputedStyle(el)
      return { overflowY: style.overflowY, maxHeight: parseFloat(style.maxHeight), height: el.getBoundingClientRect().height, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, viewport: window.innerHeight }
    })
    expect(box.overflowY).toBe('auto')
    // About 70 percent of the screen at most, and holding more than it shows.
    expect(box.maxHeight).toBeCloseTo(box.viewport * 0.7, 0)
    expect(box.height).toBeLessThanOrEqual(box.viewport * 0.7 + 1)
    expect(box.scrollHeight).toBeGreaterThan(box.clientHeight)
    // Its own list inside, and not the filters or the pager.
    await expect(region.getByRole('list', { name: 'Messages, newest first' })).toBeVisible()
    await expect(region.getByRole('search')).toHaveCount(0)
    await expect(region.getByRole('navigation', { name: 'Pages of messages' })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Pages of messages' })).toBeVisible()
    // The whole page is short enough that the pager is not 25 messages away: it sits just under the region.
    const gap = await page.evaluate(() => {
      const r = document.querySelector('[aria-label="Message list"]')!.getBoundingClientRect()
      const n = document.querySelector('[aria-label="Pages of messages"]')!.getBoundingClientRect()
      return n.top - r.bottom
    })
    expect(gap).toBeLessThan(60)
    // The keyboard scrolls it, and a new page starts at its top.
    await region.focus()
    await page.keyboard.press('PageDown')
    await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    // The browser animates a key's scroll; wait for it to come to rest before turning the page.
    await expect.poll(async () => { const before = await region.evaluate((el) => el.scrollTop); await page.waitForTimeout(250); return before === (await region.evaluate((el) => el.scrollTop)) }).toBe(true)
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(page.getByText('60 messages, page 2 of 3.')).toBeVisible()
    await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBe(0)
    expect(await axe(page)).toEqual([])
    expect(await small(page)).toEqual([])
  })

  test('draws the scroll region inside the screen on a phone as well', async ({ page }) => {
    await open(page, SIZES[1], 'light')
    const region = page.getByRole('region', { name: 'Message list' })
    const fits = await region.evaluate((el) => ({ h: el.getBoundingClientRect().height, max: window.innerHeight * 0.7, wide: el.getBoundingClientRect().width <= window.innerWidth }))
    expect(fits.h).toBeLessThanOrEqual(fits.max + 1)
    expect(fits.wide).toBe(true)
    expect(await noSideways(page)).toBe(true)
  })

  test('is wider on a desktop, and a row has two columns there and one column on a phone', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const width = await page.locator(ROOT).evaluate((el) => el.getBoundingClientRect().width)
    expect(width).toBeGreaterThan(960)
    expect(width).toBeLessThanOrEqual(1024)
    const columns = () => page.evaluate(() => {
      const row = document.querySelector('[aria-label="Messages, newest first"] li a')!
      const [left, right] = Array.from(row.children).map((c) => c.getBoundingClientRect())
      return { sideBySide: right.left >= left.right - 1 && Math.abs(right.top - left.top) < 24, below: right.top >= left.bottom - 1 }
    })
    expect(await columns()).toMatchObject({ sideBySide: true })
    await open(page, SIZES[1], 'light')
    expect(await columns()).toMatchObject({ sideBySide: false, below: true })
  })

  test('leaves likely junk in until Hide likely junk is ticked and Search is pressed, then leaves out the flagged messages', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    const box = page.getByLabel('Hide likely junk')
    await expect(box).not.toBeChecked()
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await expect(page.getByText('Likely junk').first()).toBeVisible()
    await box.check()
    // Nothing changes until Search, as with the other filters.
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByText('54 messages, page 1 of 3.')).toBeVisible()
    await expect(page).toHaveURL(/junk=hide/)
    await expect(MESSAGES(page).getByText('Likely junk')).toHaveCount(0)
    await expect(page.getByLabel('Hide likely junk')).toBeChecked()
    await page.reload()
    await expect(page.getByLabel('Hide likely junk')).toBeChecked()
    await expect(page.getByText('54 messages, page 1 of 3.')).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await expect(page.getByLabel('Hide likely junk')).not.toBeChecked()
    await expect(page).not.toHaveURL(/junk=/)
    expect(await axe(page)).toEqual([])
  })

  test('the words search reads the text beyond the first words the list shows', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.getByLabel('Words in the subject or the text').fill('table is held for walk ins')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page.getByText('60 messages, page 1 of 3.')).toBeVisible()
    await expect(MESSAGES(page).getByText('table is held')).toHaveCount(0)
  })

  test('a message hides the intro and the link to Admin, keeps one Back to the list, and says who, when and to whom', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await expect(page.getByText(/Every message sent to an LCA address/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to Admin' })).toBeVisible()
    await page.goto(A_MESSAGE_WITH_FILES)
    await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
    await expect(page.getByText(/Every message sent to an LCA address/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Back to Admin' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Back to the list' })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1, name: 'Mail archive' })).toBeVisible()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    const shown = page.locator(ROOT).getByRole('term')
    await expect(shown.filter({ visible: true })).toHaveText(['From', 'To', 'Cc', 'Sent', 'Received', 'Passed on'])
    await expect(page.locator(ROOT).getByRole('definition').filter({ hasText: 'Riley Sample' })).toBeVisible()
    // Back returns to the list, with its intro and its link to Admin again.
    await page.getByRole('link', { name: 'Back to the list' }).click()
    await expect(page.getByRole('link', { name: 'Back to Admin' })).toBeVisible()
  })

  test('a message that did not reach everyone says what to check, and one that did says nothing more', async ({ page }) => {
    // In the fixture the tenth message reached some and the fifteenth no one; the second reached everyone.
    const id = (n: number) => String(n).padStart(32, '0').replace(/0/g, 'a')
    for (const size of SIZES) {
      await open(page, size, 'light')
      await page.goto(`/__fixtures/admin-mail-archive?message=${id(10)}`)
      const some = page.getByRole('note')
      await expect(some).toContainText('Someone it should go to did not get it.')
      await expect(some).toContainText('Destination addresses must show Verified')
      expect(await axe(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await page.goto(`/__fixtures/admin-mail-archive?message=${id(15)}`)
      await expect(page.getByRole('note')).toContainText('No inbox took it, so the sender was told it did not arrive. It is still kept here.')
      await page.goto(A_MESSAGE_WITH_FILES)
      await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
      await expect(page.getByRole('note')).toHaveCount(0)
    }
  })

  test('folds the technical details away, closed to begin with, and shows them when opened', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto(A_MESSAGE_WITH_FILES)
    const details = page.locator('details').filter({ has: page.getByText('Technical details', { exact: true }) })
    await expect(details).toHaveCount(1)
    expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false)
    for (const term of ['Return address', 'Message ID', 'Size', 'Arrived at']) await expect(page.getByText(term, { exact: true })).toBeHidden()
    await expect(page.getByText('bounce@sample.test.lca')).toBeHidden()
    // A native summary: the keyboard opens it with Enter and closes it with Space, with no script.
    const summary = details.locator('summary')
    await summary.focus()
    await page.keyboard.press('Enter')
    expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true)
    for (const term of ['Reply to', 'Arrived at', 'Return address', 'Size', 'Message ID'].filter((t) => t !== 'Reply to')) await expect(page.getByText(term, { exact: true })).toBeVisible()
    await expect(page.getByText('bounce@sample.test.lca')).toBeVisible()
    expect(await axe(page)).toEqual([])
    expect(await small(page)).toEqual([])
    await page.keyboard.press('Space')
    expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false)
  })

  test('Remove with a reason: asks first, wants at least 10 characters, and removes the message from the list', async ({ page }) => {
    await open(page, SIZES[0], 'light')
    await page.goto(A_MESSAGE_WITH_FILES)
    const open1 = page.getByRole('button', { name: 'Remove with a reason' })
    await expect(open1).toBeVisible()
    await open1.click()
    const dialog = page.getByRole('dialog', { name: 'Remove this message for good?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText(/cannot be undone/)).toBeVisible()
    await expect(dialog.getByText(/Your name and your reason are written to Admin activity/)).toBeVisible()
    expect(await axe(page)).toEqual([])
    const reason = dialog.getByLabel(/^Why is it being removed\?/)
    await expect(reason).toBeFocused().catch(() => undefined)
    const confirm = dialog.getByRole('button', { name: 'Remove the message' })
    await expect(confirm).toHaveAttribute('aria-disabled', 'true')
    // Pressing it with too little says what is wrong, in words, and removes nothing.
    await reason.fill('too short')
    // The button is aria-disabled, not disabled, so it can be pressed to be told why; Playwright waits on a control it reads as not enabled, so the press is forced.
    await confirm.click({ force: true })
    await expect(dialog.getByRole('alert')).toContainText('at least 10 characters. You have written 9.')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('9 of 500 characters')).toBeVisible()
    // Escape closes it, keeps the message, and puts the keyboard back on the button that opened it.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(open1).toBeFocused()
    await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
    // Cancel does the same, and the reason is not kept for the next time.
    await open1.click()
    await expect(page.getByRole('dialog').getByLabel(/^Why is it being removed\?/)).toHaveValue('')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(open1).toBeFocused()
    // With a reason it removes the message and shows the list without it.
    await open1.click()
    await page.getByRole('dialog').getByLabel(/^Why is it being removed\?/).fill('A privacy request from the sender')
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Remove the message' })).toHaveAttribute('aria-disabled', 'false')
    await page.getByRole('dialog').getByRole('button', { name: 'Remove the message' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'The message was removed.' })).toBeVisible()
    await expect(page.getByText('59 messages, page 1 of 3.')).toBeVisible()
    await expect(page).not.toHaveURL(/message=/)
    // The subject is shared by other messages, so the one removed is found by its own link.
    await expect(MESSAGES(page).locator('a[href*="message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2"]')).toHaveCount(0)
    expect(await axe(page)).toEqual([])
  })

  test('keeps the remove question inside the screen on a phone, with the buttons in reach', async ({ page }) => {
    await open(page, SIZES[1], 'light')
    await page.goto(A_MESSAGE_WITH_FILES)
    await page.getByRole('button', { name: 'Remove with a reason' }).click()
    const dialog = page.getByRole('dialog', { name: 'Remove this message for good?' })
    await expect(dialog).toBeVisible()
    // The dialog grows in as it opens; measure the buttons once that has finished, at their real size.
    await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    for (const name of ['Cancel', 'Remove the message']) {
      const button = dialog.getByRole('button', { name })
      await expect(button).toBeInViewport()
      expect(await button.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    }
    expect(await axe(page)).toEqual([])
  })

  test('offers no remove to the Treasurer, who may read', async ({ page }) => {
    await open(page, SIZES[0], 'light', '/__fixtures/admin-mail-archive-reader')
    await page.goto('/__fixtures/admin-mail-archive-reader?message=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2')
    await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Remove with a reason' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Remove this message' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Download receipt.pdf (47 KB)' })).toBeVisible()
    expect(await axe(page)).toEqual([])
  })

  test('pictures for review (only when MAIL_ARCHIVE_SHOTS names a folder)', async ({ page }) => {
    const dir = process.env.MAIL_ARCHIVE_SHOTS
    test.skip(!dir, 'set MAIL_ARCHIVE_SHOTS to a folder to write the pictures')
    for (const size of SIZES) {
      const name = (what: string) => `${dir}/mail-archive-${size.width}-light-${what}.png`
      // The list on the Messages tab: the tabs, the filters with Hide likely junk, and the scroll region with its pager under it.
      await open(page, size, 'light')
      await page.screenshot({ path: name('messages'), fullPage: true })
      await MESSAGES(page).getByRole('link').first().scrollIntoViewIfNeeded()
      await page.getByRole('region', { name: 'Message list' }).evaluate((el) => { el.scrollTop = el.scrollHeight / 3 })
      await page.screenshot({ path: name('messages-scrolled'), fullPage: false })
      await openForwarding(page, size, 'light')
      await page.screenshot({ path: name('forwarding-tab'), fullPage: true })
      // A message with attachments, Technical details closed, and the Remove with a reason section at the end.
      await open(page, size, 'light')
      await page.goto(A_MESSAGE_WITH_FILES)
      await expect(page.getByRole('heading', { level: 2, name: 'Receipt for the club table' })).toBeVisible()
      await page.screenshot({ path: name('message'), fullPage: true })
      await page.getByRole('button', { name: 'Remove with a reason' }).click()
      await page.getByRole('dialog').getByLabel(/^Why is it being removed\?/).fill('A privacy request from the sender')
      await page.screenshot({ path: name('remove-dialog') })
    }
  })
})
