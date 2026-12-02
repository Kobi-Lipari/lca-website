// test/a11y/new-look-faults.spec.ts
//
// Two faults of the new look found before it goes live, each held where only
// a real browser shows it, on the a11y-on build, which has the chrome on:
//
// - The dock and a first press made straight from a text field. Below 768
//   pixels the dock hides while a field takes typing. A pointer's press on a
//   button where the dock comes back moves the focus off the field as it
//   begins; the dock must not come back under the pointer before the press
//   ends, or the press ends on the dock, the browser sends the click to
//   neither, and the button does nothing. On /forgot-password at 390 pixels
//   wide, with the window as tall as puts the form's button where the dock
//   comes back: Email filled, then one press on Send reset link, by mouse and
//   by a tap on a touch screen, sends the form, its down, up and click all
//   on the button with no dock drawn, and the dock is back once the press
//   has ended.
// - The footer's Appearance control with the text spacing of WCAG 1.4.12
//   (line height 1.5, letters 0.12em apart, words 0.16em, paragraphs 2em
//   after) at 320 by 568 (WCAG 1.4.10): on /, /about and /champions, light
//   and dark, the page does not scroll sideways, and the control, its label
//   and each of its three buttons lie inside the window.
//
// Reads only: the form's submit is stopped in the page, so nothing is sent.
import type { Page, TestInfo } from '@playwright/test'
import { SITE, appearanceControl, dock, onlyNew, siteFooter } from './chrome'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-on'

function only(testInfo: TestInfo, project: string, why = `checks the ${project} build`) {
  test.skip(testInfo.project.name !== project, why)
}

/** Waits for two frames, so a change has been laid out and painted. */
const frames = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

/** The text spacing WCAG 1.4.12 asks a page to take without losing anything, as its understanding document's bookmarklet sets it. */
const TEXT_SPACING = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p { margin-bottom: 2em !important; }
`

/**
 * Opens /forgot-password at 390 wide with the window as tall as puts the form's button where the dock comes back,
 * starts noting each press's events in the page, by the element each lands on and whether the dock was drawn then,
 * and the form's submit, which is stopped here; fills Email and gives back the button's middle.
 */
async function pressReady(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  const heading = page.getByRole('heading', { level: 1, name: 'Forgot Password' })
  const send = page.getByRole('button', { name: 'Send reset link', exact: true })
  await openDrawn(page, '/forgot-password', [heading, send])
  await page.evaluate(() => document.fonts.ready)
  await expect(dock(page)).toHaveCount(1)
  // The window as tall as puts the button's foot 12 pixels above the window's, inside the dock's 57 pixels.
  const foot = await send.evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY)
  const height = Math.ceil(foot + 12)
  expect(height, 'tall enough to stay out of the reflow fallback').toBeGreaterThanOrEqual(480)
  await page.setViewportSize({ width: 390, height })
  await frames(page)
  await page.evaluate((site) => {
    const w = window as unknown as { __press: string[] }
    w.__press = []
    const where = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return 'nothing'
      if (target.closest(site.dock)) return 'the dock'
      const button = target.closest('button')
      return button ? `the button ${button.textContent?.trim()}` : `a ${target.tagName.toLowerCase()}`
    }
    for (const type of ['mousedown', 'mouseup', 'click'] as const) {
      document.addEventListener(type, (e) => w.__press.push(`${type} on ${where(e.target)}${document.querySelector(site.dock) ? ', the dock drawn' : ''}`), true)
    }
    document.addEventListener('submit', (e) => {
      e.preventDefault()
      w.__press.push('submit')
    }, true)
  }, SITE)
  await page.getByLabel('Email').fill('player@example.com')
  await expect(page.getByLabel('Email')).toBeFocused()
  await expect(dock(page), 'while Email takes typing').toHaveCount(0)
  const box = (await send.boundingBox())!
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  expect(middle.y, 'the button\'s middle inside the dock\'s place').toBeGreaterThan(height - 57)
  return middle
}

/** What the press noted: its down, up and click all on the button with no dock drawn, then the form sent. */
const ONE_PRESS = [
  'mousedown on the button Send reset link',
  'mouseup on the button Send reset link',
  'click on the button Send reset link',
  'submit',
]

const pressNoted = (page: Page) => page.evaluate(() => (window as unknown as { __press: string[] }).__press)

test.describe('the dock and a first press made straight from a text field', () => {
  test('a11y-on at 390 wide on /forgot-password, the form\'s button where the dock comes back: with Email filled, one press on Send reset link sends the form, its down, up and click all on the button with no dock drawn, and the dock is back once the press has ended', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the dock comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the dock beside the app bar')
    const middle = await pressReady(page)
    await page.mouse.move(middle.x, middle.y)
    await page.mouse.down()
    // The dock would be drawn again here, under the pointer, as the focus has left the field.
    await frames(page)
    await page.waitForTimeout(100)
    await page.mouse.up()
    await expect(dock(page), 'back once the press has ended').toHaveCount(1)
    expect(await pressNoted(page)).toEqual(ONE_PRESS)
    expect(external).toEqual([])
  })

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true })

    test('a11y-on at 390 wide on /forgot-password, the form\'s button where the dock comes back: with Email filled, one tap on Send reset link sends the form, the tap\'s down, up and click all on the button with no dock drawn under it, and the dock is back once the tap has ended', async ({ page, external }, testInfo) => {
      only(testInfo, ON, 'the dock comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [390], 'the dock beside the app bar')
      await pressReady(page)
      await page.getByRole('button', { name: 'Send reset link', exact: true }).tap()
      await expect(dock(page), 'back once the tap has ended').toHaveCount(1)
      expect(await pressNoted(page)).toEqual(ONE_PRESS)
      expect(external).toEqual([])
    })
  })
})

test.describe('the footer\'s Appearance control with WCAG text spacing at 320 pixels', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`a11y-on at 320 by 568, ${scheme}, with WCAG 1.4.12's text spacing: on /, /about and /champions the page does not scroll sideways, and the footer's Appearance control, its label and its three buttons lie inside the window`, async ({ page, external }, testInfo) => {
      only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'footer', [320], 'the new footer\'s Appearance control')
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width: 320, height: 568 })
      const seen: Record<string, unknown> = {}
      const pages = [
        ['/', page.getByRole('heading', { level: 1, name: 'Play. Compete. Connect.' })],
        ['/about', page.getByRole('heading', { level: 1, name: 'About LCA' })],
        ['/champions', page.getByRole('heading', { level: 1 })],
      ] as const
      for (const [route, heading] of pages) {
        await openDrawn(page, route, [heading, appearanceControl(page)])
        await page.addStyleTag({ content: TEXT_SPACING })
        await page.evaluate(() => document.fonts.ready)
        await siteFooter(page).scrollIntoViewIfNeeded()
        await frames(page)
        const measured = await appearanceControl(page).evaluate((group) => {
          const room = document.documentElement.clientWidth
          const control = group.parentElement!
          const label = document.getElementById(group.getAttribute('aria-labelledby') ?? '')
          const parts = [['the control', control], ['its label', label], ...[...group.querySelectorAll('button')].map((b) => [`the button ${b.textContent?.trim()}`, b] as const)] as const
          return {
            room,
            scroll: document.documentElement.scrollWidth,
            past: parts.flatMap(([name, el]) => {
              if (!el) return [`${name}: not found`]
              const r = el.getBoundingClientRect()
              return r.left < 0 || r.right > room ? [`${name}: ${Math.round(r.left)} to ${Math.round(r.right)}`] : []
            }),
          }
        })
        seen[route] = measured
        expect(measured.past, `${route}: past the window`).toEqual([])
        expect(measured.scroll, `${route}: the page's scroll width`).toBeLessThanOrEqual(measured.room)
      }
      await testInfo.attach('appearance-at-320.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
      expect(external).toEqual([])
    })
  }
})

/** Sets the page's text to a share of its own size, as a person who sets a larger text size sees it; 100% takes it back. */
const textAt = (page: Page, size: '100%' | '200%') =>
  page.evaluate((s) => {
    document.documentElement.style.fontSize = s === '100%' ? '' : s
  }, size)

/**
 * Where each of a part's lines of words is drawn: the box of the words themselves (a range over each text), its
 * lines counted from the boxes the browser draws them in, and the box of the element that holds them.
 */
const wordsIn = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    return [...document.querySelectorAll<HTMLElement>(selector)].map((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const words = range.getBoundingClientRect()
      const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size
      const holder = el.closest('a, button, [data-slot="app-bar-brand"]') ?? el
      const cell = holder.getBoundingClientRect()
      return {
        words: (el.textContent ?? '').trim(),
        left: words.left,
        right: words.right,
        top: words.top,
        bottom: words.bottom,
        lines,
        cell: { left: cell.left, right: cell.right },
      }
    })
  }, selector)

test.describe('the phone\'s bars with the text at 200 percent', () => {
  test('a11y-on at 390 by 844 on /about: every tab\'s label lies wholly inside the window and inside its own tab, the bar growing to hold them; at the text\'s own size the bar is 56 pixels and each label one line, as before', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the dock comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the dock beside the app bar')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await openDrawn(page, '/about', [page.getByRole('heading', { level: 1, name: 'About LCA' }), dock(page)])
    await page.evaluate(() => document.fonts.ready)
    const labels = `${SITE.tabBar} li span:not([data-slot])`
    const row = () => page.locator(`${SITE.tabBar} ul`).evaluate((ul) => ul.getBoundingClientRect().height)
    // At the text's own size: one line each, in a row of 56 pixels.
    await frames(page)
    expect(await row(), 'the row at the text\'s own size').toBe(56)
    for (const label of await wordsIn(page, labels)) expect(label.lines, `${label.words}, at the text's own size`).toBe(1)
    // At 200 percent: each label inside the window, top to foot and side to side, and inside its own tab.
    await textAt(page, '200%')
    await frames(page)
    const room = await page.evaluate(() => ({ width: document.documentElement.clientWidth, height: window.innerHeight }))
    const seen = await wordsIn(page, labels)
    expect(seen.map((l) => l.words)).toEqual(['Tournaments', 'Clubs', 'Log in', 'Menu'])
    for (const label of seen) {
      const where = `${label.words} from ${Math.round(label.left)} to ${Math.round(label.right)}, ${Math.round(label.top)} to ${Math.round(label.bottom)}`
      expect(label.left, where).toBeGreaterThanOrEqual(-0.5)
      expect(label.right, where).toBeLessThanOrEqual(room.width + 0.5)
      expect(label.top, where).toBeGreaterThanOrEqual(-0.5)
      expect(label.bottom, where).toBeLessThanOrEqual(room.height + 0.5)
      expect(label.left, `${where}: inside its tab`).toBeGreaterThanOrEqual(label.cell.left - 0.5)
      expect(label.right, `${where}: inside its tab`).toBeLessThanOrEqual(label.cell.right + 0.5)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(room.width)
    await testInfo.attach('tab-labels-at-200.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on at 320 by 568 on /about: the app bar\'s name, Louisiana Chess and Association, lies wholly inside the window with the text at 200 percent; at the text\'s own size each of its two lines is one line, as before', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the app bar comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [320], 'the phone\'s app bar')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 568 })
    await openDrawn(page, '/about', [page.getByRole('heading', { level: 1, name: 'About LCA' })])
    await page.evaluate(() => document.fonts.ready)
    const lines = '[data-slot="app-bar-name"] > span'
    await frames(page)
    const before = await wordsIn(page, lines)
    expect(before.map((l) => [l.words, l.lines])).toEqual([['Louisiana Chess', 1], ['Association', 1]])
    await textAt(page, '200%')
    await frames(page)
    const room = await page.evaluate(() => document.documentElement.clientWidth)
    const seen = await wordsIn(page, lines)
    for (const line of seen) {
      const where = `${line.words} from ${Math.round(line.left)} to ${Math.round(line.right)}`
      expect(line.left, where).toBeGreaterThanOrEqual(-0.5)
      expect(line.right, where).toBeLessThanOrEqual(room + 0.5)
    }
    const bar = await page.locator('[data-slot="app-bar"]').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
    expect(bar.scroll, 'the app bar').toBeLessThanOrEqual(bar.client)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(room)
    await testInfo.attach('app-bar-name-at-200.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })
})
