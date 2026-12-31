// test/a11y/nav.spec.ts
//
// The site's navigation and the frame it sits in (WS02), on both builds. The
// a11y-on build has the chrome on (newNav and newLook, chromeOn in
// src/lib/nav.ts); a11y-off is the site as visitors see it today. Each part
// of WS02 adds its own block here; WS02 step 3 begins it with the frame:
//
// - The skip link (AC13's first half), on a11y-on at 390 by 844 and 1280 by
//   800, on /, /tournaments and /about, light and dark: from a page that is
//   drawn and holds no focus, the first Tab reaches "Skip to content", drawn
//   whole inside the window above the header, its ring 3:1 or more against
//   its own ground, which is on both sides of the line; Enter moves the focus
//   to the main without changing the address, the main gives back the
//   tabindex it took for that once the focus leaves it, so a later click on
//   the page's text does not focus it, and from the link the next Tab
//   reaches the header's brand link. With a gold announcement and with
//   the impersonation banner it is still first, before their controls. On
//   a11y-off no page has it, and the main has no id and no tabindex.
// - The layout shift of a first visit (AC23), counted from the start of the
//   navigation until the page is settled, on /about and /membership, the
//   brief's two pages, and on /donate/success, a page shorter than the
//   window, at 390 by 844 and 1280 by 800, light and dark on a11y-on: each
//   run once as a first visit comes and once with the page's code held back
//   for 1.5 seconds, so the loading line is certainly on screen; on a11y-on
//   every total is under 0.1. On a11y-off the same figures are printed, and
//   the one held case of /membership at 1280 by 800 shows the measure sees
//   today's shift.
// - The browser bar's colour (AC20), on a11y-on: for System, Light and Dark
//   picked in the Appearance control, on a light and on a dark device, the
//   page's theme colour by the browser's rule; the same from the first paint
//   with the app's script stopped; a localStorage that throws leaves System;
//   a pick survives a reload. On a11y-off, whatever is stored, the page has
//   index.html's two metas and no other.
// - The rings (AC19's first half): under the new look the gold banners'
//   controls have a navy ring on the gold, light and dark, and on a11y-off
//   the marker changes nothing; the chrome's ring rules, tried on the
//   fixture page: gold on a navy ground, the look's own ring on a light
//   surface inside it, and the older gold kept on a light surface put inside
//   a bg-brand-navy band, which is why no chrome surface sits inside one.
// - The new desktop header, which the a11y-on build draws from 1024 pixels
//   up: at 1024, 1280 and 1440 by 800, signed out, one navy row 64 pixels
//   tall that keeps its height and its place when the page scrolls, led by
//   the brand link named for the home page with the rook mark hidden from
//   screen readers and on no plate, then the six sections with 12 pixels a
//   side, then Log in and Join LCA, nothing overlapping or
//   wrapping and nothing wider than the window; the section a page is in
//   marked with aria-current and a line that moves nothing, and in forced
//   colours, which draw no such line, underlined instead, as a section under
//   the pointer is, the underline moving nothing either; the About menu by
//   mouse and by keyboard, its rows in their groups (the chrome design
//   review that followed decision 118), Donate the Support LCA group's one
//   row and never in the bar (decision 68), its current row's
//   "You are here" in the light look and in dark mode; the row giving way at
//   1024 pixels, the two-line name its one step, Donate the About menu's at
//   either level; the gold
//   slot by the member's status (signed out, active, ending in 20 days,
//   expired); the My LCA menu's rows for three people and Log out from it;
//   the page Log in hands to /login; Donate's dialog from the About menu,
//   reached by the keyboard; and --header-h, with the scroll padding
//   that keeps a control reached by Tab clear of the header. Below 1024
//   pixels today's header stands in, at 390 and 768, and on a11y-off today's
//   header marks the page it is on, in the bar, the More menu and the
//   drawer.
// - The new desktop header at its edges, on a11y-on: the window narrowed
//   below 1024 pixels and widened again, the two headers swapping in place
//   with no new page load, one banner at a time, and --header-h written
//   only while the new header is drawn; axe, with the WCAG 2.0 to 2.2 A and
//   AA rules, finding nothing in the header with the About menu open, and
//   with the My LCA menu open for a person signed in, light and dark; and
//   Donate's dialog moving this very tab to the payment page, the checkout
//   answered in the browser with a made-up page of the site's own, with no
//   window and no new page opened and one checkout asked for; Esc pressed
//   while that checkout is asked for leaving this tab where it is when the
//   answer comes, the dialog opened again with its amount and its button
//   back, and Continue then moving the tab to the payment page; and the row
//   giving way exactly where its parts stop fitting inside its padding, by
//   the layout's own measure, half a pixel either side of its one step, the
//   name's, signed out at 1024 pixels and as an expired member at 1280; a
//   tab left open across a deploy, whose donation dialog's file has gone,
//   reloading once on the first press of the About menu's Donate and then
//   opening the dialog; and on a11y-off, the page's root with no --header-h
//   and no scroll padding.
// - The tablet header, the phone's app bar and the Menu sheet (WS02 step 6),
//   which the a11y-on build draws below 1024 pixels, where the checks of
//   today's header standing in above now note what they did not read, or
//   skip. The app bar at 320, 390 and 767 by 844: one navy row 56 pixels
//   tall that keeps its place when the page scrolls, the brand link named
//   for the home page with its 28 pixel mark hidden and on no plate, the
//   two-line name and the Menu button, nothing overlapping, wrapping or
//   wider than the window, --header-h 56 and no nav named Main. The tablet
//   header at 768, 900 and 1023, signed out and as an active member: one row
//   64 pixels tall, Tournaments and Clubs alone in its nav with aria-current
//   and the line on the page's own, Log in or the My LCA menu, the Menu
//   button and no Donate, --header-h 64; and at 900 Donate two taps away,
//   Menu and then the first row of the drawer's More card, opening the
//   donation dialog with the focus back on Menu. The sheet, in its tiles
//   design (decision 118), at 390
//   by 844, the window's own box, and the drawer at 768 by 1024 and 1023 by
//   800, 400 pixels wide against the window's right edge over a scrim: named
//   Menu, opening on "Close menu", holding the focus inside it both ways,
//   closed by Esc, by its close control and, for the drawer, by a press on
//   the scrim, each time with the focus back on Menu; the page behind it
//   still while its list scrolls, by keyboard and by touch in a window 480
//   pixels tall; its band, tiles and More card on /clubs signed out, the
//   Clubs tile current and its second level's own row "You are here" in its
//   gold on its tint, and for five people signed in, the account card, the
//   next event and the role rows, with no row the build's switches leave
//   out; a tile and a row followed; the theme switch in it; its Donate
//   and its Log in, which hands /login the page, or on /forgot-password
//   nothing, as the desktop header's does; axe on each bar and on the open
//   sheet, a second level and the drawer, light and dark; the rings on the bars and in the
//   sheet; the window narrowed from 1280 to 1023 to 767 and widened back,
//   each bar drawn in place in the same page with its --header-h, and a
//   drawer open at 1023 closed as the window crosses 1024 or 767. On
//   a11y-off, today's header at 390 and 768 with no app bar, no tablet form
//   and no --header-h.
// - The phone's tab bar and the Menu tab (WS02 step 7), which the a11y-on
//   build draws in the dock below 768 pixels. The cases of the block above
//   that the tab bar changes read the sheet's control through the helper's
//   menuControl, the Menu tab below 768 pixels: the app bar beside the tab
//   bar holds its brand link alone and the page one nav named Main, the tab
//   bar's; the sheet stops at the dock's top, the tab bar undimmed; and a
//   drawer open at 1023 stays open as the window crosses 767, as the full
//   sheet. Then AC3 at 390 and 320 by 844, light and dark: the Menu tab
//   opens the sheet, still reading Menu and drawn as the current tab with
//   aria-expanded while it is open and naming it (decision 118), the focus
//   on "Close menu", Tab and Shift+Tab held inside it; Esc, the close
//   control and a press on the Menu tab, made at the tab's place, each close
//   it with the focus back on the Menu tab. AC6 at 390: Donate two taps
//   away, the Menu tab and then the first row of the sheet's More card,
//   opening today's donation dialog,
//   with the focus back on the Menu tab once it closes. AC16 at 390: Log in
//   on the tab bar on a page with a query and a hash hands /login that whole
//   address, and on /forgot-password the page that page was handed.
// - The new footer (WS02 step 8), which the a11y-on build draws at every
//   width. AC7 at 390 by 844 and 1280 by 800, light and dark: the Contact
//   column, its fold opened on the phone, opens with
//   info@louisianachess.org as a mailto link, and the
//   trust line holds its two facts and nothing else, no date and no <time>,
//   the page holding no build-date meta.
//   AC8 and AC11 at both sizes: the footer's links and buttons are the
//   entries' words and addresses in their order, Play's four, Community's
//   five, About LCA's five and Contact's four, the brand block's two and no
//   link in the trust line; and Board and regions, Bylaws and rules, Minutes, State
//   champions, Scholastic and Contact each name one page, in the same words
//   wherever the header, the sheet, the tab bar and the footer draw a link to
//   it. AC13 at 390 by 844 on /, /tournaments and /about from a fresh load:
//   Tab reaches "Skip to content" first, the tab bar's five tabs right after
//   the main's last control, then the footer's Join LCA and Donate, its four
//   fold buttons, every one closed, and the three Appearance buttons; Enter opens each closed fold and Tab
//   reaches each of its links, so every link of the footer is reached by
//   keyboard, none of them under the dock. The fold at 390: each column its
//   own switch, kept across 768 pixels and a change of page, and nothing
//   moving whether reduced motion is asked for or not, every list closed as
//   it starts (Contact started open until the chrome design review that
//   followed decision 118); at 768, 1023 and 1280
//   plain headings over every list. With the browser's default font at 20,
//   24 and 14 pixels, where the stylesheet's rem and the window's pixels
//   fall on either side of 768 or 1024, the layout follows the fold: at 800
//   and 1100 plain headings over the tablet's two columns and the desktop's
//   five parts, each heading in line with its links and the trust line in
//   rows, its dots at 1100 alone, and at 700 the four fold buttons over one column,
//   the trust line one fact a line. AC18 at 1280: the governance links and
//   State champions at today's addresses, each page there when followed, and
//   no Calendar or Results. Q32 on / at 1280 by 800 and 390
//   by 844: the rook mark, which took the official logo's place in that
//   review, 44 pixels, white, with nothing behind it but the footer's navy
//   and nothing recolouring it, and no response carrying the bytes of a logo
//   file for the footer; on /about the page's own logo is still the 400 pixel
//   file. The gold ring on the footer's navy
//   at 3:1 or more, light and dark; axe on the footer on / and /about at 390
//   and 1280, light and dark, its folds as they start, all open and all
//   closed, each scan made with the whole footer on the screen, clear of the
//   bars, finding nothing. The two pages the footer's links reach:
//   /contact?subject=club and ?subject=membership fill the subject with the
//   links' words, a press on the footer's links while on /contact fills it
//   again, and /contact alone leaves it empty; /clubs#map brings the map
//   under the header once the clubs load, and a press on Club map brings it
//   back. Tab from the main's last control reaches the four tabs and then the
//   footer's first control, and Shift+Tab goes back the same way. The Menu
//   tab and the bars' Menu buttons are found by their slots, and /Clubs and
//   /SCHOLASTIC mark the current tab, the app bar's section and the header's
//   section as /clubs and /scholastic do. On a11y-off the contact page fills
//   nothing whatever the address, and the clubs page's map has no id and the
//   page never scrolls to #map.
//
// Reads only; the announcement and the impersonation target are stubbed in
// the browser with made-up fixture data in the seed's style, and the people
// signed in are test/a11y/signedIn.ts's, whose calls are answered in the
// browser; the donation dialog is closed with nothing sent, but in the two
// cases that send it, whose checkouts are answered in the browser and never
// reach the server.
//
// The header, the footer and the Appearance control are read through
// test/a11y/chrome.ts. The checks here that hold for today's header alone
// (the first Tab on a11y-off going into it, the stand-in below 1024 pixels
// and today's header on a11y-off) say so through it, and so do the checks
// that hold for the new header or the new footer alone.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Browser, Locator, Page, Response, Route, TestInfo } from '@playwright/test'
import { CHROME_NAMES, NEW_NAMES, SITE, TODAYS_NAMES, appearanceControl, brandLink, ifNew, ifToday, menuControl, menuSheet, menuTab, onlyNew, onlyToday, rookMark, sheetAppearance, siteFooter, siteHeader, tabBar, widthOf, type SiteSelectors, myLcaControl } from './chrome'
import { sessionInPage, signInAs, waitForMemberAnswers } from './signedIn'
import { expect, openDrawn, prepareLocalPage, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const ON = 'a11y-on'
const OFF = 'a11y-off'
const APPEARANCE_KEY = 'lca-appearance'
const SKIP = 'Skip to content'
const LOADING = 'Loading…'

const NAVY = 'rgb(26, 39, 68)'
/** The raised surface in dark mode, #243253: what a light surface of the chrome is there (it was the navy until decision 124). */
const RAISED_DARK = 'rgb(36, 50, 83)'
/** gold-ink in dark mode, #d8bf6a (decision 124); it was brand gold. */
const GOLD_INK_DARK = 'rgb(216, 191, 106)'
const GOLD = 'rgb(200, 169, 74)'
const WHITE = 'rgb(255, 255, 255)'
/** The browser bar's two colours, as index.html and src/lib/colorScheme.ts give them. */
const BAR = { light: '#1a2744', dark: '#131c31' } as const

const SIZES = [
  [390, 844],
  [1280, 800],
] as const

function only(testInfo: TestInfo, project: string, why = `checks the ${project} build`) {
  test.skip(testInfo.project.name !== project, why)
}

/** [r, g, b] from a computed rgb() or rgba() colour, which must be opaque. */
function rgb(colour: string): [number, number, number] {
  const m = colour.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/)
  if (!m) throw new Error(`not an rgb() colour: ${colour}`)
  if (m[4] !== undefined && Number(m[4]) !== 1) throw new Error(`not opaque: ${colour}`)
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

/** WCAG 2.x contrast ratio of two computed rgb() colours. */
function ratio(a: string, b: string): number {
  const lum = (c: [number, number, number]) => {
    const [r, g, bl] = c.map((v) => {
      const s = v / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Gives the element keyboard focus, as a keyboard user would see it, then waits for any transition to finish. */
async function keyboardFocus(page: Page, target: Locator) {
  await page.keyboard.press('Tab')
  await target.focus()
  expect(await target.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
  await target.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
}

/** The focus ring of an element, and the ground it is measured on. */
function ringOf(target: Locator) {
  return target.evaluate((el) => {
    const s = getComputedStyle(el)
    return { style: s.outlineStyle, width: s.outlineWidth, offset: s.outlineOffset, colour: s.outlineColor }
  })
}

/** Where the keyboard is: the element's tag and its name. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return 'body'
    const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} ${name}`.trim()
  })

/** Waits for two frames, so a change has been laid out and painted. */
const frames = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

// ── The pages the frame is read on ─────────────────────────────────────────

/** What each page shows once it is drawn. */
const PAGES: Record<string, (page: Page) => Locator[]> = {
  '/': (page) => [page.getByRole('heading', { level: 1 })],
  '/tournaments': (page) => [page.locator('main').getByRole('button', { name: /Fixture Fall Open/ }).first()],
  '/about': (page) => [page.getByRole('heading', { level: 1, name: 'About LCA' }), page.getByText('Who we are').first()],
  '/membership': (page) => [page.getByRole('heading', { level: 1, name: 'Membership' })],
  // Where a donor comes back to from the payment page: shorter than the window at both widths.
  '/donate/success': (page) => [page.getByRole('heading', { level: 1, name: 'Thank you for your donation!' })],
}

/** Opens a page, waits until it is drawn and its fonts are in, and leaves the focus nowhere. */
async function openQuiet(page: Page, route: string) {
  await openDrawn(page, route, PAGES[route](page))
  await expect(page.locator('main').getByText(LOADING, { exact: true })).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
  expect(await focused(page)).toBe('body')
}

/** One gold announcement with a link, as GET /api/announcement gives it. */
const GOLD_ANNOUNCEMENT = {
  id: 'fx-ann-gold',
  tone: 'gold',
  size: 'default',
  message: 'Registration for the Fixture Fall Open closes Friday, October 30 at 7:00 PM.',
  linkUrl: '/tournaments',
  linkLabel: 'Enter the Fixture Fall Open',
}

/** Answers the page's announcement call with the gold announcement. */
async function stubAnnouncement(page: Page) {
  await page.route('**/api/announcement', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ announcements: [GOLD_ANNOUNCEMENT] }) }),
  )
}

/** Plants the impersonation target the site keeps for a tab, so the impersonation banner is drawn. */
async function plantImpersonation(page: Page) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('lca_impersonation_target', JSON.stringify({ id: 'fx-m-p5', fullName: 'Riley Fixture', email: 'riley.fixture@example.org' }))
  })
}

// ── The skip link (AC13, its first half) ───────────────────────────────────

/** The skip link as drawn now: its box against the window, its ring, its ground, and what is drawn at its middle. */
function skipLinkAsDrawn(page: Page) {
  return page.getByRole('link', { name: SKIP }).evaluate((el, site) => {
    const s = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    const atMiddle = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    const header = document.querySelector(site.header)
    return {
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      window: { width: window.innerWidth, height: window.innerHeight },
      position: s.position,
      clip: s.clipPath,
      zIndex: s.zIndex,
      headerZ: header ? getComputedStyle(header).zIndex : null,
      overHeader: !!header && box.y < header.getBoundingClientRect().bottom,
      onTop: !!atMiddle && (atMiddle === el || el.contains(atMiddle)),
      ring: { style: s.outlineStyle, width: s.outlineWidth, offset: s.outlineOffset, colour: s.outlineColor },
      ground: s.backgroundColor,
      words: (el.textContent ?? '').trim(),
      href: el.getAttribute('href'),
    }
  }, SITE)
}

test.describe('the skip link with the chrome on', () => {
  test.use({ reducedMotion: 'reduce' })

  for (const route of ['/', '/tournaments', '/about']) {
    for (const [width, height] of SIZES) {
      test(`a11y-on, ${route} at ${width} by ${height}, light and dark: the first Tab reaches "${SKIP}", drawn above the header with its ring at 3:1 or more on its own ground; Enter moves the focus to the main and leaves the address; the next Tab from it reaches the brand link`, async ({ page, external }, testInfo) => {
        only(testInfo, ON, 'the skip link comes with the chrome, on a11y-on')
        await page.setViewportSize({ width, height })
        const seen: Record<string, unknown> = {}
        for (const scheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme: scheme })
          await openQuiet(page, route)
          const address = page.url()
          // The main is no stop of its own and holds no tabindex until the skip link is used.
          expect(await page.locator('main').getAttribute('tabindex'), scheme).toBeNull()

          // The first Tab, from a page that holds no focus.
          await page.keyboard.press('Tab')
          const skip = page.getByRole('link', { name: SKIP })
          await expect(skip, scheme).toBeFocused()
          expect(await skip.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
          const drawn = await skipLinkAsDrawn(page)
          seen[scheme] = { ...drawn, ringRatio: ratio(drawn.ring.colour, drawn.ground) }
          expect(drawn.words).toBe(SKIP)
          expect(drawn.href).toBe('#main-content')
          // Drawn whole, inside the window, on top of the header.
          expect(drawn.position, scheme).toBe('fixed')
          expect(drawn.clip, scheme).toBe('none')
          expect(drawn.box.width, scheme).toBeGreaterThan(40)
          expect(drawn.box.height, scheme).toBeGreaterThan(20)
          expect(drawn.box.x).toBeGreaterThanOrEqual(0)
          expect(drawn.box.y).toBeGreaterThanOrEqual(0)
          expect(drawn.box.x + drawn.box.width).toBeLessThanOrEqual(drawn.window.width)
          expect(drawn.box.y + drawn.box.height).toBeLessThanOrEqual(drawn.window.height)
          expect(drawn.overHeader, scheme).toBe(true)
          expect(drawn.onTop, `${scheme}: the link is what is drawn at its middle, over the header`).toBe(true)
          expect(Number(drawn.zIndex)).toBeGreaterThan(Number(drawn.headerZ))
          // The ring: inside its own edge, so its own ground lies on both sides of the line.
          expect(drawn.ring.style).toBe('solid')
          expect(drawn.ring.width).toBe('2px')
          expect(drawn.ring.offset).toBe('-4px')
          expect(drawn.ring.colour, scheme).toBe(scheme === 'light' ? NAVY : GOLD)
          expect(drawn.ground, scheme).toBe(scheme === 'light' ? WHITE : RAISED_DARK)
          expect(ratio(drawn.ring.colour, drawn.ground), scheme).toBeGreaterThanOrEqual(3)

          // Enter moves the focus to the main and changes nothing in the address.
          await page.keyboard.press('Enter')
          await expect(page.locator('main#main-content')).toBeFocused()
          expect(await page.locator('main').getAttribute('tabindex')).toBe('-1')
          expect(page.url(), scheme).toBe(address)
          // The main is a landmark, not a control: no ring around the page.
          expect((await ringOf(page.locator('main'))).style).toBe('none')
          // From the main, the next Tab is inside it, past the header.
          await page.keyboard.press('Tab')
          expect(await page.evaluate(() => !!document.activeElement && document.querySelector('main')!.contains(document.activeElement)), scheme).toBe(true)
          // The focus has left the main, so the main has given back its tabindex,
          // and a click on the page's heading does not put the focus on it.
          expect(await page.locator('main').getAttribute('tabindex'), scheme).toBeNull()
          await page.locator('main h1').first().click()
          expect(await page.evaluate(() => document.activeElement === document.querySelector('main')), scheme).toBe(false)

          // From the link itself, the next Tab reaches the header's brand link.
          await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
          await openQuiet(page, route)
          await page.keyboard.press('Tab')
          await expect(skip).toBeFocused()
          await page.keyboard.press('Tab')
          await expect(brandLink(page), scheme).toBeFocused()
          // Once the focus has left it, the link is hidden again.
          expect(await skip.evaluate((el) => getComputedStyle(el).position)).toBe('absolute')
        }
        await testInfo.attach(`skip-link-${route.replace(/\//g, '') || 'home'}-${width}.json`, { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
        expect(external).toEqual([])
      })
    }
  }

  test('a11y-on: with a gold announcement and the impersonation banner, the skip link is still the first Tab, before their controls', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the skip link comes with the chrome, on a11y-on')
    const skip = page.getByRole('link', { name: SKIP })
    const more = page.getByRole('link', { name: GOLD_ANNOUNCEMENT.linkLabel })
    const dismiss = page.getByRole('button', { name: `Dismiss: ${GOLD_ANNOUNCEMENT.linkLabel}` })
    const exit = page.getByRole('button', { name: 'Exit' })
    const brand = brandLink(page)
    /** Presses Tab once for each control, which must take the focus in this order. */
    const tabsThrough = async (order: Locator[], where: string) => {
      for (const [i, control] of order.entries()) {
        await page.keyboard.press('Tab')
        await expect(control, `${where}: stop ${i + 1} is ${await focused(page)}`).toBeFocused()
      }
    }
    await stubAnnouncement(page)
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      // The announcement alone: the link, then the banner's link and its dismiss button, then the header.
      await openQuiet(page, '/')
      await expect(page.getByText(GOLD_ANNOUNCEMENT.message, { exact: false })).toBeVisible()
      await tabsThrough([skip, more, dismiss, brand], `${width}, the announcement`)
    }
    // The impersonation banner comes first in the page, then the announcement, then the header.
    await plantImpersonation(page)
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await openQuiet(page, '/')
      await expect(page.getByText('Viewing as Riley Fixture', { exact: false })).toBeVisible()
      await tabsThrough([skip, exit, more, dismiss, brand], `${width}, both banners`)
    }
    expect(external).toEqual([])
  })

  test('a11y-off: no page has the skip link, and the main has no id and no tabindex, as today', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    for (const route of ['/', '/tournaments', '/about']) {
      await openQuiet(page, route)
      await expect(page.getByRole('link', { name: SKIP })).toHaveCount(0)
      await expect(page.locator('[data-skip-link], a[href="#main-content"]')).toHaveCount(0)
      const main = page.locator('main').first()
      expect(await main.getAttribute('id'), route).toBeNull()
      expect(await main.getAttribute('tabindex'), route).toBeNull()
      // The first Tab goes where it always went: into the header.
      await ifToday(testInfo, 'header', widthOf(page), 'the first Tab going into today\'s header, to its brand link', async () => {
        await page.keyboard.press('Tab')
        await expect(brandLink(page), route).toBeFocused()
      })
    }
    expect(external).toEqual([])
  })
})

// ── The layout shift of a first visit (AC23) ───────────────────────────────

/** What the page keeps from the start of the navigation: every layout shift, with what moved. */
interface Watched {
  __shifts: { value: number; at: number; input: boolean; moved: string[] }[]
}

/**
 * Put in place before the page's scripts run (an init script, so it runs
 * again on every load): a buffered layout-shift observer, which also sees
 * the shifts from before it was made, keeping with each shift what moved.
 * The chrome's selectors come in as its argument.
 */
function watchShifts(site: SiteSelectors) {
  const w = window as unknown as Watched
  w.__shifts = []
  const describe = (node: Node | null, before: DOMRectReadOnly, after: DOMRectReadOnly) => {
    const el = node instanceof Element ? node : node?.parentElement ?? null
    const area = !el ? 'gone' : el.closest(site.footer) ? 'footer' : el.closest(site.header) ? 'header' : el.closest('main') ? 'main' : el.tagName.toLowerCase()
    const words = (el?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30)
    return `${area}: ${el ? el.tagName.toLowerCase() : 'a node'} "${words}" from ${Math.round(before.y)} to ${Math.round(after.y)}`
  }
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const shift = entry as unknown as { value: number; hadRecentInput: boolean; sources?: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] }
      w.__shifts.push({
        value: shift.value,
        at: entry.startTime,
        input: shift.hadRecentInput,
        moved: (shift.sources ?? []).map((s) => describe(s.node, s.previousRect, s.currentRect)),
      })
    }
  }).observe({ type: 'layout-shift', buffered: true })
}

/** The code of the three pages loaded on demand, and the heritage layout /about is drawn in on a11y-on. */
const PAGE_CODE = /\/assets\/(?:AboutPage|HeritageLayout|MembershipPage|DonationSuccessPage)-[\w-]+\.js(?:\?.*)?$/
const HOLD_MS = 1500

/** Holds the pages' code back until release is called, all of it together. */
async function holdCode(page: Page) {
  let open!: () => void
  const held = new Promise<void>((resolve) => {
    open = resolve
  })
  const asked: string[] = []
  const handler = async (route: Route) => {
    asked.push(new URL(route.request().url()).pathname)
    await held
    await route.fallback()
  }
  await page.route(PAGE_CODE, handler)
  return { asked, release: () => open() }
}

/**
 * Opens a page as a first visit, in a browser profile of its own with
 * nothing kept from an earlier visit, holding the page's code back for 1.5
 * seconds or not, and counts every shift from the start of the navigation
 * until the page is settled: its content drawn, the loading line gone, its
 * fonts in, and a moment of quiet.
 */
async function firstVisit(browser: Browser, testInfo: TestInfo, route: string, size: { width: number; height: number }, scheme: 'light' | 'dark', held: boolean) {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: size, colorScheme: scheme, reducedMotion: 'reduce' })
  try {
    const page = await context.newPage()
    const external = await prepareLocalPage(page)
    await page.addInitScript(watchShifts, SITE)
    const code = held ? await holdCode(page) : null
    await page.goto(route, { waitUntil: 'commit' })
    let lineSeen = false
    if (code) {
      // The loading line is on screen while the code is held.
      await expect(page.locator('main').getByText(LOADING, { exact: true })).toBeVisible()
      lineSeen = true
      await page.waitForTimeout(HOLD_MS)
      code.release()
    }
    for (const locator of PAGES[route](page)) await expect(locator).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('main').getByText(LOADING, { exact: true })).toHaveCount(0, { timeout: 15_000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    await frames(page)
    const shifts = await page.evaluate(() => (window as unknown as Watched).__shifts)
    const counted = shifts.filter((s) => !s.input)
    const total = counted.reduce((sum, s) => sum + s.value, 0)
    return { total, shifts: counted, lineSeen, heldFiles: code?.asked ?? [], external }
  } finally {
    await context.close()
  }
}

test.describe('the layout shift of a first visit to a page loaded on demand', () => {
  // The brief's two pages, both taller than the window, and a page shorter than it, where the footer would rise into view as the page came.
  for (const route of ['/about', '/membership', '/donate/success']) {
    for (const [width, height] of SIZES) {
      for (const scheme of ['light', 'dark'] as const) {
        test(`${route} at ${width} by ${height}, ${scheme}: from the start of the navigation, as a first visit comes and with the page's code held back; under 0.1 with the chrome on`, async ({ browser, external }, testInfo) => {
          const on = testInfo.project.name === ON
          test.skip(!on && scheme === 'dark', 'a11y-off has no dark mode; its light run is the page as it is today, for comparison')
          const size = { width, height }
          const natural = await firstVisit(browser, testInfo, route, size, scheme, false)
          const held = await firstVisit(browser, testInfo, route, size, scheme, true)
          const moved = (visit: typeof natural) => [...new Set(visit.shifts.flatMap((s) => s.moved))]
          const figures = {
            route, width, height, scheme, build: testInfo.project.name,
            natural: natural.total, held: held.total, lineSeen: held.lineSeen, heldFiles: held.heldFiles,
            shifts: { natural: natural.shifts, held: held.shifts },
          }
          console.log(`layout shift on ${route} at ${width} by ${height}, ${scheme} (${testInfo.project.name}): as a first visit comes ${natural.total.toFixed(4)}${moved(natural).length ? ` (${moved(natural).join('; ')})` : ''}, with the page's code held back ${held.total.toFixed(4)}${moved(held).length ? ` (${moved(held).join('; ')})` : ''}`)
          await testInfo.attach(`layout-shift-${route.slice(1).replace(/\//g, '-')}-${width}-${scheme}.json`, { body: JSON.stringify(figures, null, 2), contentType: 'application/json' })
          expect(held.lineSeen, 'the loading line was on screen while the code was held').toBe(true)
          expect(held.heldFiles.length, 'the page\'s code was asked for and held').toBeGreaterThan(0)
          if (on) {
            expect(natural.total, `as a first visit comes: ${JSON.stringify(natural.shifts)}`).toBeLessThan(0.1)
            expect(held.total, `with the code held back: ${JSON.stringify(held.shifts)}`).toBeLessThan(0.1)
          } else if (route === '/membership' && width === 1280) {
            // Today's short loading line: the footer drops out of the window as the page comes, which the measure sees.
            expect(held.total, 'today\'s shift, which the measure must see').toBeGreaterThan(0.1)
          }
          expect([...natural.external, ...held.external, ...external]).toEqual([])
        })
      }
    }
  }
})

// ── The browser bar's colour (AC20) ────────────────────────────────────────

/** The page's theme colour as the browser works it out: the first theme-color meta whose media matches the device, or that has none. */
const barColour = (page: Page) =>
  page.evaluate(() => {
    for (const meta of document.querySelectorAll('meta')) {
      if ((meta.getAttribute('name') ?? '').toLowerCase() !== 'theme-color') continue
      const content = meta.getAttribute('content')?.trim()
      if (!content) continue
      const media = meta.getAttribute('media')?.trim()
      if (media && !window.matchMedia(media).matches) continue
      return content
    }
    return null
  })

/** Every theme-color meta in the page, in order. */
const barMetas = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => ({
      content: m.getAttribute('content'),
      media: m.getAttribute('media'),
      own: m.getAttribute('data-appearance'),
      first: m === document.head.firstElementChild,
    })),
  )

/** The two metas index.html gives, as the page holds them. */
const INDEX_METAS = [
  { content: BAR.light, media: '(prefers-color-scheme: light)', own: null, first: false },
  { content: BAR.dark, media: '(prefers-color-scheme: dark)', own: null, first: false },
]

/** What the page's colour should be: the pick's look, or the device's own on System. */
const expectedBar = (pick: 'System' | 'Light' | 'Dark', device: 'light' | 'dark') => (pick === 'Light' ? BAR.light : pick === 'Dark' ? BAR.dark : BAR[device])

test.describe('the browser bar\'s colour follows an Appearance pick', () => {
  test.use({ reducedMotion: 'reduce' })
  const appearance = appearanceControl

  test('a11y-on: for System, Light and Dark picked in the Appearance control, on a light and on a dark device, the page\'s colour is the pick\'s look, or the device\'s for System', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    const seen: Record<string, unknown> = {}
    for (const device of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: device })
      await page.goto('/')
      await expect(appearance(page)).toBeVisible()
      expect(await barColour(page), `${device} device, nothing picked`).toBe(BAR[device])
      for (const pick of ['Dark', 'Light', 'System', 'Light', 'Dark', 'System'] as const) {
        await appearance(page).getByRole('button', { name: pick }).click()
        await expect(appearance(page).getByRole('button', { name: pick })).toHaveAttribute('aria-pressed', 'true')
        const colour = await barColour(page)
        const metas = await barMetas(page)
        seen[`${device} device, ${pick}`] = { colour, metas }
        expect(colour, `${device} device, ${pick}`).toBe(expectedBar(pick, device))
        const own = metas.filter((m) => m.own !== null)
        expect(own, `${device} device, ${pick}`).toHaveLength(pick === 'System' ? 0 : 1)
        if (own.length) expect(own[0]).toEqual({ content: expectedBar(pick, device), media: null, own: pick.toLowerCase(), first: true })
        expect(metas.filter((m) => m.own === null)).toEqual(INDEX_METAS)
      }
    }
    await testInfo.attach('bar-colour-picks.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on: from the first paint, before the app\'s script runs, a stored Light or Dark gives the page that colour, and System the device\'s', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    // Without the app's script at all, so only the script in the head has run.
    await page.route(/\/assets\/index-[\w-]+\.js$/, (route) => route.abort())
    const seen: Record<string, unknown> = {}
    for (const device of ['light', 'dark'] as const) {
      for (const pick of ['System', 'Light', 'Dark'] as const) {
        const stored = pick === 'System' ? null : pick.toLowerCase()
        await page.emulateMedia({ colorScheme: device })
        // The choice is put in this address's storage first, as an earlier visit would have left it.
        await page.goto('/', { waitUntil: 'load' })
        await page.evaluate(([key, value]) => {
          if (value) window.localStorage.setItem(key, value)
          else window.localStorage.removeItem(key)
        }, [APPEARANCE_KEY, stored] as const)
        await page.goto('/', { waitUntil: 'load' })
        // The app draws a main; the shell shown before the scripts run has none.
        const app = await page.evaluate(() => document.querySelectorAll('#root main').length)
        expect(app, 'the app\'s script did not run').toBe(0)
        const colour = await barColour(page)
        const metas = await barMetas(page)
        seen[`${pick} on a ${device} device`] = { colour, metas }
        expect(colour, `${pick} on a ${device} device, from the first paint`).toBe(expectedBar(pick, device))
        const own = metas.filter((m) => m.own !== null)
        expect(own, `${pick} on a ${device} device`).toHaveLength(pick === 'System' ? 0 : 1)
        if (own.length) expect(own[0]).toEqual({ content: expectedBar(pick, device), media: null, own: stored, first: true })
        expect(metas.filter((m) => m.own === null)).toEqual(INDEX_METAS)
      }
    }
    await testInfo.attach('bar-colour-first-paint.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on: a localStorage that throws leaves System, from the first paint and with the app running, and a pick still applies for the visit', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('The operation is insecure.', 'SecurityError')
        },
      })
    })
    for (const device of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: device })
      await page.goto('/')
      await expect(appearance(page)).toBeVisible()
      expect(await barColour(page), device).toBe(BAR[device])
      expect((await barMetas(page)).filter((m) => m.own !== null)).toEqual([])
      await appearance(page).getByRole('button', { name: device === 'light' ? 'Dark' : 'Light' }).click()
      expect(await barColour(page), `${device} device, a pick for the visit`).toBe(device === 'light' ? BAR.dark : BAR.light)
    }
    expect(errors).toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on: a pick survives a reload, from the first paint and once the app runs, with one meta of its own', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    await appearance(page).getByRole('button', { name: 'Dark' }).click()
    expect(await barColour(page)).toBe(BAR.dark)
    await page.reload()
    await expect(appearance(page).getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    expect(await barColour(page)).toBe(BAR.dark)
    expect((await barMetas(page)).filter((m) => m.own !== null)).toEqual([{ content: BAR.dark, media: null, own: 'dark', first: true }])
    await page.emulateMedia({ colorScheme: 'dark' })
    await appearance(page).getByRole('button', { name: 'Light' }).click()
    await page.reload()
    expect(await barColour(page)).toBe(BAR.light)
    await appearance(page).getByRole('button', { name: 'System' }).click()
    expect(await barColour(page)).toBe(BAR.dark)
    expect((await barMetas(page)).filter((m) => m.own !== null)).toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-off: whatever is stored, the page has index.html\'s two metas and no other, and follows the device', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    for (const stored of ['dark', 'light'] as const) {
      await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [APPEARANCE_KEY, stored] as const)
      for (const device of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: device })
        await page.goto('/')
        await page.waitForLoadState('networkidle')
        expect(await barMetas(page), `${stored} stored, ${device} device`).toEqual(INDEX_METAS)
        expect(await barColour(page), `${stored} stored, ${device} device`).toBe(BAR[device])
      }
    }
    expect(external).toEqual([])
  })
})

// ── The rings (AC19, its first half) ───────────────────────────────────────

test.describe('the rings on the banners\' gold and on the chrome', () => {
  test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })

  /** The banners' three controls on the gold: the announcement's link and dismiss button, and the Exit button. */
  const goldControls = (page: Page) => [
    page.getByRole('link', { name: GOLD_ANNOUNCEMENT.linkLabel }),
    page.getByRole('button', { name: `Dismiss: ${GOLD_ANNOUNCEMENT.linkLabel}` }),
    page.getByRole('button', { name: 'Exit' }),
  ]

  test('a11y-on: the gold banners\' controls have a navy ring, at 3:1 or more on the gold, in the light look and in dark mode', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    await stubAnnouncement(page)
    await plantImpersonation(page)
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await openQuiet(page, '/')
      for (const control of goldControls(page)) {
        await keyboardFocus(page, control)
        const ring = await ringOf(control)
        const ground = await control.evaluate((el) => getComputedStyle(el.closest('[data-ring-ground="gold"]')!).backgroundColor)
        const name = await control.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '')
        seen[`${scheme} ${name}`] = { ring, ground, ratio: ratio(ring.colour, ground) }
        expect(ground, name).toBe(GOLD)
        expect([ring.style, ring.width], name).toEqual(['solid', '2px'])
        expect(ring.colour, `${scheme} ${name}`).toBe(NAVY)
        expect(ratio(ring.colour, ground), `${scheme} ${name}`).toBeGreaterThanOrEqual(3)
      }
    }
    await testInfo.attach('banner-rings.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-off: the marker changes nothing; each control on the gold keeps the browser\'s own focus outline, the same with the marker taken away', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    await stubAnnouncement(page)
    await plantImpersonation(page)
    await openQuiet(page, '/')
    for (const control of goldControls(page)) {
      await keyboardFocus(page, control)
      const marked = await ringOf(control)
      // Take the marker off the gold ground around the control, focus it again the same way, and put the marker back.
      await control.evaluate((el) => {
        const ground = el.closest('[data-ring-ground="gold"]') as HTMLElement
        ground.removeAttribute('data-ring-ground')
        ground.setAttribute('data-ring-ground-was', 'gold')
      })
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await keyboardFocus(page, control)
      const unmarked = await ringOf(control)
      await control.evaluate((el) => {
        const ground = el.closest('[data-ring-ground-was]') as HTMLElement
        ground.setAttribute('data-ring-ground', 'gold')
        ground.removeAttribute('data-ring-ground-was')
      })
      expect(marked).toEqual(unmarked)
      expect(marked.colour).not.toBe(NAVY)
    }
    expect(external).toEqual([])
  })

  test('a11y-on: the chrome\'s rules on the fixture page: gold on a navy ground, the look\'s own ring on a light surface inside it, light and dark, at 3:1 or more', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/__fixtures/base')
      const container = page.locator('[data-fixture="base"]')
      await expect(container).toBeVisible()
      // The fixture container as a navy chrome ground, as a header or footer will mark itself.
      await container.evaluate((el) => {
        el.setAttribute('data-ring-ground', 'navy')
        ;(el as HTMLElement).style.backgroundColor = 'rgb(26, 39, 68)'
        const surface = document.createElement('div')
        surface.setAttribute('data-ring-ground', 'light')
        surface.className = 'bg-popover p-4'
        surface.id = 'fixture-light-surface'
        const row = document.createElement('button')
        row.type = 'button'
        row.textContent = 'A row of a light menu'
        surface.append(row)
        el.append(surface)
      })
      const register = container.getByRole('button', { name: 'Register' })
      await keyboardFocus(page, register)
      const onNavy = await ringOf(register)
      const navyGround = await container.evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(navyGround).toBe(NAVY)
      expect(onNavy.colour, `${scheme}: on the navy ground`).toBe(GOLD)
      expect(ratio(onNavy.colour, navyGround)).toBeGreaterThanOrEqual(3)

      const row = page.getByRole('button', { name: 'A row of a light menu' })
      await keyboardFocus(page, row)
      const onLight = await ringOf(row)
      const lightGround = await page.locator('#fixture-light-surface').evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(lightGround, scheme).toBe(scheme === 'light' ? WHITE : RAISED_DARK)
      expect(onLight.colour, `${scheme}: on the light surface`).toBe(scheme === 'light' ? NAVY : GOLD)
      expect(ratio(onLight.colour, lightGround), scheme).toBeGreaterThanOrEqual(3)
      seen[scheme] = { onNavy, navyGround, onLight, lightGround }
    }
    await testInfo.attach('chrome-rings.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on: a light surface put inside a bg-brand-navy band keeps the band\'s gold ring, which is why no chrome surface sits inside one', async ({ page, external }, testInfo) => {
    only(testInfo, ON)
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/__fixtures/base')
    const container = page.locator('[data-fixture="base"]')
    await expect(container).toBeVisible()
    await container.evaluate((el) => {
      const band = document.createElement('div')
      band.className = 'bg-brand-navy p-4'
      const surface = document.createElement('div')
      surface.setAttribute('data-ring-ground', 'light')
      surface.className = 'bg-raised p-4'
      surface.id = 'fixture-surface-in-band'
      const row = document.createElement('button')
      row.type = 'button'
      row.textContent = 'A row inside the band'
      surface.append(row)
      band.append(surface)
      el.append(band)
    })
    const row = page.getByRole('button', { name: 'A row inside the band' })
    await keyboardFocus(page, row)
    const ring = await ringOf(row)
    const ground = await page.locator('#fixture-surface-in-band').evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(ground).toBe(WHITE)
    // The band's rule sets the ring's colour outright, and the light surface's --focus does not reach it.
    expect(ring.colour).toBe(GOLD)
    expect(ratio(ring.colour, ground)).toBeLessThan(3)
    expect(external).toEqual([])
  })
})

// ── The new desktop header (WS02's header) ─────────────────────────────────

/** The widths the new header is drawn at with the chrome on: 1024 pixels and up. */
const DESKTOP = [1024, 1280, 1440] as const
/** The About menu's current row in the light look: "You are here" in #705718 on the row's #f3eedc. */
const HERE_WORDS = 'rgb(112, 87, 24)'
const HERE_ROW = 'rgb(243, 238, 220)'
/** The current section's line: two pixels of the gold for dark grounds, drawn inside its box. */
const SECTION_LINE = `${GOLD} 0px -2px 0px 0px inset`
/** A ground with nothing drawn on it. */
const CLEAR = 'rgba(0, 0, 0, 0)'
/** The shadows of a computed box-shadow that draw something: Tailwind writes its ring layers too, clear until a ring is asked for. */
const drawnShadows = (shadow: string) => (shadow === 'none' ? [] : shadow.split(/,(?![^(]*\))/).map((layer) => layer.trim()).filter((layer) => !layer.startsWith(CLEAR)))
/** The six sections in their order, as src/lib/nav.ts lists them; test/unit/site-header.test.tsx holds the header to that file. */
const SECTION_WORDS = ['Tournaments', 'Clubs', 'Scholastic', 'News', 'Membership', 'More'] as const
/**
 * The About menu's rows on the a11y-on build, with newAbout and newNews
 * off, as src/lib/nav.ts gives them in their groups (the chrome design
 * review that followed decision 118): each row's title and the page it
 * opens. The browser tests cannot load that file;
 * test/unit/site-header-menus.test.tsx holds the menu to it.
 */
const ABOUT_ROWS = [
  ['Governance', '/about/board'],
  ['Our history', '/history'],
  ['Scoresheet scanner', '/scanner'],
  ['Contact', '/contact'],
  ['Website help', '/support'],
] as const
/** The row under Donate, in the Support LCA group, while becomeSponsor is on (W05): a link to the Become a sponsor page. */
const SPONSOR_ROW = ['Become a sponsor', '/sponsor'] as const
/** The About menu's group headings, in order. */
const ABOUT_GROUPS = ['Get in Touch', 'Support LCA', 'Follow LCA'] as const
/** The About menu's last row, in its own group under Follow LCA: the association's Facebook page, in a new tab. */
const FACEBOOK_ROW = ['LCA on Facebook ↗', 'https://www.facebook.com/LouisianaChessAssociation'] as const
/** Today's header's menu button below 1024 pixels, while its drawer is shut. */
const OPEN_MENU = 'Open menu'

/** Opens a page and waits until the header is drawn and the fonts are in, so every width in the row is final. */
async function openHeader(page: Page, route: string) {
  await page.goto(route)
  await expect(siteHeader(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
}

/** The new header's About button, which opens the About menu. */
const aboutButton = (page: Page) => siteHeader(page).getByRole('button', { name: NEW_NAMES.about })
/** The panel the About menu draws while it is open. */
const aboutPanel = (page: Page) => siteHeader(page).locator('[data-slot="about-menu"]')
/**
 * Presses Donate as a person does in the desktop header: About, then the
 * menu's Support LCA row, the one Donate the desktop header draws, never in
 * the bar (decision 68). A helper read only by checks marked as the new
 * header's.
 */
async function pressDonate(page: Page) {
  await aboutButton(page).click()
  await aboutPanel(page).getByRole('button', { name: NEW_NAMES.donate }).click()
}
/** The panel the My LCA menu draws while it is open. */
const myLcaPanel = (page: Page) => siteHeader(page).locator('[data-slot="my-lca-menu"]')

/** The rows of an open menu, in order: each row's title (without "You are here"), the page it opens, its mark and its kind. */
const rowsOf = (panel: Locator) =>
  panel.locator('li').evaluateAll((items) =>
    items.map((li) => {
      const control = li.querySelector('a, button')!
      const words = (control.querySelector('span') ?? control).textContent?.trim() ?? ''
      return { words, href: control.getAttribute('href'), current: control.getAttribute('aria-current'), kind: control.tagName.toLowerCase() }
    }),
  )

/**
 * The new header's row as drawn: the header's box and ground, the brand
 * link, the six sections and the utilities in the row's order, each with
 * its box, its words, its padding, its line, its mark of the current page
 * and whether any of its words wrapped onto a second line.
 */
function rowAsDrawn(page: Page) {
  return page.evaluate((site) => {
    const header = document.querySelector(site.header)!
    const wraps = (el: Element) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        if (range.getClientRects().length > 1) return true
      }
      return false
    }
    const part = (el: Element) => {
      const box = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return {
        words: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
        x: box.x, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height,
        padding: [s.paddingLeft, s.paddingRight],
        line: s.boxShadow,
        underline: s.textDecorationLine,
        current: el.getAttribute('aria-current'),
        wraps: wraps(el),
      }
    }
    const brand = header.querySelector(site.brandLink)!
    const mark = brand.querySelector(site.mark)
    const box = header.getBoundingClientRect()
    return {
      window: { width: window.innerWidth, scrollY: window.scrollY },
      page: { scrollWidth: document.documentElement.scrollWidth },
      header: { top: box.top, bottom: box.bottom, width: box.width, height: box.height, ground: getComputedStyle(header).backgroundColor, scrollWidth: header.scrollWidth, clientWidth: header.clientWidth },
      brand: { ...part(brand), name: brand.getAttribute('aria-label'), ground: getComputedStyle(brand).backgroundColor, markFirst: !!mark && brand.firstElementChild === mark, markHidden: mark?.getAttribute('aria-hidden') ?? null, markGround: mark ? getComputedStyle(mark).backgroundColor : null },
      sections: [...header.querySelectorAll('[data-slot="site-header-sections"] > a, [data-slot="site-header-sections"] > div > button')].map(part),
      utilities: [...header.querySelectorAll('[data-slot="site-header-account"] > a, [data-slot="site-header-account"] > div > button')].map(part),
    }
  }, SITE)
}

/** How far the row has given way: whether the two-line name is drawn, and what stays in the bar. */
function squeezeAsDrawn(page: Page) {
  return page.evaluate((site) => {
    const header = document.querySelector(site.header)!
    const drawn = (el: Element | null) => !!el && !(el as HTMLElement).hidden && el.getBoundingClientRect().width > 0
    const inBar = (el: Element) => drawn(el) && el.getBoundingClientRect().right <= window.innerWidth && el.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom
    return {
      name: drawn(header.querySelector('[data-slot="site-header-name"]')),
      sections: [...header.querySelectorAll('[data-slot="site-header-sections"] > a, [data-slot="site-header-sections"] > div > button')].filter(inBar).length,
      account: [...header.querySelectorAll('[data-slot="site-header-account"] > a, [data-slot="site-header-account"] > div > button')].filter(inBar).map((el) => (el.textContent ?? '').trim()),
      height: header.getBoundingClientRect().height,
      window: { width: window.innerWidth, height: window.innerHeight },
      fits: header.scrollWidth <= header.clientWidth,
    }
  }, SITE)
}

test.describe('the new desktop header with the chrome on', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a11y-on at 1024, 1280 and 1440 by 800, signed out: one navy row 64 pixels tall that keeps its height and its place when the page scrolls 600 pixels, led by the brand link named for the home page with its mark hidden and no plate, then the six sections with 12 pixels a side, then Log in and Join LCA, with no Donate in the bar, nothing overlapping or wrapping and nothing wider than the window', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', DESKTOP, 'the new header\'s row, from 1024 pixels up')
    const seen: Record<string, unknown> = {}
    for (const width of DESKTOP) {
      await page.setViewportSize({ width, height: 800 })
      await openQuiet(page, '/')
      await expect(siteHeader(page), `${width}: one header`).toHaveCount(1)
      await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
      await expect(rookMark(page)).toHaveCount(1)
      // Donate is the About menu's Support LCA row, never a control of the bar (decision 68), so the bar fits at any text size.
      await expect(siteHeader(page).getByRole('button', { name: NEW_NAMES.donate }), `${width}: no Donate in the bar`).toHaveCount(0)
      await expect(siteHeader(page).getByRole('link', { name: NEW_NAMES.donate }), `${width}: no Donate in the bar`).toHaveCount(0)
      const drawn = await rowAsDrawn(page)
      // One navy row, 64 pixels tall, no wider than the window.
      expect(drawn.header.height, `${width}`).toBe(64)
      expect(drawn.header.ground, `${width}`).toBe(NAVY)
      expect(drawn.header.width, `${width}`).toBeLessThanOrEqual(width)
      expect(drawn.header.scrollWidth, `${width}: nothing in the header runs past it`).toBeLessThanOrEqual(drawn.header.clientWidth)
      expect(drawn.page.scrollWidth, `${width}: the page is no wider than the window`).toBeLessThanOrEqual(width)
      // The brand link: its name, and the rook mark first in it, hidden from screen readers, on no plate.
      expect(drawn.brand.name).toBe(NEW_NAMES.home)
      expect(drawn.brand.markFirst, `${width}: the mark leads the link`).toBe(true)
      expect(drawn.brand.markHidden).toBe('true')
      expect([drawn.brand.ground, drawn.brand.markGround], `${width}: no plate behind the mark`).toEqual([CLEAR, CLEAR])
      // The six sections in order, 12 pixels a side, then the utilities in theirs.
      expect(drawn.sections.map((s) => s.words), `${width}`).toEqual([...SECTION_WORDS])
      for (const s of drawn.sections) expect(s.padding, `${width}: ${s.words}`).toEqual(['12px', '12px'])
      expect(drawn.utilities.map((u) => u.words), `${width}`).toEqual([CHROME_NAMES.logIn, CHROME_NAMES.joinLca])
      // One row: every part inside the header, each after the one before it, and every word on one line.
      const parts = [drawn.brand, ...drawn.sections, ...drawn.utilities]
      for (const [i, p] of parts.entries()) {
        expect(p.top, `${width}: ${p.words} inside the header`).toBeGreaterThanOrEqual(drawn.header.top)
        expect(p.bottom, `${width}: ${p.words} inside the header`).toBeLessThanOrEqual(drawn.header.bottom)
        if (i > 0) expect(p.x, `${width}: ${p.words} after ${parts[i - 1].words}, not over it`).toBeGreaterThanOrEqual(parts[i - 1].right - 0.5)
      }
      for (const p of [...drawn.sections, ...drawn.utilities]) expect(p.wraps, `${width}: ${p.words} on one line`).toBe(false)
      // It keeps its height and its place at the top of the window when the page scrolls.
      await page.evaluate(() => window.scrollTo(0, 600))
      await frames(page)
      const scrolled = await rowAsDrawn(page)
      expect(scrolled.window.scrollY, `${width}: the page scrolled`).toBe(600)
      expect([scrolled.header.top, scrolled.header.height], `${width}: after the scroll`).toEqual([0, 64])
      expect(scrolled.sections.map((s) => Math.round(s.x)), `${width}: the sections where they were`).toEqual(drawn.sections.map((s) => Math.round(s.x)))
      seen[width] = { drawn, scrolled: scrolled.header }
    }
    await testInfo.attach('new-header-row.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on at 1280: the section a page is in carries aria-current="page" and the gold line at its foot, on /tournaments, /clubs, /scholastic, /news, /membership and /governance/minutes, and no section does on /; the line moves nothing in the row', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s sections')
    const pages: [string, string | null][] = [
      ['/', null],
      ['/tournaments', 'Tournaments'],
      ['/clubs', CHROME_NAMES.clubs],
      ['/scholastic', 'Scholastic'],
      ['/news', 'News'],
      ['/membership', 'Membership'],
      ['/governance/minutes', NEW_NAMES.about],
    ]
    let first: number[][] | null = null
    for (const [route, section] of pages) {
      await openHeader(page, route)
      const drawn = await rowAsDrawn(page)
      expect(drawn.sections.filter((s) => s.current === 'page').map((s) => s.words), route).toEqual(section === null ? [] : [section])
      for (const s of drawn.sections) expect(drawnShadows(s.line), `${route}: ${s.words}`).toEqual(s.current === 'page' ? [SECTION_LINE] : [])
      expect(drawn.header.height, route).toBe(64)
      // Every section where it stands on the home page, the current one too.
      const boxes = drawn.sections.map((s) => [Math.round(s.x), Math.round(s.width), Math.round(s.height)])
      if (first === null) first = boxes
      else expect(boxes, `${route}: the sections stand as they do on /`).toEqual(first)
    }
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 in forced colours, which draw no shadow: the section a page is in is underlined in place of its gold line, on /tournaments and /governance/minutes, and none is on /; a section under the pointer is underlined too; the underline moves nothing in the row, and outside forced colours no section is underlined', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s sections')
    // Outside forced colours the gold line marks the current section, and nothing is underlined.
    await openHeader(page, '/tournaments')
    for (const s of (await rowAsDrawn(page)).sections) {
      expect(s.underline, `${s.words}, outside forced colours`).toBe('none')
      expect(drawnShadows(s.line), `${s.words}, outside forced colours`).toEqual(s.current === 'page' ? [SECTION_LINE] : [])
    }
    await page.emulateMedia({ forcedColors: 'active' })
    // The pointer kept off the row, so no section is under it until the case puts it there.
    await page.mouse.move(640, 700)
    const pages: [string, string | null][] = [
      ['/', null],
      ['/tournaments', 'Tournaments'],
      ['/governance/minutes', NEW_NAMES.about],
    ]
    let first: number[][] | null = null
    const tournaments: Record<string, Buffer> = {}
    for (const [route, section] of pages) {
      await openHeader(page, route)
      const drawn = await rowAsDrawn(page)
      expect(drawn.sections.filter((s) => s.current === 'page').map((s) => s.words), route).toEqual(section === null ? [] : [section])
      for (const s of drawn.sections) {
        // Forced colours drop the gold line, so the current section is underlined instead.
        expect(drawnShadows(s.line), `${route}: ${s.words}, no shadow in forced colours`).toEqual([])
        expect(s.underline, `${route}: ${s.words}`).toBe(s.current === 'page' ? 'underline' : 'none')
      }
      const boxes = drawn.sections.map((s) => [Math.round(s.x), Math.round(s.width), Math.round(s.height)])
      if (first === null) first = boxes
      else expect(boxes, `${route}: the sections stand as they do on /`).toEqual(first)
      tournaments[route] = await siteHeader(page).getByRole('link', { name: 'Tournaments', exact: true }).screenshot()
    }
    // The underline is drawn: with no shadow left to tell them apart, Tournaments on its own page is not drawn as on /, and on a page of another section it is.
    expect(tournaments['/tournaments'].equals(tournaments['/']), 'Tournaments, underlined on /tournaments').toBe(false)
    expect(tournaments['/governance/minutes'].equals(tournaments['/']), 'Tournaments, not current on /governance/minutes').toBe(true)
    // A section under the pointer is underlined as well, since the hover's line is a shadow too.
    await openHeader(page, '/')
    const clubs = siteHeader(page).getByRole('link', { name: CHROME_NAMES.clubs, exact: true })
    expect(await clubs.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('none')
    await clubs.hover()
    await frames(page)
    expect(await clubs.evaluate((el) => getComputedStyle(el).textDecorationLine), 'Clubs under the pointer').toBe('underline')
    expect(drawnShadows(await clubs.evaluate((el) => getComputedStyle(el).boxShadow)), 'no shadow in forced colours').toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 on /governance/minutes, light and dark: a click opens the About menu, with aria-expanded and aria-controls naming its panel; its rows in their groups, Governance, Our history and Scoresheet scanner first, every one a link but Donate under Support LCA, a button never marked as the page, then LCA on Facebook ↗ under Follow LCA, 272 pixels wide with every row 44 pixels tall and its right edge on the More button\'s (decision 123), Minutes marked "You are here", rgb(112, 87, 24) on rgb(243, 238, 220) at 13 pixels and weight 600 in the light look, and in the menu\'s ink in dark mode, on a white or a #1a2744 ground; a hover opens nothing; a click outside and a change of page close it', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s About menu')
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await openHeader(page, '/about/minutes')
      const about = aboutButton(page)
      const panel = aboutPanel(page)
      await expect(about).toHaveAttribute('aria-current', 'page')
      await expect(about).toHaveAttribute('aria-expanded', 'false')
      expect(await about.getAttribute('aria-controls'), `${scheme}: no panel to name while it is shut`).toBeNull()
      expect(await about.getAttribute('aria-haspopup')).toBeNull()
      // A hover opens nothing.
      await about.hover()
      await page.waitForTimeout(300)
      await expect(about).toHaveAttribute('aria-expanded', 'false')
      await expect(panel).toHaveCount(0)
      // A click opens it, and the button names the panel it shows.
      await about.click()
      await expect(about).toHaveAttribute('aria-expanded', 'true')
      await expect(panel).toBeVisible()
      expect(await about.getAttribute('aria-controls')).toBe(await panel.getAttribute('id'))
      const rows = await rowsOf(panel)
      // The rows in their groups, every one a link, then Donate, the Support LCA group's one row, a button that opens the donation dialog.
      expect(rows.map((r) => [r.words, r.href]), scheme).toEqual([...ABOUT_ROWS.map(([words, href]) => [words, href]), [NEW_NAMES.donate, null], [...SPONSOR_ROW], [...FACEBOOK_ROW]])
      expect(rows.filter((r) => r.kind !== 'a').map((r) => r.words), `${scheme}: Donate the one button among the rows`).toEqual([NEW_NAMES.donate])
      expect(rows.at(-3), `${scheme}: Donate, never marked as the page`).toEqual({ words: NEW_NAMES.donate, href: null, current: null, kind: 'button' })
      // The panel's box: 272 pixels, its right edge on the button's, inside the window, every row a 44 pixel target.
      const box = await panel.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const b = el.parentElement!.querySelector('button')!.getBoundingClientRect()
        return { width: r.width, right: r.right, buttonRight: b.right, left: r.left, window: innerWidth, rows: [...el.querySelectorAll('li > a, li > button')].map((c) => c.getBoundingClientRect().height) }
      })
      expect(box.width, `${scheme}: the panel's width`).toBe(272)
      expect(Math.abs(box.right - box.buttonRight), `${scheme}: right aligned under More`).toBeLessThanOrEqual(1)
      expect(box.left, `${scheme}: inside the window`).toBeGreaterThanOrEqual(0)
      expect(box.right, `${scheme}: inside the window`).toBeLessThanOrEqual(box.window)
      for (const height of box.rows) expect(height, `${scheme}: a row's height`).toBeGreaterThanOrEqual(44)
      await expect(panel.locator('[data-slot="about-menu-group"]'), `${scheme}: the group headings`).toHaveText([...ABOUT_GROUPS])
      expect(rows.filter((r) => r.current === 'page').map((r) => r.words), `${scheme}: the one current row`).toEqual(['Governance'])
      const facebook = panel.getByRole('link', { name: FACEBOOK_ROW[0] })
      await expect(facebook).toHaveAttribute('href', FACEBOOK_ROW[1])
      await expect(facebook).toHaveAttribute('target', '_blank')
      // The current row's name is its title alone: "You are here" is for the eye, and aria-current says it to a screen reader.
      await expect(panel.getByRole('link', { name: 'Governance', exact: true })).toHaveAttribute('aria-current', 'page')
      const here = await panel.locator('[aria-current="page"]').evaluate((row) => {
        const words = row.querySelector('[aria-hidden="true"]')!
        const s = getComputedStyle(words)
        const menu = row.closest('[data-slot="about-menu"]')!
        return {
          words: words.textContent?.trim(), colour: s.color, size: s.fontSize, weight: s.fontWeight,
          row: getComputedStyle(row).backgroundColor, ground: getComputedStyle(menu).backgroundColor, ink: getComputedStyle(menu).color,
        }
      })
      seen[scheme] = { rows, here }
      expect(here.words).toBe('You are here')
      expect([here.size, here.weight], scheme).toEqual(['13px', '600'])
      if (scheme === 'light') {
        expect([here.colour, here.row, here.ground]).toEqual([HERE_WORDS, HERE_ROW, WHITE])
      } else {
        // In dark mode the row takes the look's muted ground and the words the menu's ink, never the gold.
        expect(here.colour, 'the menu\'s ink').toBe(here.ink)
        expect(here.row).not.toBe(HERE_ROW)
        expect(here.ground).toBe(RAISED_DARK)
      }
      expect(ratio(here.colour, here.row), scheme).toBeGreaterThanOrEqual(4.5)
      // A click outside closes it.
      await page.mouse.click(8, 500)
      await expect(about).toHaveAttribute('aria-expanded', 'false')
      await expect(panel).toHaveCount(0)
      // A change of page closes it: opened on /clubs once that page has arrived, it is shut once Back returns to the minutes.
      const clubs = siteHeader(page).getByRole('link', { name: CHROME_NAMES.clubs, exact: true })
      await clubs.click()
      await expect(page).toHaveURL(/\/clubs$/)
      await expect(clubs, 'the header drawn for /clubs').toHaveAttribute('aria-current', 'page')
      await about.click()
      await expect(about).toHaveAttribute('aria-expanded', 'true')
      await page.goBack()
      await expect(page).toHaveURL(/\/about\/minutes$/)
      await expect(about, 'the header drawn for the minutes again').toHaveAttribute('aria-current', 'page')
      await expect(about).toHaveAttribute('aria-expanded', 'false')
      await expect(panel).toHaveCount(0)
    }
    await testInfo.attach('about-menu.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 on /governance/minutes: the About menu by keyboard, Enter and Space toggle it, ArrowDown opens it on its first row and ArrowUp on its last, the arrow keys move through its rows and wrap, Home and End reach the first and the last, Esc closes it and gives the focus back to About, a second ArrowUp from the last row reaches Donate, and Tab past its last row closes it and reaches Log in', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s About menu')
    await openHeader(page, '/about/minutes')
    const about = aboutButton(page)
    const panel = aboutPanel(page)
    const row = (name: string) => panel.getByRole('link', { name, exact: true })
    const [first, second, last] = [row(ABOUT_ROWS[0][0]), row(ABOUT_ROWS[1][0]), row(FACEBOOK_ROW[0])]
    await keyboardFocus(page, about)
    for (const key of ['Enter', 'Space'] as const) {
      await page.keyboard.press(key)
      await expect(about, `${key} opens it`).toHaveAttribute('aria-expanded', 'true')
      await expect(panel).toBeVisible()
      await expect(about, `${key} leaves the focus on About`).toBeFocused()
      await page.keyboard.press(key)
      await expect(about, `${key} shuts it`).toHaveAttribute('aria-expanded', 'false')
      await expect(panel).toHaveCount(0)
    }
    await page.keyboard.press('ArrowDown')
    await expect(first, 'ArrowDown opens it on its first row').toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(second).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(first).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(last, 'ArrowUp from the first row goes round to the last').toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(first, 'ArrowDown from the last row goes round to the first').toBeFocused()
    await page.keyboard.press('End')
    await expect(last).toBeFocused()
    await page.keyboard.press('Home')
    await expect(first).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(about).toHaveAttribute('aria-expanded', 'false')
    await expect(about, 'Esc gives the focus back to About').toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(last, 'ArrowUp opens it on its last row').toBeFocused()
    // The row above the Facebook row is Become a sponsor (W05) and the one above that Donate, the Support LCA group's two: About, then ArrowUp thrice.
    await page.keyboard.press('ArrowUp')
    await expect(panel.getByRole('link', { name: SPONSOR_ROW[0], exact: true }), 'a second ArrowUp reaches Become a sponsor').toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(panel.getByRole('button', { name: NEW_NAMES.donate }), 'a third ArrowUp reaches Donate').toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(last).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(siteHeader(page).getByRole('link', { name: CHROME_NAMES.logIn }), 'Tab goes on in the page\'s order, to Log in').toBeFocused()
    await expect(about).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).toHaveCount(0)
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 by 800, signed out: as the row gets tighter its one step is the two-line name, hidden while the brand link keeps its name; Donate is never in the bar but the About menu\'s Support LCA row above LCA on Facebook ↗ at both levels, where it opens the donation dialog; no section, Log in or Join LCA leaves the bar, and the window and the header\'s height stay as they were', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s squeeze')
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    const words = siteHeader(page).locator('[data-slot="site-header-name"]')
    const steps: { spacing: number; name: boolean }[] = []
    /** The About menu at a level: its rows end with Donate, a button above the Facebook row, which opens the one dialog and gives the focus back to About. */
    const donateInTheMenu = async (at: string) => {
      await aboutButton(page).click()
      const panel = aboutPanel(page)
      await expect(panel).toBeVisible()
      const rows = await rowsOf(panel)
      expect(rows.map((r) => r.words), at).toEqual([...ABOUT_ROWS.map(([title]) => title), NEW_NAMES.donate, SPONSOR_ROW[0], FACEBOOK_ROW[0]])
      expect(rows.at(-3)?.kind, at).toBe('button')
      await expect(panel.getByRole('link', { name: FACEBOOK_ROW[0] })).toBeVisible()
      await panel.getByRole('button', { name: NEW_NAMES.donate }).click()
      const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
      await expect(dialog).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(aboutButton(page), `${at}: the focus back on About, whose row opened it`).toBeFocused()
    }
    let triedHidden = false
    let after = 0
    // The row made tighter a pixel of letter spacing at a time on its two-line name, the window and the header as they are.
    for (let spacing = 0; spacing <= 60 && after < 3; spacing++) {
      await words.evaluate((el, px) => {
        ;(el as HTMLElement).style.letterSpacing = `${px}px`
      }, spacing)
      await frames(page)
      await frames(page)
      const now = await squeezeAsDrawn(page)
      steps.push({ spacing, name: now.name })
      const at = `at ${spacing} pixels of letter spacing`
      expect(now.window, at).toEqual({ width: 1280, height: 800 })
      expect(now.height, at).toBe(64)
      expect(now.fits, `${at}: nothing runs past the header`).toBe(true)
      expect(now.sections, `${at}: all six sections in the bar`).toBe(6)
      expect(now.account, `${at}: Log in and Join LCA in the bar`).toEqual([CHROME_NAMES.logIn, CHROME_NAMES.joinLca])
      await expect(siteHeader(page).getByRole('button', { name: NEW_NAMES.donate }), `${at}: no Donate in the bar`).toHaveCount(0)
      // With everything in the bar, Donate is the About menu's last row (decision 68).
      if (spacing === 0) await donateInTheMenu(`${at}, everything in the bar`)
      if (!now.name) {
        // The name is hidden; the link keeps its name and its mark, and Donate is still the menu's last row.
        await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
        await expect(rookMark(page)).toBeVisible()
        if (!triedHidden) {
          triedHidden = true
          await donateInTheMenu(`${at}, the name hidden`)
        }
        after++
      }
    }
    await testInfo.attach('squeeze-steps.json', { body: JSON.stringify(steps, null, 2), contentType: 'application/json' })
    // The order: everything in the bar, then the name hidden, and never back while the row stays tight.
    const levels = steps.map((s) => (s.name ? 0 : 1))
    expect(levels[0], 'everything in the bar at first').toBe(0)
    expect(levels, 'the name never comes back while the row stays tight').toEqual([...levels].sort((a, b) => a - b))
    expect(new Set(levels)).toEqual(new Set([0, 1]))
    expect(triedHidden).toBe(true)
    expect(external).toEqual([])
  })

  /** What the slot after Log in or My LCA holds, by the person's membership, in the words of each test's name. */
  const SLOT_WORDS = {
    'signed-out': 'Join LCA, the gold button, last in the row',
    'active-member': 'no Join LCA and no Renew',
    'renews-soon': 'no Join LCA and no Renew',
    'expired-member': 'nothing while the member loads, then Renew, the gold button, last in the row',
  } as const
  for (const key of ['signed-out', 'active-member', 'renews-soon', 'expired-member'] as const) {
    const person = navPersona(key)
    test(`a11y-on at 1280, ${person.title}: ${SLOT_WORDS[key]}`, async ({ page, external, baseURL }, testInfo) => {
      only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [1280], 'the new header\'s join slot')
      const own = new URL(baseURL!).origin
      const visit = await signInAs(page, person, baseURL!)
      const joinLca = siteHeader(page).getByRole('link', { name: CHROME_NAMES.joinLca })
      const renew = siteHeader(page).getByRole('link', { name: NEW_NAMES.renew })
      const slot = key === 'signed-out' ? joinLca : key === 'expired-member' ? renew : null
      const holding = key === 'expired-member'
      let release = () => {}
      if (holding) {
        // The member's answers held at first: nothing in the slot while the member loads.
        const held = new Promise<void>((resolve) => (release = resolve))
        await page.route(
          (url) => url.origin === own && (url.pathname === '/api/me' || url.pathname === '/api/board/my-seats'),
          async (route) => {
            await held
            await route.fallback()
          },
        )
      }
      await page.goto('/')
      if (person.user) {
        await expect(myLcaControl(page), visit.notRead).toBeVisible()
        if (holding) {
          await expect(joinLca, 'while the member loads').toHaveCount(0)
          await expect(renew, 'while the member loads').toHaveCount(0)
          release()
        }
        await waitForMemberAnswers(visit)
      }
      await expect(joinLca).toHaveCount(slot === joinLca ? 1 : 0)
      await expect(renew).toHaveCount(slot === renew ? 1 : 0)
      if (slot !== null) {
        await expect(slot).toHaveAttribute('href', '/membership')
        const drawn = await slot.evaluate((el) => {
          const s = getComputedStyle(el)
          const before = el.previousElementSibling
          return { fill: s.backgroundColor, words: s.color, last: el.nextElementSibling === null, after: before ? before.getBoundingClientRect().right <= el.getBoundingClientRect().left : false }
        })
        expect(drawn, key).toEqual({ fill: GOLD, words: NAVY, last: true, after: true })
      }
      expect(visit.apiErrors).toEqual([])
      expect(external).toEqual([])
    })
  }

  for (const key of ['active-member', 'director', 'admin'] as const) {
    const person = navPersona(key)
    test(`a11y-on at 1280, ${person.title}: My LCA is one link to the dashboard with no menu, a Log out button stands apart past a thin divider, and Log out from the keyboard signs the person out and goes to the home page (decision 121)`, async ({ page, external, baseURL }, testInfo) => {
      only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [1280], 'the new header\'s My LCA link and Log out')
      const visit = await signInAs(page, person, baseURL!)
      await page.goto('/tournaments')
      const myLca = myLcaControl(page)
      await expect(myLca, visit.notRead).toBeVisible()
      await waitForMemberAnswers(visit)
      await expect(siteHeader(page).getByRole('link', { name: CHROME_NAMES.logIn })).toHaveCount(0)
      // One link, no menu: no aria-expanded, no panel, and the person's other rows are not in the header.
      await expect(myLca).toHaveAttribute('href', '/dashboard')
      await expect(myLca).not.toHaveAttribute('aria-expanded', /.*/)
      await expect(myLcaPanel(page)).toHaveCount(0)
      const logOut = siteHeader(page).getByRole('button', { name: NEW_NAMES.logOut })
      await expect(logOut).toBeVisible()
      // 14 pixels of light gray blue on the navy in an outlined button 44 pixels high, a thin divider and a wide space before it.
      const look = await logOut.evaluate((el) => {
        const s = getComputedStyle(el)
        const divider = el.previousElementSibling as HTMLElement
        const d = getComputedStyle(divider)
        return { size: s.fontSize, height: el.getBoundingClientRect().height, gap: el.getBoundingClientRect().left - divider.getBoundingClientRect().right, divider: [d.width, d.height, divider.getAttribute('aria-hidden')] }
      })
      expect(look.size).toBe('14px')
      expect(look.gap).toBeGreaterThanOrEqual(16)
      expect(look.height).toBeGreaterThanOrEqual(44)
      expect(look.divider).toEqual(['1px', '22px', 'true'])
      // Tab reaches My LCA, then Log out; Enter signs out and goes to the home page.
      await keyboardFocus(page, myLca)
      await page.keyboard.press('Tab')
      await expect(logOut).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(new URL('/', baseURL).href)
      await expect(siteHeader(page).getByRole('link', { name: CHROME_NAMES.logIn })).toBeVisible()
      await expect(myLca).toHaveCount(0)
      expect(await sessionInPage(page)).toBeNull()
      expect(visit.apiErrors).toEqual([])
      expect(external).toEqual([])
    })
  }

  test('a11y-on at 1280, signed out: Log in on /tournaments?when=weekend#list hands /login that whole address, path, query and hash, as the page to come back to, and /login keeps it', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s Log in')
    const address = '/tournaments?when=weekend#list'
    await openHeader(page, address)
    const here = new URL(page.url())
    expect(`${here.pathname}${here.search}${here.hash}`).toBe(address)
    const logIn = siteHeader(page).getByRole('link', { name: CHROME_NAMES.logIn })
    await logIn.click()
    await expect(page).toHaveURL(/\/login$/)
    // The router keeps a location's state in the page's history entry, under usr.
    const handed = () => page.evaluate(() => (window.history.state as { usr?: unknown } | null)?.usr ?? null)
    expect(await handed()).toEqual({ from: address })
    // On /login itself, Log in keeps the page it was handed.
    await logIn.click()
    await expect(page).toHaveURL(/\/login$/)
    expect(await handed()).toEqual({ from: address })
    expect(external).toEqual([])
  })

  test('a11y-on at 1280: Donate, the About menu\'s Support LCA row and in no other place in the bar, reached by the keyboard with About and ArrowUp thrice, opens today\'s donation dialog on Enter, drawn once, and Esc closes it with nothing sent and the focus back on About', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s Donate')
    const sent: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/donations')) sent.push(`${request.method()} ${request.url()}`)
    })
    await openQuiet(page, '/')
    await expect(siteHeader(page).getByRole('button', { name: NEW_NAMES.donate }), 'no Donate in the bar').toHaveCount(0)
    await expect(siteHeader(page).getByRole('link', { name: NEW_NAMES.donate }), 'no Donate in the bar').toHaveCount(0)
    const about = aboutButton(page)
    await keyboardFocus(page, about)
    // ArrowUp opens the menu on its last row, LCA on Facebook ↗; the row above it is Become a sponsor, and the one above that is Donate.
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    const donate = aboutPanel(page).getByRole('button', { name: NEW_NAMES.donate })
    await expect(donate).toBeFocused()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(aboutPanel(page), 'the menu closed as its row was pressed').toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Donate $25' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(about).toBeFocused()
    expect(sent, 'nothing sent').toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on: the new header writes --header-h, 64 pixels at 1280, which the page\'s scroll padding reads, so a link reached by Tab under the header is scrolled clear of it; at 390, where today\'s header stands in, nothing writes it', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    const root = () =>
      page.evaluate(() => ({
        written: document.documentElement.style.getPropertyValue('--header-h'),
        padding: getComputedStyle(document.documentElement).scrollPaddingTop,
      }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    await ifNew(testInfo, 'header', 1280, 'the new header\'s height on the root, and a link under it reached by Tab', async () => {
      expect(await root()).toEqual({ written: '64px', padding: '64px' })
      // A link of the main well down the page, and the control before it in the page's order.
      const picked = await page.evaluate(() => {
        const stops = [...document.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
          .filter((el) => el.getClientRects().length > 0)
        // Down the page, and not so far down that the page cannot scroll it up under the header.
        const room = document.documentElement.scrollHeight - window.innerHeight
        const fits = (el: HTMLElement) => {
          const top = el.getBoundingClientRect().top + window.scrollY
          return el.matches('main a[href]') && top > 300 && top < room
        }
        const at = stops.findLastIndex(fits)
        if (at < 1) return null
        stops[at].setAttribute('data-tab-target', '')
        stops[at - 1].setAttribute('data-tab-before', '')
        return (stops[at].textContent ?? '').replace(/\s+/g, ' ').trim()
      })
      expect(picked, 'a link in the main, down the page').not.toBeNull()
      const target = page.locator('[data-tab-target]')
      /** Puts the link under the header, reaches it by Tab from the control before it, and says where it is then drawn. */
      const reach = async () => {
        await target.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 16))
        expect(await target.evaluate((el) => el.getBoundingClientRect().top), 'the link under the header').toBeLessThan(64)
        await page.locator('[data-tab-before]').evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
        await page.keyboard.press('Tab')
        await expect(target).toBeFocused()
        return target.evaluate((el, site) => ({ top: el.getBoundingClientRect().top, under: document.querySelector(site.header)!.getBoundingClientRect().bottom }), SITE)
      }
      // With the padding taken off for a moment, the link is left under the header: the measure sees what the padding does.
      await page.evaluate(() => document.documentElement.style.setProperty('scroll-padding-top', '0px'))
      const unpadded = await reach()
      expect(unpadded.top, 'with no scroll padding, the link is left under the header').toBeLessThan(unpadded.under)
      await page.evaluate(() => document.documentElement.style.removeProperty('scroll-padding-top'))
      expect(await root()).toEqual({ written: '64px', padding: '64px' })
      const padded = await reach()
      await testInfo.attach('scrolled-clear.json', { body: JSON.stringify({ picked, unpadded, padded }, null, 2), contentType: 'application/json' })
      // The page scrolls by whole pixels, so the link's top can sit half a pixel short of the header's foot.
      expect(padded.top, `"${picked}" is drawn below the header`).toBeGreaterThanOrEqual(padded.under - 1)
    })
    // Below 1024 pixels today's header stands in and writes nothing: the new header takes its height off as it goes.
    await page.setViewportSize({ width: 390, height: 844 })
    await frames(page)
    await ifToday(testInfo, 'header', 390, 'today\'s header at 390 pixels, which writes no --header-h', async () => {
      await expect(siteHeader(page)).toHaveCount(1)
      expect(await root(), 'after the window narrows').toEqual({ written: '', padding: '0px' })
      await openQuiet(page, '/')
      expect(await root(), 'a page opened at 390 pixels').toEqual({ written: '', padding: '0px' })
    })
    expect(external).toEqual([])
  })

  test('a11y-on below 1024 pixels: today\'s header stands in, at 390 with its menu button and the drawer that marks the page it is on, and at 768 with Tournaments and Clubs in the bar, the rook mark at both', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the chrome is on on a11y-on, where today\'s header stands in below 1024 pixels')
    onlyToday(testInfo, 'header', [390, 768], 'today\'s header, which stands in below 1024 pixels until the tablet header and the app bar are built')
    // Today's Clubs link, found by the page it opens: the bar's, or the drawer's once it is open.
    const clubs = siteHeader(page).locator('a[href="/clubs"]:visible')
    const marked = siteHeader(page).locator('[aria-current="page"]:visible')
    await page.setViewportSize({ width: 390, height: 844 })
    await openHeader(page, '/clubs')
    await expect(siteHeader(page)).toHaveCount(1)
    await expect(rookMark(page)).toBeVisible()
    await siteHeader(page).getByRole('button', { name: OPEN_MENU }).click()
    await expect(clubs).toBeVisible()
    await expect(clubs).toHaveAttribute('aria-current', 'page')
    await expect(marked, '390: the one link marked, in the drawer').toHaveCount(1)
    await page.setViewportSize({ width: 768, height: 1024 })
    await openHeader(page, '/clubs')
    await expect(siteHeader(page)).toHaveCount(1)
    await expect(rookMark(page)).toBeVisible()
    await expect(siteHeader(page).getByRole('link', { name: 'Tournaments', exact: true })).toBeVisible()
    await expect(clubs).toBeVisible()
    await expect(clubs).toHaveAttribute('aria-current', 'page')
    await expect(marked, '768: the one link marked, in the bar').toHaveCount(1)
    expect(external).toEqual([])
  })

  test('a11y-off: today\'s header marks the page it is on with aria-current, in the bar and the More menu at 1280 and in the drawer at 390, and marks nothing on /', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    onlyToday(testInfo, 'header', [1280, 390], 'today\'s header, its More menu and its drawer')
    // Today's Clubs link, found by the page it opens: the bar's, or the drawer's once it is open.
    const clubs = siteHeader(page).locator('a[href="/clubs"]:visible')
    const marked = siteHeader(page).locator('[aria-current="page"]:visible')
    await page.setViewportSize({ width: 1280, height: 800 })
    await openHeader(page, '/')
    await expect(siteHeader(page).locator('[aria-current]')).toHaveCount(0)
    await openHeader(page, '/clubs')
    await expect(clubs).toHaveAttribute('aria-current', 'page')
    await expect(marked, '1280: the one link marked, in the bar').toHaveCount(1)
    await openHeader(page, '/support')
    await expect(siteHeader(page).locator('[aria-current]'), 'the More menu shut: nothing marked in the bar').toHaveCount(0)
    await siteHeader(page).getByRole('button', { name: TODAYS_NAMES.more }).hover()
    await expect(siteHeader(page).getByRole('menuitem', { name: 'Support' })).toHaveAttribute('aria-current', 'page')
    await expect(marked, '1280: the one row marked, in the More menu').toHaveCount(1)
    await page.setViewportSize({ width: 390, height: 844 })
    await openHeader(page, '/clubs')
    await siteHeader(page).getByRole('button', { name: OPEN_MENU }).click()
    await expect(clubs).toBeVisible()
    await expect(clubs).toHaveAttribute('aria-current', 'page')
    await expect(marked, '390: the one link marked, in the drawer').toHaveCount(1)
    expect(external).toEqual([])
  })
})

// ── The new desktop header at its edges ────────────────────────────────────

/** Every finding axe makes, one line each, for the report. */
function axeFindings(results: Awaited<ReturnType<AxeBuilder['analyze']>>): string[] {
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

/** The WCAG 2.0 to 2.2 A and AA rules, as the brand and smoke specs run them. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** Which header is drawn and what it writes on the page's root: the header's data-slot, --header-h and the scroll padding. */
function headerState(page: Page) {
  return page.evaluate((site) => {
    const header = document.querySelector(site.header)
    return {
      slot: header?.getAttribute('data-slot') ?? null,
      written: document.documentElement.style.getPropertyValue('--header-h'),
      padding: getComputedStyle(document.documentElement).scrollPaddingTop,
    }
  }, SITE)
}

/**
 * The row's level as drawn, 0 with the two-line name and 1 with it hidden,
 * and its room by the layout's own measure: the free space the utilities'
 * auto margin takes up, how far the utilities run past the row's padding,
 * and the name's width while it is drawn.
 */
function rowRoom(page: Page) {
  return page.evaluate((site) => {
    const header = document.querySelector(site.header)!
    const row = header.querySelector('[data-slot="site-header-row"]') as HTMLElement
    const name = header.querySelector('[data-slot="site-header-name"]') as HTMLElement
    // The brand's side column holds the brand link and, with siteSearch on, the Search link beside it (WS02 step 10).
    const brand = (header.querySelector('[data-slot="site-header-start"]') ?? header.querySelector('[data-slot="site-header-brand"]')) as HTMLElement
    const nav = header.querySelector('[data-slot="site-header-sections"]') as HTMLElement
    const utilities = row.lastElementChild as HTMLElement
    const style = getComputedStyle(row)
    const end = row.getBoundingClientRect().right - parseFloat(style.paddingRight)
    const room = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const gap = parseFloat(style.columnGap)
    const width = (el: Element) => el.getBoundingClientRect().width
    // The sections sit at the bar's center: each side column is as wide as the wider of the brand and the account, so what is
    // free is, for one side, half of what the sections and their two gaps leave, less the wider of the two.
    const side = (room - width(nav) - 2 * gap) / 2
    return {
      level: name.hidden ? 1 : 0,
      free: side - Math.max(width(brand), width(utilities)),
      over: utilities.getBoundingClientRect().right - end,
      name: width(name),
      // The width the name takes when the brand fills the side column exactly: the one step's edge, whichever side is wider before it.
      edge: side - (width(brand) - (name.hidden ? 0 : width(name))),
    }
  }, SITE)
}

test.describe('the new desktop header at its edges', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a11y-on: the window narrowed below 1024 pixels and widened again swaps the two headers in place, with no new page load and one banner at a time, and --header-h is written only while the new header is drawn', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280, 1024], 'the new header at 1280 pixels and drawn again at 1024')
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    // A mark on the page itself, which a new page load would lose.
    await page.evaluate(() => ((window as unknown as { fxSamePage: boolean }).fxSamePage = true))
    await expect(siteHeader(page)).toHaveCount(1)
    expect(await headerState(page)).toEqual({ slot: 'site-header', written: '64px', padding: '64px' })
    await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
    // A pixel under 1024: the new header goes, and takes its height with it.
    await page.setViewportSize({ width: 1023, height: 800 })
    await expect(siteHeader(page)).toHaveCount(1)
    await ifToday(testInfo, 'header', 1023, 'today\'s header standing in at 1023 pixels, which writes no --header-h', async () => {
      await expect(siteHeader(page)).not.toHaveAttribute('data-slot', 'site-header')
      await expect(siteHeader(page).getByRole('button', { name: OPEN_MENU })).toBeVisible()
      expect(await headerState(page)).toEqual({ slot: null, written: '', padding: '0px' })
    })
    // At 1024 the new header is back, drawn in the same page.
    await page.setViewportSize({ width: 1024, height: 800 })
    await expect(siteHeader(page)).toHaveAttribute('data-slot', 'site-header')
    await expect(siteHeader(page)).toHaveCount(1)
    await expect.poll(() => headerState(page)).toEqual({ slot: 'site-header', written: '64px', padding: '64px' })
    await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
    await expect(rookMark(page)).toHaveCount(1)
    expect(await page.evaluate(() => (window as unknown as { fxSamePage?: boolean }).fxSamePage), 'the same page, never loaded again').toBe(true)
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 on /governance/minutes, signed out, light and dark: axe finds nothing in the header with the About menu open', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s About menu')
    const report: string[] = []
    const found: string[] = []
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await openHeader(page, '/about/minutes')
      const about = siteHeader(page).getByRole('button', { name: NEW_NAMES.about })
      await about.click()
      await expect(about).toHaveAttribute('aria-expanded', 'true')
      await expect(siteHeader(page).locator('[data-slot="about-menu"]')).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include(SITE.header).analyze()
      report.push(`axe on the header with the About menu open (${scheme}): ${results.passes.length} rules passed, ${results.violations.length} with findings.`)
      found.push(...axeFindings(results).map((f) => `${scheme}: ${f}`))
      // The rules a menu of links and its colours must pass were run, not left out.
      const ran = new Set([...results.passes, ...results.incomplete, ...results.inapplicable].map((r) => r.id))
      for (const rule of ['color-contrast', 'link-name', 'button-name', 'aria-valid-attr-value', 'aria-allowed-attr', 'target-size']) expect(ran, `${scheme}: ${rule}`).toContain(rule)
    }
    console.log(report.join('\n'))
    expect(found, report.join('\n')).toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on at 1280, signed in as an LCA admin, light and dark: axe finds nothing in the header with My LCA and Log out', async ({ page, external, baseURL }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s My LCA menu')
    const visit = await signInAs(page, navPersona('admin'), baseURL!)
    const report: string[] = []
    const found: string[] = []
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/tournaments')
      const myLca = myLcaControl(page)
      await expect(myLca, visit.notRead).toBeVisible()
      await waitForMemberAnswers(visit)
      await page.evaluate(() => document.fonts.ready)
      // The desktop's signed-in account has no menu to open since decision 121: the link and the Log out button are in the header.
      await expect(siteHeader(page).getByRole('button', { name: NEW_NAMES.logOut })).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include(SITE.header).analyze()
      report.push(`axe on the signed-in header with My LCA and Log out (${scheme}): ${results.passes.length} rules passed, ${results.violations.length} with findings.`)
      found.push(...axeFindings(results).map((f) => `${scheme}: ${f}`))
      const ran = new Set([...results.passes, ...results.incomplete, ...results.inapplicable].map((r) => r.id))
      for (const rule of ['color-contrast', 'link-name', 'button-name']) expect(ran, `${scheme}: ${rule}`).toContain(rule)
    }
    console.log(report.join('\n'))
    expect(found, report.join('\n')).toEqual([])
    expect(visit.apiErrors).toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on at 1280, signed out: Donate\'s dialog, given an amount, asks for one checkout and moves this very tab to the payment page, opening no window and no new page', async ({ page, external, baseURL }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s Donate')
    const own = new URL(baseURL!).origin
    // The checkout answered in the browser, with a made-up payment page of the site's own address, so nothing is written and nothing outside is asked.
    const paymentUrl = `${own}/fx-payment-page?session=fx-donation`
    const asked: string[] = []
    await page.route(
      (url) => url.origin === own && url.pathname === '/api/donations/checkout',
      (route) => {
        asked.push(`${route.request().method()} ${route.request().postData() ?? ''}`)
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ paymentId: 'fx-pay-browser', paymentUrl }) })
      },
    )
    await page.route(
      (url) => url.origin === own && url.pathname === '/fx-payment-page',
      (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Payment</title><h1>A made-up payment page</h1></html>' }),
    )
    // Every window.open the page makes is counted, on whatever page it is.
    let opened = 0
    await page.exposeFunction('fxWindowOpened', () => {
      opened++
    })
    await page.addInitScript(() => {
      const open = window.open.bind(window)
      window.open = (...args: Parameters<typeof window.open>) => {
        void (window as unknown as { fxWindowOpened: () => Promise<void> }).fxWindowOpened()
        return open(...args)
      }
    })
    const popups: string[] = []
    page.on('popup', (popup) => popups.push(popup.url()))
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    await pressDonate(page)
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Donate $25' }).click()
    await page.waitForURL(paymentUrl)
    await expect(page.getByRole('heading', { level: 1, name: 'A made-up payment page' })).toBeVisible()
    expect(page.url()).toBe(paymentUrl)
    expect(asked).toEqual(['POST {"amount":25}'])
    expect(opened, 'window.open').toBe(0)
    expect(popups, 'new pages').toEqual([])
    expect(page.context().pages()).toHaveLength(1)
    expect(external).toEqual([])
  })

  test('a11y-on at 1280, signed out: Esc pressed while Donate\'s checkout is asked for closes the dialog, and when the answer comes this tab stays where it is; opened again, the dialog has its amount and its button back, and Continue then moves the tab to the payment page', async ({ page, external, baseURL }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s Donate')
    const own = new URL(baseURL!).origin
    // The checkouts answered in the browser, with a made-up payment page of the site's own address, so nothing is written and nothing outside is asked.
    const paymentUrl = `${own}/fx-payment-page?session=fx-donation-again`
    const asked: string[] = []
    const shown: string[] = []
    // The first checkout is held until the donor has closed the dialog; the next is answered at once.
    let answerFirst!: () => void
    const firstHeld = new Promise<void>((resolve) => {
      answerFirst = resolve
    })
    await page.route(
      (url) => url.origin === own && url.pathname === '/api/donations/checkout',
      async (route) => {
        asked.push(`${route.request().method()} ${route.request().postData() ?? ''}`)
        if (asked.length === 1) await firstHeld
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ paymentId: `fx-pay-held-${asked.length}`, paymentUrl }) })
      },
    )
    await page.route(
      (url) => url.origin === own && url.pathname === '/fx-payment-page',
      (route) => {
        shown.push(route.request().url())
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Payment</title><h1>A made-up payment page</h1></html>' })
      },
    )
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    const home = page.url()
    await pressDonate(page)
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Donate $25' }).click()
    await expect(dialog.getByRole('button', { name: 'Starting checkout…' })).toBeDisabled()
    // The donor changes their mind while the checkout is asked for.
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(aboutButton(page), 'the focus back on About, whose Donate row opened the dialog').toBeFocused()
    const answered = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/donations/checkout')
    answerFirst()
    await answered
    // Opened again from the About menu, the button comes back once the answer has been taken in, and the tab never left.
    await pressDonate(page)
    await expect(dialog.getByRole('button', { name: 'Donate $25' })).toBeEnabled()
    await expect(dialog.getByRole('radio', { name: '$25' })).toBeChecked()
    expect(page.url(), 'this tab stayed where it was').toBe(home)
    expect(shown, 'the payment page, never asked for').toEqual([])
    // A new press asks again, and this time the tab goes to the payment page.
    await dialog.getByRole('button', { name: 'Donate $25' }).click()
    await page.waitForURL(paymentUrl)
    await expect(page.getByRole('heading', { level: 1, name: 'A made-up payment page' })).toBeVisible()
    expect(asked).toEqual(['POST {"amount":25}', 'POST {"amount":25}'])
    expect(shown).toEqual([paymentUrl])
    expect(page.context().pages()).toHaveLength(1)
    expect(external).toEqual([])
  })

  // With Search beside the brand (WS02 step 10) the name is hidden from the start at 1024, so the name's step is read at 1280.
  for (const [key, width] of [['signed-out', 1280], ['expired-member', 1280]] as const) {
    const person = navPersona(key)
    test(`a11y-on at ${width} by 800, ${person.title}: the row gives way exactly where its parts stop fitting inside its padding, by the layout's own measure, half a pixel either side of its one step, the name's, with no Donate in the bar`, async ({ page, external, baseURL }, testInfo) => {
      only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [width], 'the new header\'s squeeze')
      await page.setViewportSize({ width, height: 800 })
      const visit = person.user ? await signInAs(page, person, baseURL!) : null
      await page.goto('/')
      await expect(siteHeader(page)).toBeVisible()
      if (visit) {
        await expect(siteHeader(page).getByRole('link', { name: NEW_NAMES.renew }), visit.notRead).toBeVisible()
        await waitForMemberAnswers(visit)
      }
      await page.evaluate(() => document.fonts.ready)
      await frames(page)
      const name = siteHeader(page).locator('[data-slot="site-header-name"]')
      /** Gives the two-line name a width of its own, the window and everything else as they are, and waits for the row to answer. */
      const widen = async (px: number) => {
        await name.evaluate((el, w) => {
          ;(el as HTMLElement).style.width = `${w}px`
        }, px)
        await frames(page)
        await frames(page)
      }
      const seen: Record<string, unknown>[] = []
      await expect(siteHeader(page).getByRole('button', { name: NEW_NAMES.donate }), 'no Donate in the bar').toHaveCount(0)
      const start = await rowRoom(page)
      expect(start.level, 'everything in the bar at first').toBe(0)
      // Half a pixel short of the edge, then half a pixel past it: the name's step, the row's one.
      for (const [step, level] of [[0, 1]] as const) {
        const at = await rowRoom(page)
        expect(at.level).toBe(step)
        const edge = at.edge
        await widen(edge - 0.5)
        const short = await rowRoom(page)
        seen.push({ step, edge, short })
        expect(short.level, `${step}: with half a pixel to spare`).toBe(step)
        expect(short.free, `${step}: the half pixel the layout leaves`).toBeCloseTo(0.5, 1)
        await widen(edge + 0.5)
        const over = await rowRoom(page)
        seen.push({ step, edge, over })
        expect(over.level, `${step}: half a pixel over`).toBe(level)
        expect(over.over, `${step}: nothing past the row's padding once it has given way`).toBeLessThanOrEqual(0.02)
      }
      await testInfo.attach('squeeze-edges.json', { body: JSON.stringify({ start, seen }, null, 2), contentType: 'application/json' })
      // Every section and the account stay in the bar, the header's height as it was.
      await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
      expect(await page.evaluate((site) => document.querySelector(site.header)!.getBoundingClientRect().height, SITE)).toBe(64)
      if (visit) expect(visit.apiErrors).toEqual([])
      expect(external).toEqual([])
    })
  }

  test('a11y-on at 1280: a tab left open across a deploy, whose donation dialog\'s file has gone, reloads once on the first press of the About menu\'s Donate, and then opens the dialog', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280], 'the new header\'s Donate')
    // The first ask for the dialog's file meets the gone file of an older build; every later ask is answered as the build answers it.
    let asked = 0
    await page.route(
      (url) => /\/assets\/DonateButton-[\w-]+\.js$/.test(url.pathname),
      (route) => (++asked === 1 ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }) : route.fallback()),
    )
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    expect(await page.evaluate(() => window.sessionStorage.getItem('lca-stale-reload'))).toBeNull()
    const reloaded = page.waitForEvent('load')
    await pressDonate(page)
    await reloaded
    await expect(aboutButton(page), 'the header drawn again after the reload').toBeVisible()
    expect(await page.evaluate(() => window.sessionStorage.getItem('lca-stale-reload')), 'the one reload this tab gets').not.toBeNull()
    await pressDonate(page)
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
    expect(asked).toBe(2)
    expect(external).toEqual([])
  })

  test('a11y-off at 1280 and 390: the page\'s root has no --header-h and no scroll padding, as today', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    onlyToday(testInfo, 'header', [1280, 390], 'today\'s header, which writes no --header-h')
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await openQuiet(page, '/')
      expect(await headerState(page), `${width}`).toEqual({ slot: null, written: '', padding: 'auto' })
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-look')), `${width}: the new look is off`).toBeNull()
    }
    expect(external).toEqual([])
  })
})

// ── The tablet header, the phone's app bar and the Menu sheet ──────────────

/** The widths the phone's app bar is drawn at with the chrome on: below 768 pixels. */
const PHONE = [320, 390, 767] as const
/** The widths the tablet header is drawn at with the chrome on: from 768 to 1023 pixels. */
const TABLET = [768, 900, 1023] as const
/** The page's own row of a second level of the sheet in the light look: "You are here" in #866a1e on the row's #fbfaf6. */
const SHEET_HERE_WORDS = 'rgb(134, 106, 30)'
const SHEET_HERE_ROW = 'rgb(251, 250, 246)'
/** The sheet's own close control, the first thing in it. */
const CLOSE_MENU = 'Close menu'
/** The sheet's list, the region that scrolls inside it. */
const SHEET_LIST = 'Sections and links'
/** The sheet's rows the a11y-on build leaves out, since it turns none of their switches on; This weekend and Results are drawn since newTournaments and newNews ship on, and Suggest a club since newClubs does. */
const WAITING_ROWS: readonly string[] = []
/** The Clubs level's rows on the a11y-on build, as src/lib/nav.ts gives them with newClubs on; test/unit/mobile-menu.test.tsx holds the sheet to that file. */
const CLUBS_ROWS = ['All of Clubs', 'Club map', 'List or update your club', 'Suggest a club']
/** The sheet's section rows, each its title, as src/lib/nav.ts gives them, with Champions after News (decision 118, and the build spec's rows). */
const SHEET_TILES = ['Tournaments', 'Clubs', 'Scholastic', 'News', 'State champions', 'Membership', 'About LCA'] as const
/** The More card's rows, as src/lib/nav.ts gives them, LCA on Facebook drawn without the arrow its label ends with. */
const SHEET_MORE = ['Donate', 'Become a sponsor', 'Contact', 'Website help', 'LCA on Facebook']

/**
 * The control that opens the Menu sheet: the bordered Menu button of the
 * tablet header, and below 768 pixels, since WS02 step 7, the tab bar's Menu
 * tab, where the app bar draws no Menu button beside the tab bar.
 */
const menuButtonOf = (page: Page) => menuControl(page)

/**
 * The control that opens the sheet as the page holds it, the tablet header's
 * Menu button or the Menu tab: what it says of the sheet, and whether it is
 * hidden from screen readers, as the whole page behind an open sheet is, so
 * it is read from the page while the sheet is open.
 */
const menuState = (page: Page) =>
  menuControl(page).evaluate((button) => ({
    expanded: button.getAttribute('aria-expanded'),
    controls: button.getAttribute('aria-controls'),
    hidden: !!button.closest('[aria-hidden="true"]'),
  }))

/** Opens the Menu sheet by the control that opens it at the window's width, and waits until it is open with the focus on its close control. */
async function openSheet(page: Page) {
  const menu = menuControl(page)
  // A press at the button's place, as a finger or a mouse makes it. A
  // locator's click first scrolls the page to bring the button clear of the
  // page's scroll padding, which no person's press does, and the bar is
  // always in view.
  // A sheet that has just closed leaves its scrim fading for a moment over the page, where a press
  // would land on the scrim; it is gone long before a person presses again.
  await expect(page.locator('[data-slot="menu-sheet-scrim"]')).toHaveCount(0)
  const box = await menu.boundingBox()
  expect(box, 'the Menu button drawn').not.toBeNull()
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
  const sheet = menuSheet(page)
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('button', { name: CLOSE_MENU })).toBeFocused()
  // Drawn where it comes to rest: no motion is left to run.
  await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
  return { menu, sheet }
}

/**
 * The bar as drawn: the header's box, ground and place, its brand link and
 * mark, the two lines of its name while they show, every control of its row
 * in the row's order with its box and whether its words wrapped, the links
 * of its nav named Main, and --header-h on the page's root.
 */
function barAsDrawn(page: Page) {
  return page.evaluate((site) => {
    const header = document.querySelector(site.header)!
    const wraps = (el: Element) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        if (range.getClientRects().length > 1) return true
      }
      return false
    }
    const shown = (el: Element) => el.getClientRects().length > 0 && !el.closest('[hidden]')
    const part = (el: Element) => {
      const box = el.getBoundingClientRect()
      return {
        words: (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim(),
        href: el.getAttribute('href'),
        x: box.x, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height,
        line: getComputedStyle(el).boxShadow,
        current: el.getAttribute('aria-current'),
        wraps: wraps(el),
      }
    }
    const brand = header.querySelector(site.brandLink)!
    const mark = brand.querySelector(site.mark)
    const markBox = mark?.getBoundingClientRect() ?? null
    const name = brand.querySelector('[data-slot="app-bar-name"], [data-slot="site-header-name"]')
    const nav = header.querySelector('nav[aria-label="Main"]')
    const box = header.getBoundingClientRect()
    const s = getComputedStyle(header)
    return {
      slot: header.getAttribute('data-slot'),
      form: header.getAttribute('data-form'),
      window: { width: window.innerWidth, scrollY: window.scrollY },
      page: { scrollWidth: document.documentElement.scrollWidth },
      header: { top: box.top, bottom: box.bottom, width: box.width, height: box.height, ground: s.backgroundColor, position: s.position, scrollWidth: header.scrollWidth, clientWidth: header.clientWidth },
      brand: {
        name: brand.getAttribute('aria-label'),
        ground: getComputedStyle(brand).backgroundColor,
        markFirst: !!mark && brand.firstElementChild === mark,
        markHidden: mark?.getAttribute('aria-hidden') ?? null,
        markGround: mark ? getComputedStyle(mark).backgroundColor : null,
        mark: markBox ? [markBox.width, markBox.height] : null,
      },
      name: name && shown(name) ? [...name.children].map((line) => ({ words: (line.textContent ?? '').trim(), wraps: wraps(line) })) : null,
      controls: [...header.querySelectorAll('a, button')].filter(shown).map(part),
      nav: nav ? [...nav.querySelectorAll('a')].map(part) : null,
      written: document.documentElement.style.getPropertyValue('--header-h'),
    }
  }, SITE)
}

/** Each control of a bar's row inside the bar, after the one before it, never over it, and each on one line. */
function expectOneRow(drawn: Awaited<ReturnType<typeof barAsDrawn>>, where: string) {
  for (const [i, c] of drawn.controls.entries()) {
    expect(c.top, `${where}: ${c.words} inside the bar`).toBeGreaterThanOrEqual(drawn.header.top)
    expect(c.bottom, `${where}: ${c.words} inside the bar`).toBeLessThanOrEqual(drawn.header.bottom)
    expect(c.right, `${where}: ${c.words} inside the window`).toBeLessThanOrEqual(drawn.window.width)
    if (i > 0) expect(c.x, `${where}: ${c.words} after ${drawn.controls[i - 1].words}, not over it`).toBeGreaterThanOrEqual(drawn.controls[i - 1].right - 0.5)
    expect(c.wraps, `${where}: ${c.words} on one line`).toBe(false)
  }
}

/**
 * The sheet as drawn, top to bottom: the band's buttons, the account card's
 * membership words and its Join slot, the next event, the tiles with their
 * state, the role rows and the More card's rows (Appearance and its options
 * left out), and the second level shown, if one is, with its rows, the
 * page's own row and its "You are here".
 */
function sheetRows(sheet: Locator) {
  return sheet.evaluate((el) => {
    const text = (node: Element | null) => (node?.textContent ?? '').replace(/\s+/g, ' ').trim()
    const level = el.querySelector('[data-slot="menu-sheet-level"]')
    return {
      level: el.getAttribute('data-level'),
      buttons: [...el.querySelectorAll('[data-slot="menu-sheet-buttons"] > a, [data-slot="menu-sheet-account"] .grid > a')].map(text),
      membership: el.querySelector('[data-slot="menu-sheet-membership"]') ? text(el.querySelector('[data-slot="menu-sheet-membership"]')) : null,
      join: [...el.querySelectorAll('[data-slot="menu-sheet-join"]')].map(text),
      next: el.querySelector('[data-slot="menu-sheet-next"]') ? { words: text(el.querySelector('[data-slot="menu-sheet-next"]')), href: el.querySelector('[data-slot="menu-sheet-next"]')!.getAttribute('href') } : null,
      tiles: [...el.querySelectorAll('[data-slot="menu-sheet-row"][data-section]')].map((tile) => {
        return { title: text(tile), current: tile.getAttribute('aria-current'), opens: tile.tagName === 'BUTTON' }
      }),
      roles: [...el.querySelectorAll('[data-slot="menu-sheet-roles"] > li')].map(text),
      more: [...el.querySelectorAll('[data-slot="menu-sheet-more"] > li > a, [data-slot="menu-sheet-more"] > li > button')].map((row) => text(row).replace(/ \(opens in a new tab\)$/, '')),
      rows: level ? [...level.querySelectorAll('[data-slot="menu-sheet-rows"] a')].map((a) => text(a.querySelector('span'))) : [],
      current: level ? [...level.querySelectorAll('[aria-current="page"]')].map((a) => text(a.querySelector('span'))) : [],
      here: level?.querySelector('[data-slot="menu-sheet-rows"] [aria-hidden="true"]') ? text(level.querySelector('[data-slot="menu-sheet-rows"] [aria-hidden="true"]')) : null,
    }
  })
}

/** Opens a tile's second level and waits until it is drawn, with the focus on its Back. */
async function openLevel(sheet: Locator, title: string) {
  await sheet.locator('[data-slot="menu-sheet-row"][data-section]').filter({ hasText: title }).first().click()
  await expect(sheet.locator('[data-slot="menu-sheet-level"]')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Back', exact: true })).toBeFocused()
}

/** A control's ring once the keyboard is on it, and the ground the ring is drawn on: the nearest box around the control that paints one. */
async function ringOnGround(page: Page, control: Locator) {
  await keyboardFocus(page, control)
  const ring = await ringOf(control)
  const ground = await control.evaluate((el) => {
    for (let at = el.parentElement; at; at = at.parentElement) {
      const colour = getComputedStyle(at).backgroundColor
      if (colour !== 'rgba(0, 0, 0, 0)' && colour !== 'transparent') return colour
    }
    return 'rgb(255, 255, 255)'
  })
  const name = await control.evaluate((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim())
  return { name, ring, ground, ratio: ratio(ring.colour, ground) }
}

test.describe('the tablet header, the phone\'s app bar and the Menu sheet with the chrome on', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a11y-on at 320, 390 and 767 by 844, signed out: the phone\'s app bar, one navy row 56 pixels tall on the header itself that keeps its height and its place when the page scrolls 600 pixels, the brand link named for the home page with its mark hidden, 28 pixels and on no plate, the two-line name, and beside the tab bar no Menu button, the Menu tab saying it opens a dialog; nothing overlapping, wrapping or wider than the window, --header-h 56 pixels, and one nav named Main, the tab bar\'s', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the app bar comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', PHONE, 'the phone\'s app bar, below 768 pixels')
    const seen: Record<string, unknown> = {}
    for (const width of PHONE) {
      await page.setViewportSize({ width, height: 844 })
      await openQuiet(page, '/')
      await expect(siteHeader(page), `${width}: one header`).toHaveCount(1)
      await expect(siteHeader(page)).toHaveAttribute('data-slot', 'app-bar')
      await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
      const menu = menuButtonOf(page)
      await expect(menu).toHaveAttribute('aria-haspopup', 'dialog')
      await expect(menu).toHaveAttribute('aria-expanded', 'false')
      const drawn = await barAsDrawn(page)
      // One navy row, 56 pixels tall, on the header itself, no wider than the window.
      expect([drawn.header.height, drawn.header.ground, drawn.header.position], `${width}`).toEqual([56, NAVY, 'sticky'])
      expect(drawn.header.width, `${width}`).toBeLessThanOrEqual(width)
      expect(drawn.header.scrollWidth, `${width}: nothing in the bar runs past it`).toBeLessThanOrEqual(drawn.header.clientWidth)
      expect(drawn.page.scrollWidth, `${width}: the page is no wider than the window`).toBeLessThanOrEqual(width)
      // The brand link: its name, the rook first in it, hidden, 28 pixels square, on no plate, and the two-line name.
      expect(drawn.brand.name).toBe(NEW_NAMES.home)
      expect([drawn.brand.markFirst, drawn.brand.markHidden], `${width}`).toEqual([true, 'true'])
      expect(drawn.brand.mark, `${width}: the mark 28 pixels square`).toEqual([28, 28])
      expect([drawn.brand.ground, drawn.brand.markGround], `${width}: no plate behind the mark`).toEqual([CLEAR, CLEAR])
      expect(drawn.name, `${width}`).toEqual([{ words: 'Louisiana Chess', wraps: false }, { words: 'Association', wraps: false }])
      // The row: the brand link and the Search link (WS02 step 10, siteSearch on), and nothing else beside the tab bar, whose Menu tab opens the sheet (WS02 step 7).
      expect(drawn.controls.map((c) => c.words), `${width}`).toEqual([NEW_NAMES.home, 'Search'])
      expectOneRow(drawn, `${width}`)
      expect(drawn.nav, `${width}: no nav in the bar`).toBeNull()
      await expect(page.getByRole('navigation', { name: 'Main', exact: true }), `${width}: one nav named Main on the page, the tab bar's`).toHaveCount(1)
      expect(await page.getByRole('navigation', { name: 'Main', exact: true }).getAttribute('data-slot'), `${width}`).toBe('tab-bar')
      expect(drawn.written, `${width}`).toBe('56px')
      // It keeps its height and its place at the top of the window when the page scrolls.
      await page.evaluate(() => window.scrollTo(0, 600))
      await frames(page)
      const scrolled = await barAsDrawn(page)
      expect(scrolled.window.scrollY, `${width}: the page scrolled`).toBe(600)
      expect([scrolled.header.top, scrolled.header.height], `${width}: after the scroll`).toEqual([0, 56])
      expect(scrolled.controls.map((c) => Math.round(c.x)), `${width}: the controls where they were`).toEqual(drawn.controls.map((c) => Math.round(c.x)))
      seen[width] = { drawn, scrolled: scrolled.header }
    }
    await testInfo.attach('app-bar-row.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  for (const key of ['signed-out', 'active-member'] as const) {
    test(`a11y-on at 768, 900 and 1023 by 1024, ${navPersona(key).title}: the tablet header, one row 64 pixels tall, the brand link named for the home page, Tournaments and Clubs alone in its nav, aria-current and the line on the page's own and none on /, ${key === 'signed-out' ? 'Log in' : 'the My LCA menu'} and the Menu button, five controls and no Donate, nothing overlapping or wrapping, no tab bar, --header-h 64 pixels`, async ({ page, external, baseURL }, testInfo) => {
      only(testInfo, ON, 'the tablet header comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', TABLET, 'the tablet header, from 768 to 1023 pixels')
      const person = navPersona(key)
      const visit = await signInAs(page, person, baseURL!)
      const seen: Record<string, unknown> = {}
      for (const width of TABLET) {
        await page.setViewportSize({ width, height: 1024 })
        for (const [route, current] of [['/', null], ['/tournaments', SECTION_WORDS[0]], ['/clubs', SECTION_WORDS[1]]] as const) {
          await openHeader(page, route)
          if (person.user) {
            await waitForMemberAnswers(visit)
            await expect(myLcaControl(page), visit.notRead).toBeVisible()
          }
          const where = `${width} on ${route}`
          await expect(siteHeader(page), `${where}: one header`).toHaveCount(1)
          await expect(siteHeader(page)).toHaveAttribute('data-form', 'tablet')
          await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
          await expect(menuButtonOf(page)).toHaveAttribute('aria-haspopup', 'dialog')
          const drawn = await barAsDrawn(page)
          expect([drawn.slot, drawn.header.height, drawn.header.ground], where).toEqual(['site-header', 64, NAVY])
          expect(drawn.header.scrollWidth, `${where}: nothing in the bar runs past it`).toBeLessThanOrEqual(drawn.header.clientWidth)
          expect(drawn.page.scrollWidth, `${where}: the page is no wider than the window`).toBeLessThanOrEqual(width)
          expect([drawn.brand.markFirst, drawn.brand.markHidden], where).toEqual([true, 'true'])
          // Tournaments and Clubs alone, the page's own section marked, with its line.
          expect(drawn.nav?.map((l) => l.words), where).toEqual(SECTION_WORDS.slice(0, 2))
          expect(drawn.nav?.filter((l) => l.current === 'page').map((l) => l.words), where).toEqual(current ? [current] : [])
          for (const l of drawn.nav ?? []) expect(drawnShadows(l.line), `${where}: ${l.words}'s line`).toEqual(l.words === current ? [SECTION_LINE] : [])
          // The row: the brand link, Search (WS02 step 10), the two sections, Log in or My LCA, and Menu; Donate is the drawer's (decision 68).
          const account = drawn.controls[4]
          expect(drawn.controls.map((c) => c.words).filter((_, i) => i !== 4), where).toEqual([NEW_NAMES.home, 'Search', ...SECTION_WORDS.slice(0, 2), NEW_NAMES.menu])
          if (person.user) expect(account.words, where).toBe(NEW_NAMES.myLca)
          else expect([account.href, account.words.length > 0], `${where}: the link to the sign-in page`).toEqual(['/login', true])
          expect(drawn.controls, `${where}: six controls`).toHaveLength(6)
          expectOneRow(drawn, where)
          await expect(page.getByRole('navigation', { name: 'Main', exact: true }), `${where}: the one nav named Main, the bar's, so no tab bar`).toHaveCount(1)
          expect(drawn.written, where).toBe('64px')
          seen[where] = { drawn }
        }
      }
      await testInfo.attach(`tablet-header-${key}.json`, { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
      expect(visit.apiErrors).toEqual([])
      expect(external).toEqual([])
    })
  }

  test('a11y-on at 900 by 1024, signed out: no Donate in the tablet header\'s row; Donate two taps away, Menu and then the first row of the drawer\'s More card, which opens today\'s donation dialog; Esc closes it with nothing sent and the focus back on Menu; the drawer\'s band holds Join LCA alone, Log in being in the header\'s row beside it', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the tablet header comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [900], 'the tablet header and its drawer')
    const sent: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/donations')) sent.push(`${request.method()} ${request.url()}`)
    })
    await page.setViewportSize({ width: 900, height: 1024 })
    await openQuiet(page, '/')
    await expect(siteHeader(page)).toHaveAttribute('data-form', 'tablet')
    // The tablet has no About menu, so its Donate is the drawer's (decision 68).
    await expect(siteHeader(page).getByRole('button', { name: NEW_NAMES.donate }), 'no Donate in the row').toHaveCount(0)
    await expect(siteHeader(page).getByRole('link', { name: NEW_NAMES.donate }), 'no Donate in the row').toHaveCount(0)
    // The first tap: Menu, which opens the drawer.
    const { menu, sheet } = await openSheet(page)
    await expect(sheet).toHaveAttribute('data-shape', 'drawer')
    // Nothing the header's row holds beside the drawer is in its band twice: Join LCA alone, across the band.
    await expect(sheet.locator('[data-slot="menu-sheet-buttons"] > *')).toHaveText([CHROME_NAMES.joinLca])
    await expect(sheet.getByRole('link', { name: CHROME_NAMES.logIn, exact: true })).toHaveCount(0)
    await expect(sheet.locator('[data-slot="menu-sheet-row"][data-section]')).toHaveCount(7)
    const donate = sheet.locator('[data-slot="menu-sheet-more"] > li').first().locator('button')
    await expect(donate).toHaveText(NEW_NAMES.donate)
    // The second tap: Donate, the first row of the More card.
    await donate.click()
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(menu).toBeFocused()
    expect(sent, 'nothing sent').toEqual([])
    expect(external).toEqual([])
  })

  for (const [width, height] of [[390, 844], [768, 1024], [1023, 800]] as const) {
    const drawer = width >= 768
    test(`a11y-on at ${width} by ${height}: ${drawer ? 'the Menu button opens the sheet as a drawer 400 pixels wide against the window\'s right edge and its full height, the page under a scrim' : 'the Menu tab opens the sheet over the window above the tab bar, the tab bar undimmed'}; named Menu, it opens on "Close menu", keeps the focus inside it, Tab from its last control to its first and Shift+Tab back, and closes on Esc${drawer ? ', on its close control and on a press on the scrim' : ' and on its close control'}, each time with the focus back on Menu`, async ({ page, external }, testInfo) => {
      only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [width], `the new chrome's Menu sheet, ${drawer ? 'the tablet header\'s drawer' : 'the app bar\'s'}`)
      await page.setViewportSize({ width, height })
      await openQuiet(page, '/')
      const { menu, sheet } = await openSheet(page)
      await expect(sheet).toHaveAccessibleName(NEW_NAMES.menu)
      await expect(sheet).toHaveAttribute('data-shape', drawer ? 'drawer' : 'full')
      // The button says the sheet is open and names it; the bar, like the rest of the page behind the sheet, is hidden from screen readers meanwhile.
      expect(await menuState(page)).toEqual({ expanded: 'true', controls: await sheet.getAttribute('id'), hidden: true })
      // Its box, and the scrim's over the page: above the dock where one is drawn (WS02 step 7), which is the tab bar's height.
      const boxes = await sheet.evaluate((el, site) => {
        const box = el.getBoundingClientRect()
        const scrim = document.querySelector('[data-slot="menu-sheet-scrim"]')!.getBoundingClientRect()
        const dockBox = document.querySelector(site.dock)?.getBoundingClientRect() ?? null
        return {
          sheet: [box.x, box.y, box.width, box.height, box.right],
          scrim: [scrim.x, scrim.y, scrim.width, scrim.height],
          window: [window.innerWidth, window.innerHeight],
          dock: dockBox ? [dockBox.top, dockBox.height] : null,
        }
      }, SITE)
      expect(boxes.window).toEqual([width, height])
      if (drawer) {
        expect(boxes.dock, 'no dock from 768 pixels up').toBeNull()
        expect(boxes.sheet, 'the drawer: 400 pixels wide, at the right edge, the window\'s full height').toEqual([width - 400, 0, 400, height, width])
        expect(boxes.scrim, 'the scrim over the whole window').toEqual([0, 0, width, height])
      } else {
        expect(boxes.dock, 'the dock under the sheet').not.toBeNull()
        const [dockTop, dockHeight] = boxes.dock!
        expect(dockTop + dockHeight, 'the dock at the window\'s foot').toBe(height)
        expect(boxes.sheet, 'the sheet: the window\'s box down to the dock\'s top').toEqual([0, 0, width, dockTop, width])
        expect(boxes.scrim, 'the scrim down to the dock\'s top too, so the tab bar is not dimmed').toEqual([0, 0, width, dockTop])
        // The tab keeps its word and is drawn as the current tab (decision 118); the sheet's own close control is the one Close.
        await expect(menuTab(page)).toHaveText(NEW_NAMES.menu)
        await expect(menuTab(page).locator('[data-slot="tab-mark"]')).toHaveCount(1)
      }
      // The focus stays inside: Tab from its last control comes back to its first, and Shift+Tab goes the other way.
      const close = sheet.getByRole('button', { name: CLOSE_MENU })
      const last = sheetAppearance(page).getByRole('button', { name: 'Dark' })
      const lastOne = await sheet.evaluate((el) => {
        const stops = [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')].filter((s) => s.getClientRects().length > 0)
        return (stops.at(-1)?.textContent ?? '').trim()
      })
      expect(lastOne, 'the sheet\'s last control').toBe('Dark')
      await last.focus()
      await page.keyboard.press('Tab')
      await expect(close).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(last).toBeFocused()
      // Esc closes it, and the focus is back on Menu.
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect(menu).toBeFocused()
      expect(await menuState(page)).toEqual({ expanded: 'false', controls: null, hidden: false })
      // So does its close control.
      await openSheet(page)
      await close.click()
      await expect(sheet).toHaveCount(0)
      await expect(menu).toBeFocused()
      if (drawer) {
        // And a press on the scrim, beside the drawer.
        await openSheet(page)
        await page.mouse.click(Math.round((width - 400) / 2), Math.round(height / 2))
        await expect(sheet).toHaveCount(0)
        await expect(menu).toBeFocused()
      }
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(external).toEqual([])
    })
  }

  test.describe('in a window 480 pixels tall, on a touch screen', () => {
    test.use({ viewport: { width: 390, height: 480 }, hasTouch: true })

    test('a11y-on at 390 by 480: while the sheet is open the page behind it stays where it is, and its list scrolls inside it, by keyboard, End, Home and Page Down on its region, and by a touch drag', async ({ page, external }, testInfo) => {
      only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet')
      await openQuiet(page, '/')
      await page.evaluate(() => window.scrollTo(0, 300))
      await frames(page)
      const before = await page.evaluate(() => window.scrollY)
      expect(before, 'the page scrolled before the sheet opens').toBe(300)
      const { menu, sheet } = await openSheet(page)
      expect(await page.evaluate(() => window.scrollY), 'the page where it was as the sheet opens').toBe(before)
      // The band, the tiles and the More card run well past the sheet's foot.
      const list = sheet.getByRole('region', { name: SHEET_LIST })
      const scroll = () => list.evaluate((el) => ({ top: el.scrollTop, room: el.scrollHeight - el.clientHeight, page: window.scrollY }))
      const start = await scroll()
      expect(start.room, 'the list is longer than the sheet in a window 480 pixels tall').toBeGreaterThan(100)
      expect(start.top).toBe(0)
      // The list's place once any scroll the browser animates has run its course: two frames
      // apart, the same.
      const settled = () =>
        list.evaluate(
          (el) =>
            new Promise<void>((done) => {
              let last = -1
              const look = () => {
                if (el.scrollTop === last) return done()
                last = el.scrollTop
                requestAnimationFrame(() => requestAnimationFrame(look))
              }
              look()
            }),
        )
      // By keyboard, on the region, which is in the tab order: Page Down a page from the top, then
      // End and Home, each key pressed once the last one's scroll has come to rest, as a person
      // reading would, since a key pressed into the last frames of another's scroll can be lost.
      await list.focus()
      await page.keyboard.press('PageDown')
      await expect.poll(async () => (await scroll()).top, 'Page Down moves it a page').toBeGreaterThan(0)
      await settled()
      expect((await scroll()).page, 'the page behind has not moved').toBe(before)
      await page.keyboard.press('End')
      await expect.poll(async () => (await scroll()).top, 'End takes the list to its foot').toBeGreaterThanOrEqual(start.room - 1)
      await settled()
      expect((await scroll()).page, 'the page behind has not moved').toBe(before)
      await page.keyboard.press('Home')
      await expect.poll(async () => (await scroll()).top, 'Home takes it back to its top').toBe(0)
      await settled()
      expect((await scroll()).page, 'the page behind has not moved').toBe(before)
      // By touch: a finger's drag, sent as the touch events a touch screen sends, a start, twelve
      // moves of 20 pixels and an end, which the dialog's scroll lock reads as it reads a finger's
      // and the browser turns into a scroll. Chromium's own synthesized scroll gesture sends the
      // page no move, so the lock never sees it, and its scroll lands on no scroller in some runs.
      const cdp = await page.context().newCDPSession(page)
      const drag = async (x: number, from: number, by: number) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] })
        for (let step = 1; step <= 12; step++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + (by * step) / 12 }] })
          await frames(page)
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      // Up the list, from low in it: the list scrolls, and the page behind does not.
      const box = (await list.boundingBox())!
      await drag(Math.round(box.x + box.width / 2), Math.round(box.y + box.height * 0.8), -240)
      await expect.poll(async () => (await scroll()).top, 'a touch drag scrolls the list').toBeGreaterThan(0)
      await settled()
      const dragged = await scroll()
      expect(dragged.page, 'the page behind has not moved').toBe(before)
      // Down the sheet's own bar, which does not scroll: nothing moves, the list or the page behind.
      const bar = (await sheet.locator('[data-slot="menu-sheet-bar"]').boundingBox())!
      await drag(Math.round(bar.x + 40), Math.round(bar.y + bar.height / 2), 240)
      await settled()
      expect(await scroll(), 'a drag on the bar moves nothing').toEqual(dragged)
      // Closed, the sheet leaves the page where it was, the focus back on Menu.
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect(menu).toBeFocused()
      expect(await page.evaluate(() => window.scrollY), 'the page where it was once the sheet has closed').toBe(before)
      await testInfo.attach('sheet-scroll.json', { body: JSON.stringify({ before, start, dragged, how: 'keyboard on the region, and touch events as a finger\'s drag sends them' }, null, 2), contentType: 'application/json' })
      expect(external).toEqual([])
    })
  })

  test('a11y-on at 390 by 844 on /clubs, signed out, light and dark: the sheet\'s band with Join LCA and Log in, the six tiles with their lines and Clubs current, the More card; the Clubs level with its rows and its own row marked "You are here" in rgb(134, 106, 30) on rgb(251, 250, 246) at 13 pixels and weight 600 in the light look and in the sheet\'s ink on the raised navy in dark mode; and no row the build\'s switches leave out', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet')
    await page.setViewportSize({ width: 390, height: 844 })
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await openHeader(page, '/clubs')
      const { sheet } = await openSheet(page)
      const rows = await sheetRows(sheet)
      expect(rows.level, scheme).toBe('top')
      expect(rows.tiles.map((t) => t.title), scheme).toEqual([...SHEET_TILES])
      expect(rows.tiles.map((t) => t.opens), scheme).toEqual([true, true, false, false, false, false, false])
      expect(rows.tiles.filter((t) => t.current).map((t) => [t.title, t.current]), `${scheme}: Clubs current`).toEqual([['Clubs', 'true']])
      expect(rows.buttons, scheme).toEqual([CHROME_NAMES.joinLca, CHROME_NAMES.logIn])
      expect([rows.membership, rows.join, rows.next, rows.roles], `${scheme}: nothing of an account for someone signed out`).toEqual([null, [], null, []])
      expect(rows.more, scheme).toEqual(SHEET_MORE)
      // The Clubs level, its own row the page's.
      await openLevel(sheet, 'Clubs')
      const level = await sheetRows(sheet)
      expect(level.level, scheme).toBe('clubs')
      expect(level.rows, scheme).toEqual(CLUBS_ROWS)
      expect([level.current, level.here], `${scheme}: the page's own row`).toEqual([[CLUBS_ROWS[0]], 'You are here'])
      // The colours of "You are here", its row and the card.
      const here = await sheet.locator('[data-slot="menu-sheet-rows"] [aria-current="page"] [aria-hidden="true"]').evaluate((words) => {
        const s = getComputedStyle(words)
        const sheetEl = words.closest('[data-slot="menu-sheet"]')!
        return {
          words: words.textContent?.trim(), colour: s.color, size: s.fontSize, weight: s.fontWeight,
          row: getComputedStyle(words.closest('li')!).backgroundColor, ink: getComputedStyle(sheetEl).color,
        }
      })
      seen[scheme] = { rows, level, here }
      expect(here.words).toBe('You are here')
      expect([here.size, here.weight], scheme).toEqual(['13px', '600'])
      if (scheme === 'light') {
        expect([here.colour, here.row]).toEqual([SHEET_HERE_WORDS, SHEET_HERE_ROW])
      } else {
        // In dark mode the row takes the look's raised navy and the words the sheet's ink, never the gold.
        expect(here.colour, 'the sheet\'s ink').toBe(here.ink)
        expect(here.row).toBe(RAISED_DARK)
      }
      expect(ratio(here.colour, here.row), scheme).toBeGreaterThanOrEqual(4.5)
      // Back, then the Tournaments level: no row the build's switches leave out, in either level.
      await sheet.getByRole('button', { name: 'Back', exact: true }).click()
      await expect(sheet.locator('[data-slot="menu-sheet-row"][data-section]').filter({ hasText: 'Clubs' })).toBeFocused()
      await openLevel(sheet, 'Tournaments')
      const tournaments = await sheetRows(sheet)
      expect(tournaments.rows, scheme).toEqual(['All of Tournaments', 'Scoresheet scanner', 'This weekend', 'Results'])
      expect([...level.rows, ...tournaments.rows].filter((row) => WAITING_ROWS.includes(row)), scheme).toEqual([])
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
    }
    await testInfo.attach('sheet-rows.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  for (const key of ['active-member', 'expired-member', 'parent', 'director', 'admin'] as const) {
    test(`a11y-on at 390 by 844, signed in as ${navPersona(key).title}: the sheet's account card, My LCA and My registrations, the membership in words${key === 'expired-member' ? ' with Renew beside it' : ''}, ${key === 'parent' ? 'the next event with its weekday and town, ' : 'no next event, '}the person's role rows under Your tools and Log out last in More, never the person's name or email; no row the build's switches leave out`, async ({ page, external, baseURL }, testInfo) => {
      only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet for someone signed in')
      const person = navPersona(key)
      const visit = await signInAs(page, person, baseURL!)
      await page.setViewportSize({ width: 390, height: 844 })
      await openHeader(page, '/tournaments')
      await waitForMemberAnswers(visit)
      const { sheet } = await openSheet(page)
      await expect(sheet.getByRole('link', { name: NEW_NAMES.myLca, exact: true }), visit.notRead).toBeVisible()
      await expect(sheet.locator('[data-slot="menu-sheet-membership"]')).toBeVisible()
      const rows = await sheetRows(sheet)
      expect(rows.buttons).toEqual([NEW_NAMES.myLca, 'My registrations'])
      expect(rows.membership).toMatch(key === 'expired-member' ? /^Membership ended$/ : /^Membership active through (Sun|Mon|Tue|Wed|Thu|Fri|Sat), [A-Z][a-z]{2} \d{1,2}, \d{4}$/)
      expect(rows.join).toEqual(key === 'expired-member' ? [NEW_NAMES.renew] : [])
      if (key === 'parent') {
        expect(rows.next?.href).toBe('/tournaments/fx-t-open')
        expect(rows.next?.words).toMatch(/^Fixture Fall Open (Sun|Mon|Tue|Wed|Thu|Fri|Sat), [A-Z][a-z]{2} \d{1,2} · Baton Rouge$/)
      } else {
        expect(rows.next, 'no entry still on for an event to come').toBeNull()
      }
      expect(rows.roles, 'the role rows and the Admin row the person holds').toEqual(person.myLcaMenuRows.slice(1, -1))
      expect(rows.more.at(-1)).toBe(NEW_NAMES.logOut)
      expect(rows.more.slice(0, 5)).toEqual(SHEET_MORE)
      // The header shows no name, so the sheet shows none: the letters of the round mark alone, and never the email.
      const words = await sheet.evaluate((el) => el.textContent ?? '')
      expect(words).not.toContain(person.user!.email)
      expect(words).not.toContain(person.user!.fullName)
      for (const tile of ['Tournaments', 'Clubs']) {
        await openLevel(sheet, tile)
        const level = await sheetRows(sheet)
        expect(level.rows.filter((row) => WAITING_ROWS.includes(row)), tile).toEqual([])
        await sheet.getByRole('button', { name: 'Back', exact: true }).click()
      }
      await testInfo.attach(`sheet-rows-${key}.json`, { body: JSON.stringify(rows, null, 2), contentType: 'application/json' })
      expect(visit.apiErrors).toEqual([])
      expect(external).toEqual([])
    })
  }

  test('a11y-on at 390 by 844: a row of a second level followed closes the sheet and opens the row\'s page, the focus on its heading and never on Menu; a tile that is a link does the same', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet')
    await page.setViewportSize({ width: 390, height: 844 })
    await openQuiet(page, '/')
    let opened = await openSheet(page)
    await openLevel(opened.sheet, 'Tournaments')
    await opened.sheet.getByRole('link', { name: 'All of Tournaments' }).click()
    await expect(page).toHaveURL(/\/tournaments$/)
    await expect(menuSheet(page)).toHaveCount(0)
    // The new page's heading takes the focus (test/a11y/route-focus.spec.ts), and the sheet gives none back to Menu.
    await expect(page.locator('main h1').first()).toBeFocused()
    await expect(opened.menu).not.toBeFocused()
    // The page drawn before the sheet opens again: the address changes at once, but the router
    // draws the page once its code has arrived, and a sheet opened in between is shut as the page
    // arrives, a change of page like any other.
    await expect(PAGES['/tournaments'](page)[0], 'the page of the row followed, drawn').toBeVisible()
    opened = await openSheet(page)
    // On the page it opened, the sheet opens at its top with the section's tile current, and its level marks the page's own row.
    await expect(opened.sheet.locator('[data-slot="menu-sheet-row"][data-section][aria-current]')).toHaveText([/^Tournaments/])
    await openLevel(opened.sheet, 'Tournaments')
    await expect(opened.sheet.getByRole('link', { name: /^All of Tournaments/ })).toHaveAttribute('aria-current', 'page')
    await opened.sheet.getByRole('button', { name: 'Back', exact: true }).click()
    await opened.sheet.getByRole('link', { name: /^Scholastic/ }).click()
    await expect(page).toHaveURL(/\/scholastic$/)
    await expect(menuSheet(page)).toHaveCount(0)
    // The new page's heading takes the focus (test/a11y/route-focus.spec.ts), and the sheet gives none back to Menu.
    await expect(page.locator('main h1').first()).toBeFocused()
    await expect(opened.menu).not.toBeFocused()
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844: the theme switch in the sheet is the footer\'s control drawn again; Dark picked there sets the page\'s dark class and the browser bar\'s colour as the footer\'s control does, one group named Appearance is found while the sheet is open, and the footer\'s shows Dark once it has closed', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.setViewportSize({ width: 390, height: 844 })
    await openQuiet(page, '/')
    const isDark = () => page.evaluate(() => document.documentElement.classList.contains('dark'))
    expect(await isDark()).toBe(false)
    const { menu, sheet } = await openSheet(page)
    // The page behind the sheet is hidden from screen readers, so the one group named Appearance found is the sheet's.
    await expect(appearanceControl(page)).toHaveCount(1)
    await expect(sheetAppearance(page)).toHaveCount(1)
    expect(await appearanceControl(page).evaluate((group) => !!group.closest('[data-slot="menu-sheet"]')), 'the group found is the sheet\'s').toBe(true)
    await sheetAppearance(page).getByRole('button', { name: 'Dark' }).click()
    await expect(sheetAppearance(page).getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    expect(await isDark()).toBe(true)
    expect(await barColour(page)).toBe(BAR.dark)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(menu).toBeFocused()
    // The footer's control, the one group named Appearance once more, shows the pick.
    await expect(appearanceControl(page)).toHaveCount(1)
    expect(await appearanceControl(page).evaluate((group) => !!group.closest('[data-slot="menu-sheet"]'))).toBe(false)
    await expect(appearanceControl(page).getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    // And a pick there shows in the sheet the next time it opens.
    await appearanceControl(page).getByRole('button', { name: 'System' }).click()
    expect(await isDark()).toBe(false)
    expect(await barColour(page)).toBe(BAR.light)
    await menuButtonOf(page).click()
    await expect(sheetAppearance(page).getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844: Donate in the sheet closes it and opens today\'s donation dialog, and Esc closes the dialog with nothing sent, the focus back on Menu and the page where it was', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet')
    const sent: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/donations')) sent.push(`${request.method()} ${request.url()}`)
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await openQuiet(page, '/')
    await page.evaluate(() => window.scrollTo(0, 300))
    await frames(page)
    const { menu, sheet } = await openSheet(page)
    await sheet.getByRole('button', { name: NEW_NAMES.donate }).click()
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(dialog.getByRole('button', { name: 'Donate $25' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(menu).toBeFocused()
    expect(await page.evaluate(() => window.scrollY), 'the page where it was').toBe(300)
    expect(sent, 'nothing sent').toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844, signed out: Log in in the sheet on /tournaments?when=weekend#list hands /login that whole address, path, query and hash, and closes the sheet', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the Menu sheet comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the app bar\'s sheet')
    const address = '/tournaments?when=weekend#list'
    await page.setViewportSize({ width: 390, height: 844 })
    await openHeader(page, address)
    const { sheet } = await openSheet(page)
    await sheet.getByRole('link', { name: CHROME_NAMES.logIn }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(menuSheet(page)).toHaveCount(0)
    // The router keeps a location's state in the page's history entry, under usr.
    expect(await page.evaluate(() => (window.history.state as { usr?: unknown } | null)?.usr ?? null)).toEqual({ from: address })
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 by 800 and at 390 by 844 through the sheet, signed out: on /forgot-password, Log in hands /login no page of its own, so signing in never brings the person back to a password form', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new header and the Menu sheet come with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280, 390], 'the desktop header\'s Log in, and the sheet\'s')
    const handed = () => page.evaluate(() => ((window.history.state as { usr?: { from?: unknown } } | null)?.usr ?? null))
    await page.setViewportSize({ width: 1280, height: 800 })
    await openHeader(page, '/forgot-password')
    await siteHeader(page).getByRole('link', { name: CHROME_NAMES.logIn }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect((await handed())?.from, 'the desktop header, at 1280').toBeUndefined()
    await page.setViewportSize({ width: 390, height: 844 })
    await openHeader(page, '/forgot-password')
    const { sheet } = await openSheet(page)
    await sheet.getByRole('link', { name: CHROME_NAMES.logIn }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect((await handed())?.from, 'the sheet, at 390').toBeUndefined()
    expect(external).toEqual([])
  })

  test('a11y-on, light and dark: axe, with the WCAG 2.0 to 2.2 A and AA rules, finds nothing in the app bar at 390, in its sheet open at its top and on its Tournaments level, in the tablet header at 900 or in its drawer open the same two ways, on /tournaments', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new chrome\'s bars come with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390, 900], 'the app bar, the tablet header and the Menu sheet')
    const report: string[] = []
    const found: string[] = []
    const run = async (what: string, scheme: string, include: string) => {
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include(include).analyze()
      report.push(`axe on ${what} (${scheme}): ${results.passes.length} rules passed, ${results.violations.length} with findings.`)
      found.push(...axeFindings(results).map((f) => `${what}, ${scheme}: ${f}`))
      const ran = new Set([...results.passes, ...results.incomplete, ...results.inapplicable].map((r) => r.id))
      for (const rule of ['color-contrast', 'link-name', 'button-name']) expect(ran, `${what}, ${scheme}: ${rule}`).toContain(rule)
    }
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const [width, height, bar] of [[390, 844, 'the app bar'], [900, 1024, 'the tablet header']] as const) {
        await page.setViewportSize({ width, height })
        await openHeader(page, '/tournaments')
        await run(bar, scheme, SITE.header)
        const { sheet } = await openSheet(page)
        await run(`${bar}'s ${width < 768 ? 'sheet' : 'drawer'} open`, scheme, '[data-slot="menu-sheet"]')
        await openLevel(sheet, 'Tournaments')
        await run(`${bar}'s ${width < 768 ? 'sheet' : 'drawer'} on its Tournaments level`, scheme, '[data-slot="menu-sheet"]')
        await page.keyboard.press('Escape')
        await expect(menuSheet(page)).toHaveCount(0)
      }
    }
    console.log(report.join('\n'))
    expect(found, report.join('\n')).toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on, light and dark: the gold ring on the app bar\'s brand link at 390 and the tablet row\'s controls at 900, and the look\'s own ring on the sheet\'s, each at 3:1 or more on its ground', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new chrome\'s bars come with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390, 900], 'the app bar, the tablet header and the Menu sheet')
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      // The app bar's one control beside the tab bar, its brand link, on its navy, and the sheet's on its light surface;
      // the Menu tab's ring, on the tab bar's own surface, is test/a11y/dock.spec.ts's (WS02 step 7).
      await page.setViewportSize({ width: 390, height: 844 })
      await openHeader(page, '/clubs')
      for (const control of [brandLink(page)]) {
        const r = await ringOnGround(page, control)
        seen[`${scheme} app bar ${r.name}`] = r
        expect([r.ring.style, r.ring.width], r.name).toEqual(['solid', '2px'])
        expect([r.ring.colour, r.ground], `${scheme} app bar: ${r.name}`).toEqual([GOLD, NAVY])
        expect(r.ratio, `${scheme} app bar: ${r.name}`).toBeGreaterThanOrEqual(3)
      }
      const { sheet } = await openSheet(page)
      // On the navy band, the gold ring: the close control and the band's buttons.
      for (const control of [sheet.getByRole('button', { name: CLOSE_MENU }), sheet.getByRole('link', { name: CHROME_NAMES.logIn }), sheet.getByRole('link', { name: CHROME_NAMES.joinLca })]) {
        const r = await ringOnGround(page, control)
        seen[`${scheme} sheet band ${r.name}`] = r
        expect([r.ring.style, r.ring.width], r.name).toEqual(['solid', '2px'])
        expect([r.ring.colour, r.ground], `${scheme} sheet band: ${r.name}`).toEqual([GOLD, NAVY])
        expect(r.ratio, `${scheme} sheet band: ${r.name}`).toBeGreaterThanOrEqual(3)
      }
      // On the light ground and its cards, the look's own ring: navy in the light look, gold in dark mode.
      const sheetControls = [
        sheet.locator('[data-slot="menu-sheet-row"][data-section]').filter({ hasText: 'Clubs' }),
        sheet.getByRole('link', { name: /^Scholastic/ }),
        sheet.getByRole('button', { name: NEW_NAMES.donate }),
        sheet.getByRole('link', { name: /^LCA on Facebook/ }),
        sheetAppearance(page).getByRole('button', { name: 'Dark' }),
      ]
      for (const control of sheetControls) {
        const r = await ringOnGround(page, control)
        seen[`${scheme} sheet ${r.name}`] = r
        expect([r.ring.style, r.ring.width], r.name).toEqual(['solid', '2px'])
        expect(r.ring.colour, `${scheme} sheet: ${r.name}`).toBe(scheme === 'light' ? NAVY : GOLD)
        expect(r.ratio, `${scheme} sheet: ${r.name} on ${r.ground}`).toBeGreaterThanOrEqual(3)
      }
      // A second level's Back and its rows, the rows' rings drawn just inside them.
      await openLevel(sheet, 'Clubs')
      for (const control of [sheet.getByRole('button', { name: 'Back', exact: true }), sheet.getByRole('link', { name: /^All of Clubs/ })]) {
        const r = await ringOnGround(page, control)
        seen[`${scheme} sheet level ${r.name}`] = r
        expect([r.ring.style, r.ring.width], r.name).toEqual(['solid', '2px'])
        expect(r.ring.colour, `${scheme} sheet level: ${r.name}`).toBe(scheme === 'light' ? NAVY : GOLD)
        expect(r.ratio, `${scheme} sheet level: ${r.name} on ${r.ground}`).toBeGreaterThanOrEqual(3)
      }
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      // The tablet row's controls, on its navy.
      await page.setViewportSize({ width: 900, height: 1024 })
      await openHeader(page, '/clubs')
      const row = siteHeader(page).locator('[data-slot="site-header-row"]').locator('a, button')
      const count = await row.count()
      expect(count, 'the brand link, Search, two sections, Log in and Menu').toBe(6)
      for (let i = 0; i < count; i++) {
        const r = await ringOnGround(page, row.nth(i))
        seen[`${scheme} tablet ${r.name}`] = r
        expect([r.ring.style, r.ring.width], r.name).toEqual(['solid', '2px'])
        expect([r.ring.colour, r.ground], `${scheme} tablet: ${r.name}`).toEqual([GOLD, NAVY])
        expect(r.ratio, `${scheme} tablet: ${r.name}`).toBeGreaterThanOrEqual(3)
      }
    }
    await testInfo.attach('bar-and-sheet-rings.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on: the window narrowed from 1280 to 1023 to 767 and widened back draws the desktop header, the tablet header and the app bar in place, one banner at a time, with no new page load and --header-h 64, 64, 56 and 64; a drawer open at 1023 closes as the window crosses 1024, and stays open as the sheet above the tab bar as it crosses 767', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new chrome\'s bars come with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [1280, 1023, 767], 'the desktop header, the tablet header and the app bar')
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    // A mark on the page itself, which a new page load would lose.
    await page.evaluate(() => ((window as unknown as { fxSamePage: boolean }).fxSamePage = true))
    const bar = () =>
      page.evaluate((site) => {
        const header = document.querySelector(site.header)!
        return { slot: header.getAttribute('data-slot'), form: header.getAttribute('data-form'), written: document.documentElement.style.getPropertyValue('--header-h') }
      }, SITE)
    const steps = [
      [1280, { slot: 'site-header', form: 'desktop', written: '64px' }],
      [1023, { slot: 'site-header', form: 'tablet', written: '64px' }],
      [767, { slot: 'app-bar', form: null, written: '56px' }],
      [1023, { slot: 'site-header', form: 'tablet', written: '64px' }],
      [1280, { slot: 'site-header', form: 'desktop', written: '64px' }],
    ] as const
    for (const [width, expected] of steps) {
      await page.setViewportSize({ width, height: 800 })
      await expect.poll(() => bar(), `${width}`).toEqual(expected)
      await expect(siteHeader(page), `${width}: one banner`).toHaveCount(1)
      await expect(brandLink(page)).toHaveAccessibleName(NEW_NAMES.home)
    }
    expect(await page.evaluate(() => (window as unknown as { fxSamePage?: boolean }).fxSamePage), 'the same page, never loaded again').toBe(true)
    // A drawer open at 1023 closes as the window crosses 1024, where the desktop header has no Menu button.
    await page.setViewportSize({ width: 1023, height: 800 })
    await expect.poll(() => bar()).toEqual(steps[1][1])
    await openSheet(page)
    await page.setViewportSize({ width: 1024, height: 800 })
    await expect(menuSheet(page), 'crossing to 1024').toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(siteHeader(page)).toHaveCount(1)
    // As it crosses 767 the one sheet the bars and the tab bar share stays open (WS02 step 7): the app bar draws it
    // as the full sheet above the tab bar, its Menu tab drawn as the current tab (decision 118), and Esc closes it.
    await page.setViewportSize({ width: 1023, height: 800 })
    await expect.poll(() => bar()).toEqual(steps[1][1])
    await openSheet(page)
    await page.setViewportSize({ width: 767, height: 800 })
    await expect.poll(() => bar(), 'crossing to 767').toEqual(steps[2][1])
    await expect(menuSheet(page)).toHaveCount(1)
    await expect(menuSheet(page)).toHaveAttribute('data-shape', 'full')
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(menuTab(page)).toHaveText(NEW_NAMES.menu)
    await expect(menuTab(page)).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(menuSheet(page)).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(siteHeader(page)).toHaveCount(1)
    expect(await page.evaluate(() => (window as unknown as { fxSamePage?: boolean }).fxSamePage), 'the same page, never loaded again').toBe(true)
    expect(external).toEqual([])
  })

  test('a11y-off at 390 by 844 and 768 by 1024: today\'s header, with no app bar, no tablet form and no --header-h, as today', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    onlyToday(testInfo, 'header', [390, 768], 'today\'s header below 1024 pixels')
    for (const [width, height] of [[390, 844], [768, 1024]] as const) {
      await page.setViewportSize({ width, height })
      await openHeader(page, '/')
      await expect(siteHeader(page)).toHaveCount(1)
      const state = await page.evaluate((site) => {
        const header = document.querySelector(site.header)!
        return {
          slot: header.getAttribute('data-slot'),
          form: header.getAttribute('data-form'),
          appBars: document.querySelectorAll('[data-slot="app-bar"]').length,
          sheets: document.querySelectorAll('[data-slot="menu-sheet"]').length,
          written: document.documentElement.style.getPropertyValue('--header-h'),
        }
      }, SITE)
      expect(state, `${width}`).toEqual({ slot: null, form: null, appBars: 0, sheets: 0, written: '' })
      if (width === 390) await expect(siteHeader(page).getByRole('button', { name: OPEN_MENU }), 'today\'s menu button').toBeVisible()
    }
    expect(external).toEqual([])
  })
})

// ── The phone's tab bar and the Menu tab ───────────────────────────────────

/**
 * The tab bar's words as src/lib/nav.ts gives them: the browser tests cannot
 * load that file, so they are written here, as SECTION_WORDS is, and
 * test/unit/bottom-dock.test.tsx holds them to navTabs, navLabel and the
 * Menu tab's words while the sheet is open. A helper, read only by checks
 * marked as the new chrome's, since Menu is a name only the new chrome
 * gives.
 */
// With tabBarHome on the bar has five tabs; Log in is the top button of the Menu sheet.
const tabWords = () => ['Home', 'Tournaments', CHROME_NAMES.clubs, 'Scholastic', NEW_NAMES.menu] as const

/** The Menu tab as the page holds it, read through the helper's selector, since the open sheet hides it from assistive technology. */
const tabState = (page: Page) =>
  menuTab(page).evaluate((tab) => ({
    words: (tab.textContent ?? '').trim(),
    expanded: tab.getAttribute('aria-expanded'),
    controls: tab.getAttribute('aria-controls'),
    hidden: !!tab.closest('[aria-hidden="true"]'),
    // Drawn as the current tab: its bar, and the tabs that carry one.
    marked: [...tab.closest('[data-slot="tab-bar"]')!.querySelectorAll('[data-slot="tab-mark"]')].map((mark) => (mark.parentElement!.textContent ?? '').trim()),
  }))

/** A press at the middle of a control's box, as a finger or a mouse makes it, never through a locator's click. */
async function pressAt(page: Page, control: Locator) {
  const box = await control.boundingBox()
  expect(box, 'the control drawn').not.toBeNull()
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
}

test.describe('the phone\'s tab bar and the Menu tab with the chrome on (WS02 step 7)', () => {
  test.use({ reducedMotion: 'reduce' })

  for (const width of [390, 320] as const) {
    test(`a11y-on at ${width} by 844, light and dark: AC3, the Menu tab opens the sheet, still reading Menu, drawn as the one current tab, with aria-expanded and naming the sheet while it is open, the focus on "Close menu" and held inside the sheet both ways; Esc, the close control and a press on the Menu tab each close it with the focus back on the Menu tab (decision 118)`, async ({ page, external }, testInfo) => {
      only(testInfo, ON, 'the tab bar comes with the chrome, on a11y-on')
      onlyNew(testInfo, 'header', [width], 'the tab bar and the app bar\'s sheet')
      await page.setViewportSize({ width, height: 844 })
      const seen: Record<string, unknown> = {}
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await openQuiet(page, '/')
        await expect(tabBar(page)).toHaveCount(1)
        await expect(tabBar(page).locator('a, button')).toHaveText([...tabWords()])
        // On the home page the Home tab is the page's own (tabBarHome).
        expect(await tabState(page), `${scheme}: shut`).toEqual({ words: NEW_NAMES.menu, expanded: 'false', controls: null, hidden: false, marked: ['Home'] })
        await expect(menuTab(page)).toHaveAttribute('aria-haspopup', 'dialog')
        const tab = menuTab(page)
        const sheet = menuSheet(page)
        const close = sheet.getByRole('button', { name: CLOSE_MENU })
        const last = sheetAppearance(page).getByRole('button', { name: 'Dark' })
        const ways = ['Esc', 'the close control', 'a press on the Menu tab'] as const
        for (const way of ways) {
          await expect(page.locator('[data-slot="menu-sheet-scrim"]')).toHaveCount(0)
          await pressAt(page, tab)
          await expect(sheet).toBeVisible()
          await expect(sheet).toHaveAttribute('data-shape', 'full')
          await expect(close).toBeFocused()
          // The tab keeps its word, is drawn as the current tab and names the sheet, behind the sheet and hidden from screen readers with the rest of the page.
          expect(await tabState(page), `${scheme}, ${way}: open`).toEqual({ words: NEW_NAMES.menu, expanded: 'true', controls: await sheet.getAttribute('id'), hidden: true, marked: [NEW_NAMES.menu] })
          // Its icon in the gold-ink token: #866a1e in the light look, brand gold in dark mode.
          expect(await menuTab(page).locator('svg').evaluate((icon) => getComputedStyle(icon).color), `${scheme}: the gold icon`).toBe(scheme === 'light' ? SHEET_HERE_WORDS : GOLD_INK_DARK)
          // The focus stays inside: Tab from its last control comes back to its first, and Shift+Tab goes the other way.
          await last.focus()
          await page.keyboard.press('Tab')
          await expect(close).toBeFocused()
          await page.keyboard.press('Shift+Tab')
          await expect(last).toBeFocused()
          if (way === 'Esc') await page.keyboard.press('Escape')
          else if (way === 'the close control') await close.click()
          // A locator's click would wait for the tab to take presses, which it does not while the modal sheet holds them:
          // the press at its place lands outside the sheet, which closes it, and opens nothing.
          else await pressAt(page, tab)
          await expect(sheet, `${scheme}, ${way}`).toHaveCount(0)
          await expect(tab, `${scheme}, ${way}: the focus back on the Menu tab`).toBeFocused()
          expect(await tabState(page), `${scheme}, ${way}: shut again`).toEqual({ words: NEW_NAMES.menu, expanded: 'false', controls: null, hidden: false, marked: ['Home'] })
          await expect(page.getByRole('dialog')).toHaveCount(0)
        }
        seen[scheme] = await tabState(page)
      }
      await testInfo.attach(`menu-tab-${width}.json`, { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
      expect(external).toEqual([])
    })
  }

  test('a11y-on at 390 by 844: AC6, Donate two taps away, the Menu tab and then the first row of the sheet\'s More card, in view without a scroll, which opens today\'s donation dialog; Esc closes it with nothing sent, the focus back on the Menu tab', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the tab bar comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the tab bar and the app bar\'s sheet')
    const sent: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/donations')) sent.push(`${request.method()} ${request.url()}`)
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await openQuiet(page, '/')
    // The first tap: the Menu tab.
    await pressAt(page, menuTab(page))
    const sheet = menuSheet(page)
    await expect(sheet).toBeVisible()
    const donate = sheet.locator('[data-slot="menu-sheet-more"] > li').first().locator('button')
    await expect(donate).toHaveText(NEW_NAMES.donate)
    await expect(donate).toBeInViewport({ ratio: 1 })
    // The second tap: Donate, the first row of the More card.
    await pressAt(page, donate)
    const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
    await expect(dialog).toBeVisible()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(menuTab(page)).toBeFocused()
    expect(sent, 'nothing sent').toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844, signed out: AC16, Log in in the Menu sheet (the tab bar has no Log in tab with tabBarHome on) on /tournaments?when=weekend#list hands /login that whole address, path, query and hash, and on /forgot-password no page of its own, never the password page', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the tab bar comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390], 'the Menu sheet\'s Log in')
    // The router keeps a location's state in the page's history entry, under usr.
    const handed = () => page.evaluate(() => ((window.history.state as { usr?: unknown } | null)?.usr ?? null))
    /** Opens the Menu sheet from the Menu tab, and gives its Log in. */
    const logIn = async () => (await openSheet(page)).sheet.getByRole('link', { name: CHROME_NAMES.logIn, exact: true })
    const address = '/tournaments?when=weekend#list'
    await page.setViewportSize({ width: 390, height: 844 })
    await openHeader(page, address)
    const first = await logIn()
    await expect(first).toHaveAttribute('href', '/login')
    await pressAt(page, first)
    await expect(page).toHaveURL(/\/login$/)
    expect(await handed()).toEqual({ from: address })
    // On /login no tab is the current one: Log in is in the sheet, not in the bar.
    await expect(tabBar(page).locator('[aria-current="page"]')).toHaveCount(0)
    // On a password page reached on its own, the tab hands /login no page, so signing in never brings the person back to a password form.
    await openHeader(page, '/forgot-password')
    await pressAt(page, await logIn())
    await expect(page).toHaveURL(/\/login$/)
    expect(((await handed()) as { from?: unknown } | null)?.from).toBeUndefined()
    expect(external).toEqual([])
  })
})

// ── The new footer (AC7, AC8, AC11, AC13, AC18 and Q32) ────────────────────

/** The association's address, the Contact column's first link. */
const EMAIL = 'info@louisianachess.org'
/**
 * The new footer's four columns on the a11y-on build, with newMembership
 * off and newTournaments, newNews, newClubs and newAbout on, as src/lib/nav.ts
 * gives them (Calendar joins Play with newTournaments and Results with newNews, and State champions is at /about/champions; Glossary closes Play now that the glossary ships on): each column's heading and its links, each link's words and
 * address, in order. Donate is the brand block's alone since the chrome
 * design review that followed decision 118. The browser tests cannot load that file; test/unit/footer.test.tsx holds
 * the footer to it, entry by entry.
 */
const FOOTER_COLUMNS = [
  ['Play', [['Tournaments', '/tournaments'], ['Calendar', '/tournaments?view=calendar'], ['Results', '/results'], ['Scholastic', '/scholastic'], ['Run a tournament', '/run-a-tournament'], ['Scoresheet scanner', '/scanner']]],
  ['Community', [['Clubs', '/clubs'], ['Club map', '/clubs#map'], ['List or update your club', '/contact?subject=club'], ['Suggest a club', '/clubs/suggest'], ['News', '/news'], FACEBOOK_ROW]],
  ['About', [['About LCA', '/about'], ['Our history', '/history'], ['Board and regions', '/about/board'], ['Bylaws and rules', '/about/bylaws'], ['Minutes', '/about/minutes'], ['Annual meeting', '/meeting'], ['State champions', '/about/champions']]],
  ['Help and contact', [[EMAIL, `mailto:${EMAIL}`], ['Contact', '/contact'], ['Membership help', '/contact?subject=membership'], ['Website help', '/support'], ['Become a sponsor', '/sponsor'], ['Glossary', '/glossary']]],
] as const
/** The brand block's two buttons for a visitor signed out: the join slot, Join LCA, and Donate. */
const FOOTER_BRAND = [['Join LCA', '/membership'], ['Donate', null]] as const
/**
 * The trust line's links: none since the chrome design review that followed
 * decision 118, as the About column holds the governance pages' one way in (decision 121).
 */
const FOOTER_TRUST: readonly (readonly [string, string])[] = []
/** The trust line's facts, before its links. */
const TRUST_FACTS = ['US Chess state affiliate', 'Louisiana\'s chess community since 1909'] as const
/** The Appearance control's three buttons. */
const APPEARANCE_BUTTONS = ['System', 'Light', 'Dark'] as const
/**
 * The labels that name one page each (AC11), with that page's address on
 * the a11y-on build: wherever the chrome draws a link to the page, its
 * words are the label, and no link with those words goes anywhere else.
 */
const ONE_LABEL = [
  ['State champions', '/about/champions'],
  ['Scholastic', '/scholastic'],
  ['Contact', '/contact'],
] as const
/** The links the a11y-on build leaves out of the footer, since it turns none of their switches on, and the pages they wait for (Calendar and Results are drawn since newTournaments and newNews ship on). */
const FOOTER_WAITING: readonly string[] = []
const NOT_BUILT = ['/give'] as const
/** The Clubs page's map as the page draws it (decision 120): its own labelled group, drawn from the page's code with no map service. */
const MAP_NAME = 'Club map'
/** The new Clubs page's map (the clubs pages ship on with the new look): the same page code drawn over a plain sheet, which the page asks for with this flag in the browser tests. */
const NEW_MAP_NAME = 'Map of the clubs'

/** A footer control as the focus names it: a link by its words, or a button by its words when it has no address. */
const stopName = (words: string, href: string | null) => `${href === null ? 'button' : 'a'} ${words}`

/** The footer's controls in the page's order below 768 pixels for a visitor signed out, each with what it says of its list: every fold starts closed. */
const FOLDED_ORDER: readonly (readonly [string, string | null])[] = [
  ...FOOTER_BRAND.map(([words, href]) => [stopName(words, href), null] as const),
  ...FOOTER_COLUMNS.map(([title]) => [`button ${title}`, 'false'] as const),
  ...FOOTER_TRUST.map(([words, href]) => [stopName(words, href), null] as const),
  ...APPEARANCE_BUTTONS.map((words) => [`button ${words}`, null] as const),
]

/** The repository's root, where the logo's files are read from. */
const ROOT = join(import.meta.dirname, '../..')
/**
 * The logo's three files as the repository holds them: the 400 pixel
 * original, and the two once sized for the footer (WS02 step 8), whose place
 * the rook mark took in the chrome design review that followed decision 118.
 */
const LOGO_400 = readFileSync(join(ROOT, 'src/assets/lca-logo.webp'))
const LOGO_56 = readFileSync(join(ROOT, 'src/assets/lca-logo-56.webp'))
const LOGO_112 = readFileSync(join(ROOT, 'src/assets/lca-logo-112.webp'))

/**
 * The new footer as drawn: its slot and ring ground, the brand block's
 * name, sentence and controls, each column's name, heading and links with
 * its fold, the trust line's items, links and dots, and the Appearance control's buttons. Each control with its
 * tag, its words, its address and how it opens.
 */
function footerAsDrawn(page: Page) {
  return page.evaluate((site) => {
    const footer = document.querySelector(site.newFooter)!
    const words = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
    const control = (el: Element) => ({ kind: el.tagName.toLowerCase(), words: words(el), href: el.getAttribute('href'), target: el.getAttribute('target'), rel: el.getAttribute('rel') })
    const brand = footer.querySelector(site.footerBrand)!
    const trust = footer.querySelector(site.trustLine)!
    const times = trust.querySelectorAll('time').length
    return {
      slot: footer.getAttribute('data-slot'),
      ring: footer.getAttribute('data-ring-ground'),
      ground: getComputedStyle(footer).backgroundColor,
      name: words(brand.querySelector('span')),
      sentence: words(brand.querySelector('p')),
      brand: [...brand.querySelectorAll('a, button')].map(control),
      columns: [...footer.querySelectorAll(site.footerColumn)].map((nav) => {
        const heading = nav.querySelector(':scope > h2')
        const toggle = heading?.querySelector('button') ?? null
        const list = nav.querySelector(':scope > ul')!
        return {
          tag: nav.tagName.toLowerCase(),
          name: nav.getAttribute('aria-label') ?? words(document.getElementById(nav.getAttribute('aria-labelledby') ?? '')),
          heading: words(heading),
          fold: toggle ? { expanded: toggle.getAttribute('aria-expanded'), names: toggle.getAttribute('aria-controls') === list.id } : null,
          shown: list.getClientRects().length > 0,
          links: [...list.querySelectorAll(':scope > li > a, :scope > li > button')].map(control),
        }
      }),
      trust: {
        name: trust.getAttribute('aria-label'),
        items: [...trust.children].map((li) => words(li.lastElementChild)),
        dots: [...trust.querySelectorAll(':scope > li > [aria-hidden="true"]')].map((dot) => words(dot)),
        links: [...trust.querySelectorAll('a, button')].map(control),
        times,
        metas: document.querySelectorAll('meta[name="build-date"]').length,
      },
      appearance: [...footer.querySelectorAll(`${site.footerBase} [role="group"] button`)].map((button) => words(button)),
      controls: footer.querySelectorAll('a, button').length,
    }
  }, SITE)
}

/** The four fold buttons below 768 pixels, in the columns' order. */
const foldButtons = (page: Page) => siteFooter(page).locator(`${SITE.footerColumn} > h2 > button`)

/**
 * Each column's fold as drawn: its heading's words, whether the heading
 * holds a button, what the button says of its list and whether it names
 * it, whether the list is hidden and shows, the chevron's turn, and the
 * transitions and animations of the button, the chevron and the list.
 */
const foldsAsDrawn = (page: Page) =>
  siteFooter(page).locator(SITE.footerColumn).evaluateAll((navs) =>
    navs.map((nav) => {
      const heading = nav.querySelector(':scope > h2')!
      const button = heading.querySelector('button')
      const chevron = button?.querySelector('svg') ?? null
      const list = nav.querySelector(':scope > ul') as HTMLElement
      const parts = [button, chevron, list].filter((el): el is NonNullable<typeof el> => el !== null)
      return {
        words: (heading.textContent ?? '').trim(),
        button: button !== null,
        expanded: button?.getAttribute('aria-expanded') ?? null,
        names: button !== null && button.getAttribute('aria-controls') === list.id,
        hidden: list.hidden,
        shown: list.getClientRects().length > 0,
        turn: chevron ? getComputedStyle(chevron).rotate : null,
        transitions: parts.map((el) => getComputedStyle(el).transitionDuration),
        animations: parts.flatMap((el) => el.getAnimations()).length,
      }
    }),
  )

/** Opens every fold, or closes every one, by a press on each button that says otherwise. */
async function setFolds(page: Page, open: boolean) {
  const buttons = foldButtons(page)
  const count = await buttons.count()
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i)
    if ((await button.getAttribute('aria-expanded')) !== String(open)) await button.click()
    await expect(button).toHaveAttribute('aria-expanded', String(open))
  }
}

/**
 * Puts the whole footer on the screen, clear of the bars that stay in the
 * window: the window made tall enough to hold it under the bar, and the
 * page scrolled to its end, where the footer's last line ends at the dock's
 * top. axe's target-size rule counts a link that a fixed bar lies over at
 * the moment of the scan as too small to press, where a person scrolls it
 * out from under the bar; so a scan made this way reads every control of
 * the footer whole, as it is drawn.
 */
async function wholeFooterInView(page: Page, width: number, height: number) {
  const tall = await siteFooter(page).evaluate((footer) => Math.ceil(footer.getBoundingClientRect().height))
  await page.setViewportSize({ width, height: Math.max(height, tall + 160) })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await frames(page)
  const clear = await page.evaluate((site) => {
    const box = document.querySelector(site.newFooter)!.getBoundingClientRect()
    const bar = document.querySelector(site.header)?.getBoundingClientRect() ?? null
    return box.top >= (bar?.bottom ?? 0) - 0.5 && box.bottom <= window.innerHeight + 0.5
  }, SITE)
  expect(clear, `at ${width}: the whole footer on the screen, below the bar`).toBe(true)
}

/** Every link inside a part of the chrome, with the words that name its page (a sheet section's name without its note, a menu row's without "You are here", a tab's without its icon) and its address. */
const namedLinks = (part: Locator) =>
  part.evaluate((root) =>
    [...root.querySelectorAll('a[href]')].map((a) => {
      const name = a.querySelector(':scope > span > span:first-child') ?? a.querySelector(':scope > span:not([aria-hidden="true"])') ?? a
      return { words: (name.textContent ?? '').replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') }
    }),
  )

/** A top and a bottom, as a box is read against the bars. */
interface Edges {
  top: number
  bottom: number
}

/** Whether a box lies under another, by more than half a pixel. */
const under = (box: Edges, over: Edges | null) => !!over && box.bottom > over.top + 0.5 && box.top < over.bottom - 0.5

/** One stop of a walk with the keyboard: the control as the focus names it, the part of the frame it is in, what it says of a list it opens, and its box against the bar's and the dock's. */
interface WalkStop {
  again: boolean
  name: string
  part: 'skip' | 'bar' | 'main' | 'dock' | 'footer' | 'other'
  expanded: string | null
  controls: string | null
  box: Edges
  bar: Edges | null
  dock: Edges | null
}

/** Where the focus is, as a stop of a walk, or null while it is on nothing; the page remembers each control, so a walk knows when the focus comes round. */
const walkStop = (page: Page): Promise<WalkStop | null> =>
  page.evaluate((site) => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body || el === document.documentElement) return null
    const remembered = window as unknown as { fxWalked?: WeakSet<Element> }
    remembered.fxWalked ??= new WeakSet()
    const again = remembered.fxWalked.has(el)
    remembered.fxWalked.add(el)
    const edges = (r: DOMRect) => ({ top: r.top, bottom: r.bottom })
    const bar = document.querySelector(site.header)
    const drawnDock = document.querySelector(site.dock)
    const part = el.hasAttribute('data-skip-link')
      ? 'skip'
      : drawnDock?.contains(el)
        ? 'dock'
        : document.querySelector(site.newFooter)?.contains(el)
          ? 'footer'
          : document.querySelector('main')?.contains(el)
            ? 'main'
            : bar?.contains(el)
              ? 'bar'
              : 'other'
    return {
      again,
      name: `${el.tagName.toLowerCase()} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()}`,
      part: part as WalkStop['part'],
      expanded: el.getAttribute('aria-expanded'),
      controls: el.getAttribute('aria-controls'),
      box: edges(el.getBoundingClientRect()),
      bar: bar ? edges(bar.getBoundingClientRect()) : null,
      dock: drawnDock ? edges(drawnDock.getBoundingClientRect()) : null,
    }
  }, SITE)

/** Tab from the top of the page, one press at a time, until the focus leaves the page or comes round again: every stop on the way. */
async function walkFromTop(page: Page): Promise<WalkStop[]> {
  const stops: WalkStop[] = []
  for (let n = 0; n < 400; n++) {
    await page.keyboard.press('Tab')
    const at = await walkStop(page)
    if (at === null) {
      if (stops.length > 0) break
      continue
    }
    if (at.again) break
    stops.push(at)
  }
  return stops
}

/** A tab of the tab bar as the focus names it, by its place: the first three are links, and the Menu tab a button. */
const asTabStop = (words: string, i: number) => `${i < 4 ? 'a' : 'button'} ${words}`

/** The footer's mark, the rook mark of the header, in its brand block. */
const footerMark = (page: Page) => siteFooter(page).locator(`${SITE.footerBrand} ${SITE.mark}`)

/**
 * The footer's mark as drawn: its box, whether it is hidden from screen
 * readers, its fill, what is painted behind it between it and the footer
 * and what recolours it, the footer's own ground, and whether it is what is
 * drawn at its middle.
 */
const markAsDrawn = (mark: Locator) =>
  mark.evaluate((svg: SVGSVGElement, site) => {
    const footer = svg.closest(site.newFooter)!
    const behind: string[] = []
    const recolour: string[] = []
    for (let at: Element | null = svg; at && at !== footer; at = at.parentElement) {
      const s = getComputedStyle(at)
      const tag = `<${at.tagName.toLowerCase()}>`
      if (s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || s.boxShadow !== 'none') behind.push(`${tag} ${s.backgroundColor} ${s.backgroundImage} ${s.boxShadow}`)
      if (s.filter !== 'none' || s.opacity !== '1' || s.mixBlendMode !== 'normal') recolour.push(`${tag} filter ${s.filter}, opacity ${s.opacity}, blend ${s.mixBlendMode}`)
    }
    svg.scrollIntoView({ block: 'center' })
    const box = svg.getBoundingClientRect()
    const atMiddle = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return {
      box: [Math.round(box.width), Math.round(box.height)],
      hidden: svg.getAttribute('aria-hidden'),
      fill: getComputedStyle(svg).fill,
      behind,
      recolour,
      ground: getComputedStyle(footer).backgroundColor,
      onTop: atMiddle !== null && (atMiddle === svg || svg.contains(atMiddle)),
    }
  }, SITE)

/** Every response a page receives from now on, kept to read its bytes, and how many of the page's requests are still on their way. */
function watchResponses(page: Page) {
  const seen: Response[] = []
  let open = 0
  page.on('request', () => {
    open += 1
  })
  page.on('requestfinished', () => {
    open -= 1
  })
  page.on('requestfailed', () => {
    open -= 1
  })
  page.on('response', (response) => {
    seen.push(response)
  })
  return { seen, open: () => open }
}

/** The bytes of each response that has any, with its address: a redirect has none. */
async function bodiesOf(responses: readonly Response[]) {
  const bodies = await Promise.all(responses.map(async (response) => {
    try {
      return { url: response.url(), body: await response.body() }
    } catch {
      return null
    }
  }))
  return bodies.filter((b): b is { url: string; body: Buffer } => b !== null)
}

/**
 * Scrolls through the page to its end, half a window at a time, so every
 * image that loads as it nears the screen has been asked for, then waits
 * until nothing the page asked for is still on its way.
 */
async function throughThePage(page: Page, open: () => number) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo(0, y)
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }
  })
  await expect.poll(open, 'every request the page made answered').toBe(0)
}

test.describe('the new footer with the chrome on (WS02 step 8)', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a11y-on at 390 by 844 and 1280 by 800, light and dark: AC7, the Contact column opens with info@louisianachess.org as a mailto link, and the trust line holds its two facts, with no date, no time element and no build-date meta', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer\'s Contact column and trust line')
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height })
        await openQuiet(page, '/')
        const where = `${scheme} at ${width}`
        // The Help and contact column, its fold opened below 768 pixels, where every fold starts closed, and its first link the association's address.
        if (width < 768) await foldButtons(page).nth(3).click()
        const email = siteFooter(page).getByRole('navigation', { name: 'Help and contact', exact: true }).getByRole('listitem').first().getByRole('link')
        await expect(email, where).toBeVisible()
        await expect(email, where).toHaveAccessibleName(EMAIL)
        await expect(email, where).toHaveAttribute('href', `mailto:${EMAIL}`)
        expect(await email.getAttribute('target'), `${where}: the mail program, not a new tab`).toBeNull()
        await expect(email.locator('svg'), `${where}: its icon hidden from screen readers`).toHaveAttribute('aria-hidden', 'true')
        // The trust line: its two facts, no date, and no build-date meta in the page.
        const drawn = await footerAsDrawn(page)
        expect(drawn.trust.name, where).toBe('About this site')
        expect(drawn.trust.items, where).toEqual([...TRUST_FACTS, ...FOOTER_TRUST.map(([words]) => words)])
        expect(drawn.trust.times, `${where}: no time element`).toBe(0)
        expect(drawn.trust.metas, `${where}: no build-date meta`).toBe(0)
        // A middle dot between the items from 1024 pixels up (768 before WS02 step 9), hidden from screen readers, and none below.
        expect(drawn.trust.dots, where).toEqual(width < 1024 ? [] : Array(drawn.trust.items.length - 1).fill('·'))
        seen[where] = drawn.trust
      }
    }
    await testInfo.attach('footer-trust-line.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844 and 1280 by 800: AC8 and AC11, the footer\'s links and buttons are the entries\' words and addresses in their order, column by column, the brand block\'s two and no link in the trust line; and Board and regions, Bylaws and rules, Minutes, State champions, Scholastic and Contact each name one page, in the same words wherever the header, the sheet, the tab bar and the footer draw a link to it', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer\'s links and buttons')
    onlyNew(testInfo, 'header', [390, 1280], 'the desktop header\'s About menu, the Menu sheet and the tab bar')
    /** A link or a button as the footer draws an entry: a page in the same tab, the address and the Facebook page leaving the site, the Facebook page in a new tab. */
    const entry = ([words, href]: readonly [string, string | null]) => ({
      kind: href === null ? 'button' : 'a',
      words,
      href,
      target: href?.startsWith('https:') ? '_blank' : null,
      rel: href === null || href.startsWith('/') ? null : 'noopener noreferrer',
    })
    const places: Record<string, { words: string; href: string | null }[]> = {}
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await openQuiet(page, '/')
      const drawn = await footerAsDrawn(page)
      const where = `at ${width}`
      expect([drawn.slot, drawn.ring, drawn.ground], where).toEqual(['site-footer', 'navy', NAVY])
      expect([drawn.name, drawn.sentence], `${where}: the brand block's words`).toEqual(['Louisiana Chess Association', 'Tournaments, clubs and scholastic chess across Louisiana.'])
      expect(drawn.brand, `${where}: the brand block's buttons`).toEqual(FOOTER_BRAND.map(entry))
      expect(drawn.columns.map((c) => [c.tag, c.name, c.heading]), `${where}: four navs, each named by its heading, About by About LCA`).toEqual(FOOTER_COLUMNS.map(([title]) => ['nav', title === 'About' ? 'About LCA' : title, title]))
      for (const [i, [title, links]] of FOOTER_COLUMNS.entries()) expect(drawn.columns[i].links, `${where}: ${title}`).toEqual(links.map(entry))
      expect(drawn.trust.links, `${where}: the trust line`).toEqual(FOOTER_TRUST.map(entry))
      expect(drawn.appearance, `${where}: the Appearance control`).toEqual([...APPEARANCE_BUTTONS])
      const links = FOOTER_COLUMNS.reduce((sum, [, column]) => sum + column.length, 0)
      const folds = width < 768 ? FOOTER_COLUMNS.length : 0
      expect(drawn.controls, `${where}: no other link or button`).toBe(FOOTER_BRAND.length + folds + links + FOOTER_TRUST.length + APPEARANCE_BUTTONS.length)
      places[`the footer ${where}`] = await namedLinks(siteFooter(page))
      if (width >= 1024) {
        await aboutButton(page).click()
        await expect(aboutPanel(page)).toBeVisible()
        places[`the header ${where}, its About menu open`] = await namedLinks(siteHeader(page))
        await page.keyboard.press('Escape')
        await expect(aboutPanel(page)).toHaveCount(0)
      } else {
        places[`the tab bar ${where}`] = await namedLinks(tabBar(page))
        const { sheet } = await openSheet(page)
        places[`the sheet ${where}, at its top`] = await namedLinks(sheet)
        await page.keyboard.press('Escape')
        await expect(menuSheet(page)).toHaveCount(0)
      }
    }
    // How many links each part draws to each of the three pages, in ONE_LABEL's order: the tab bar draws one, to Scholastic
    // (tabBarHome), and the footer and the sheet draw each once, the sheet's Contact in its More card and not in a level
    // (decision 118), the footer's governance pages in its About column alone (decision 121); State champions is
    // the footer's and the sheet's, which has its own row after News, the More menu leaving it to Governance's tabs
    // (decisions 123 and 125, and the sheet's row since the phone Menu sheet took the build spec's rows).
    const drawnTo: Record<string, readonly number[]> = {
      'the footer at 390': [1, 1, 1],
      'the tab bar at 390': [0, 1, 0],
      'the sheet at 390, at its top': [1, 1, 1],
      'the footer at 1280': [1, 1, 1],
      'the header at 1280, its About menu open': [0, 1, 1],
    }
    expect(Object.keys(places)).toEqual(Object.keys(drawnTo))
    for (const [where, links] of Object.entries(places)) {
      for (const [i, [label, href]] of ONE_LABEL.entries()) {
        const times = drawnTo[where][i]
        expect(links.filter((l) => l.href === href).map((l) => l.words), `${where}: every link to ${href} reads ${label}`).toEqual(Array(times).fill(label))
        expect(links.filter((l) => l.words === label).map((l) => l.href), `${where}: every link reading ${label} goes to ${href}`).toEqual(Array(times).fill(href))
      }
    }
    await testInfo.attach('footer-one-label.json', { body: JSON.stringify(places, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  for (const route of ['/', '/tournaments', '/about']) {
    test(`a11y-on at 390 by 844, ${route} from a fresh load: AC13, Tab reaches "${SKIP}" first, the tab bar's five tabs right after the main's last control, then the footer's Join LCA, Donate, its four fold buttons, every one closed, and the three Appearance buttons; Enter opens each closed fold and Tab reaches each of its links, every control of the footer reached by keyboard and none under the dock`, async ({ page, external }, testInfo) => {
      only(testInfo, ON, 'the new footer and the tab bar come with the chrome, on a11y-on')
      onlyNew(testInfo, 'footer', [390], 'the new footer\'s fold')
      onlyNew(testInfo, 'header', [390], 'the app bar beside the tab bar')
      test.setTimeout(180_000)
      await page.setViewportSize({ width: 390, height: 844 })
      await openQuiet(page, route)
      const stops = await walkFromTop(page)
      const at = (i: number) => `${route}, stop ${i + 1}: ${stops[i]?.name}`
      expect([stops[0]?.part, stops[0]?.name], 'the first stop').toEqual(['skip', `a ${SKIP}`])
      const inDock = stops.flatMap((s, i) => (s.part === 'dock' ? [i] : []))
      expect(inDock.length, `${route}: the tab bar's tabs`).toBe(5)
      const first = inDock[0]
      expect(inDock, `${route}: the five tabs, one after another`).toEqual([first, first + 1, first + 2, first + 3, first + 4])
      expect(stops.slice(first, first + 5).map((s) => s.name)).toEqual(tabWords().map(asTabStop))
      expect(stops[first - 1]?.part, `${at(first - 1)}, the stop before the tabs, the main's last control`).toBe('main')
      expect(stops.slice(0, first).filter((s) => s.part === 'footer').map((s) => s.name), `${route}: no stop of the footer before the tabs`).toEqual([])
      const inFooter = stops.slice(first + 5)
      expect(inFooter.map((s) => s.part), `${route}: the footer's stops, right after the tabs, to the walk's end`).toEqual(inFooter.map(() => 'footer'))
      expect(inFooter.map((s) => [s.name, s.expanded]), `${route}: the footer's stops`).toEqual(FOLDED_ORDER)
      // Each fold button names its list.
      for (const stop of inFooter.filter((s) => s.expanded !== null)) expect(stop.controls, `${route}: ${stop.name} names its list`).toBeTruthy()
      for (const [i, stop] of stops.entries()) {
        if (stop.part === 'main' || stop.part === 'footer') expect(under(stop.box, stop.dock), `${at(i)} under the dock`).toBe(false)
        if (stop.part === 'footer') expect(under(stop.box, stop.bar), `${at(i)} under the app bar`).toBe(false)
      }
      // Enter on each closed fold opens it and Tab reaches each of its links, so every control of the footer is reached by keyboard.
      const reached = new Set(inFooter.map((s) => s.name))
      await keyboardFocus(page, foldButtons(page).first())
      for (const [i, [title, links]] of FOOTER_COLUMNS.entries()) {
        const fold = foldButtons(page).nth(i)
        await expect(fold, `${route}: on ${title}'s fold`).toBeFocused()
        await expect(fold).toHaveText(title)
        if ((await fold.getAttribute('aria-expanded')) === 'false') {
          await page.keyboard.press('Enter')
          await expect(fold, `${route}: Enter opens ${title}`).toHaveAttribute('aria-expanded', 'true')
          await expect(fold).toBeFocused()
        }
        for (const [words, href] of links) {
          await page.keyboard.press('Tab')
          const stop = await walkStop(page)
          expect([stop?.part, stop?.name], `${route}: ${title}'s links`).toEqual(['footer', stopName(words, href)])
          expect(under(stop!.box, stop!.dock), `${route}: ${words} under the dock`).toBe(false)
          expect(under(stop!.box, stop!.bar), `${route}: ${words} under the app bar`).toBe(false)
          reached.add(stop!.name)
        }
        if (i < FOOTER_COLUMNS.length - 1) await page.keyboard.press('Tab')
      }
      const every = await siteFooter(page).locator('a, button').evaluateAll((els) => els.map((el) => `${el.tagName.toLowerCase()} ${(el.textContent ?? '').replace(/\s+/g, ' ').trim()}`))
      expect(every.length, `${route}: the footer's controls`).toBe(FOOTER_BRAND.length + FOOTER_COLUMNS.length + FOOTER_COLUMNS.reduce((sum, [, links]) => sum + links.length, 0) + FOOTER_TRUST.length + APPEARANCE_BUTTONS.length)
      expect(every.filter((name) => !reached.has(name)), `${route}: every control of the footer reached by keyboard`).toEqual([])
      await testInfo.attach(`footer-tab-order-${route.replace(/\//g, '') || 'home'}.json`, { body: JSON.stringify(stops.map((s) => `${s.part}: ${s.name}${s.expanded === null ? '' : ` (aria-expanded ${s.expanded})`}`), null, 2), contentType: 'application/json' })
      expect(external).toEqual([])
    })
  }

  test('a11y-on: the fold, at 390 by 844 each column\'s heading an h2 holding a button that names its list, every one closed as it starts, each its own switch, kept across 768 pixels and a change of page, nothing moving whether reduced motion is asked for or not; at 768 by 1024, 1023 by 800 and 1280 by 800 plain headings over every list; the brand block and the base line never fold', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 768, 1023, 1024, 1280], 'the new footer\'s fold')
    const heights: Record<string, number> = {}
    const height = () => siteFooter(page).evaluate((el) => Math.round(el.getBoundingClientRect().height))
    /** Each column's state, in the columns' order: whether its button says open. */
    const opened = async () => (await foldsAsDrawn(page)).map((f) => f.expanded)
    /** Whether anything in the folds moves or would move: every transition 0s and no animation. */
    const still = async (what: string) => {
      const folds = await foldsAsDrawn(page)
      expect(folds.flatMap((f) => f.transitions).filter((d) => d !== '0s'), `${what}: a transition`).toEqual([])
      expect(folds.map((f) => f.animations), `${what}: an animation`).toEqual([0, 0, 0, 0])
    }
    /** The brand block and the base line, drawn whole at every width, with nothing in them that opens or closes. */
    const neverFolded = async (what: string) => {
      await expect(siteFooter(page).locator(SITE.footerBrand), what).toBeVisible()
      await expect(siteFooter(page).locator(SITE.footerBase), what).toBeVisible()
      await expect(siteFooter(page).locator(`${SITE.footerBrand} [aria-expanded], ${SITE.footerBase} [aria-expanded]`), what).toHaveCount(0)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    for (const motion of ['reduce', 'no-preference'] as const) {
      await page.emulateMedia({ reducedMotion: motion })
      await openQuiet(page, '/')
      const start = await foldsAsDrawn(page)
      // Every list starts closed, so the phone's footer starts short (Contact started open until the chrome design review that followed decision 118).
      expect(start.map((f) => [f.words, f.button, f.expanded, f.names]), `${motion}: each heading a button naming its list`).toEqual(FOOTER_COLUMNS.map(([title]) => [title, true, 'false', true]))
      expect(start.map((f) => [f.hidden, f.shown]), `${motion}: the closed lists hidden`).toEqual(FOOTER_COLUMNS.map(() => [true, false]))
      expect(start.map((f) => f.turn), `${motion}: no chevron turned`).toEqual(FOOTER_COLUMNS.map(() => 'none'))
      await still(`${motion}, as it starts`)
      await neverFolded(`${motion} at 390`)
      if (motion === 'reduce') heights['390, as it starts'] = await height()
      // Each column its own switch.
      const buttons = foldButtons(page)
      const steps = [
        [0, ['true', 'false', 'false', 'false']],
        [1, ['true', 'true', 'false', 'false']],
        [0, ['false', 'true', 'false', 'false']],
        [3, ['false', 'true', 'false', 'true']],
        [3, ['false', 'true', 'false', 'false']],
      ] as const
      for (const [i, after] of steps) {
        await buttons.nth(i).click()
        expect(await opened(), `${motion}: a press on ${FOOTER_COLUMNS[i][0]}`).toEqual(after)
        await still(`${motion}, after a press on ${FOOTER_COLUMNS[i][0]}`)
      }
      expect((await foldsAsDrawn(page)).map((f) => [f.hidden, f.shown, f.turn]), motion).toEqual([[true, false, 'none'], [false, true, '180deg'], [true, false, 'none'], [true, false, 'none']])
    }
    // Every list open, for its height, then closed again but Community.
    await setFolds(page, true)
    heights['390, every list open'] = await height()
    for (const i of [0, 2, 3]) await foldButtons(page).nth(i).click()
    expect(await opened()).toEqual(['false', 'true', 'false', 'false'])
    // Kept across 768 pixels: plain from 800, and as it was once the window narrows again.
    await page.setViewportSize({ width: 800, height: 1024 })
    await expect(foldButtons(page)).toHaveCount(0)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(foldButtons(page)).toHaveCount(4)
    expect(await opened(), 'kept across 768 pixels').toEqual(['false', 'true', 'false', 'false'])
    // Kept across a change of page: News, followed from the open Community column.
    await siteFooter(page).getByRole('link', { name: 'News', exact: true }).click()
    await expect(page).toHaveURL(/\/news$/)
    await expect(page.getByRole('heading', { level: 1, name: 'News' })).toBeVisible()
    await expect(siteFooter(page)).toBeVisible()
    expect(await opened(), 'kept across a change of page').toEqual(['false', 'true', 'false', 'false'])
    // From 768 pixels up: plain headings over every list, the brand block and the base line as below.
    for (const [width, h] of [[768, 1024], [1023, 800], [1024, 800], [1280, 800]] as const) {
      await page.setViewportSize({ width, height: h })
      await openQuiet(page, '/')
      const folds = await foldsAsDrawn(page)
      expect(folds.map((f) => [f.words, f.button, f.expanded, f.hidden, f.shown]), `${width}: plain headings over every list`).toEqual(FOOTER_COLUMNS.map(([title]) => [title, false, null, false, true]))
      await expect(siteFooter(page).locator(`${SITE.footerColumn} h2 button`), `${width}: no button in a heading`).toHaveCount(0)
      await neverFolded(`at ${width}`)
      heights[String(width)] = await height()
    }
    await testInfo.attach('footer-heights.json', { body: JSON.stringify(heights, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on with the browser\'s default font at 20 pixels at 800 by 1000, at 24 at 1100 by 1000 and at 14 at 700 by 1000, where the stylesheet\'s rem and the window\'s pixels fall on either side of 768 or 1024: the footer\'s layout follows its fold, plain headings over the tablet\'s two columns and the desktop\'s five parts, each heading in line with its links and the trust line in rows, with its dots in the desktop\'s alone, and the four fold buttons over one column with the trust line one fact a line and no dot', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [700, 800, 1100], 'the new footer\'s layout and fold')
    // The browser's own default font size, which the stylesheet's rem follow and the window's pixels do not.
    const cdp = await page.context().newCDPSession(page)
    const seen: Record<string, unknown> = {}
    const CASES = [
      { font: 20, width: 800, form: 'tablet', tracks: 2, pixels: '(min-width: 768px)', rem: '(width >= 48rem)' },
      { font: 24, width: 1100, form: 'desktop', tracks: 5, pixels: '(min-width: 1024px)', rem: '(width >= 64rem)' },
      { font: 14, width: 700, form: 'phone', tracks: 0, pixels: '(min-width: 768px)', rem: '(width >= 48rem)' },
    ] as const
    for (const { font, width, form, tracks, pixels, rem } of CASES) {
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: font } })
      await page.setViewportSize({ width, height: 1000 })
      await openQuiet(page, '/')
      const where = `${form}'s layout at ${width} with a ${font} pixel font`
      const drawn = await siteFooter(page).evaluate(
        (footer, { site, queries }) => {
          /** Where the first of an element's words starts on the screen. */
          const wordsLeft = (el: Element) => {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              if (!(node.textContent ?? '').trim()) continue
              const range = document.createRange()
              range.selectNodeContents(node)
              return range.getBoundingClientRect().left
            }
            return null
          }
          const parts = footer.querySelector(site.footerBrand)!.parentElement!
          const trust = footer.querySelector(site.trustLine)!
          const template = getComputedStyle(parts).gridTemplateColumns
          return {
            queries: queries.map((q) => matchMedia(q).matches),
            folds: footer.querySelectorAll(`${site.footerColumn} > h2 > button`).length,
            parts: { display: getComputedStyle(parts).display, tracks: template === 'none' ? 0 : template.split(' ').length },
            columns: [...footer.querySelectorAll(site.footerColumn)].map((nav) => {
              const link = nav.querySelector(':scope > ul > li > a, :scope > ul > li > button')
              const shown = link !== null && link.getClientRects().length > 0
              return { words: wordsLeft(nav.querySelector(':scope > h2')!), link: shown ? link!.getBoundingClientRect().left : null }
            }),
            trust: {
              display: getComputedStyle(trust).display,
              dots: trust.querySelectorAll(':scope > li > [aria-hidden="true"]').length,
              items: [...trust.children].map((li) => {
                const r = li.getBoundingClientRect()
                return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
              }),
            },
            sideways: footer.scrollWidth - footer.clientWidth,
          }
        },
        { site: SITE, queries: [pixels, rem] },
      )
      seen[where] = drawn
      // The two rulers part here: the window's pixels say one thing and the stylesheet's rem the other.
      expect(drawn.queries, `${where}: ${pixels} and ${rem}`).toEqual(form === 'phone' ? [false, true] : [true, false])
      expect(drawn.folds, `${where}: the fold buttons`).toBe(form === 'phone' ? 4 : 0)
      expect(drawn.parts, `${where}: the parts`).toEqual(form === 'phone' ? { display: 'block', tracks: 0 } : { display: 'grid', tracks })
      // Each heading's words in line with its links, wherever its list shows: none below 768, where every fold starts closed
      // since the chrome design review that followed decision 118 (Contact's showed before).
      const aligned = drawn.columns.filter((c) => c.link !== null)
      expect(aligned.length, `${where}: the lists shown`).toBe(form === 'phone' ? 0 : 4)
      for (const column of aligned) expect(Math.abs(column.words! - column.link!), `${where}: a heading and its first link`).toBeLessThanOrEqual(1)
      // The trust line: rows with a dot between its items in the desktop's form, rows with none in the tablet's, or one fact a line with none.
      // A dot between each two of its items in the desktop's form: its two facts, with no link since the chrome design review that followed decision 118.
      expect([drawn.trust.display, drawn.trust.dots], `${where}: the trust line`).toEqual(form === 'phone' ? ['block', 0] : form === 'tablet' ? ['flex', 0] : ['flex', drawn.trust.items.length - 1])
      drawn.trust.items.slice(1).forEach((item, i) => {
        const before = drawn.trust.items[i]
        if (form === 'phone') expect(item.top, `${where}: a fact on a line of its own`).toBeGreaterThanOrEqual(before.bottom - 0.5)
        else if (Math.abs(item.top - before.top) < 1) expect(item.left, `${where}: two facts on one row`).toBeGreaterThanOrEqual(before.right - 0.5)
      })
      expect(drawn.sideways, `${where}: nothing wider than the footer`).toBeLessThanOrEqual(0)
    }
    await testInfo.attach('footer-at-other-font-sizes.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 by 800: AC18, the footer\'s governance links and State champions at today\'s addresses, in its columns alone, each page there when followed, with Results among the Play column\'s links; no Calendar, and no link to a page that is not built', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [1280], 'the new footer\'s links')
    await page.setViewportSize({ width: 1280, height: 800 })
    await openQuiet(page, '/')
    const drawn = await footerAsDrawn(page)
    const links = [...drawn.brand, ...drawn.columns.flatMap((c) => c.links), ...drawn.trust.links]
    const to = (words: string) => links.filter((l) => l.words === words).map((l) => l.href)
    expect(to('Board and regions')).toEqual(['/about/board'])
    // Once each, in the About column, which holds no link called Governance (decision 121): the trust line has held no link since the chrome design review that followed decision 118.
    expect(to('Bylaws and rules'), 'the column\'s').toEqual(['/about/bylaws'])
    expect(to('Minutes'), 'the column\'s').toEqual(['/about/minutes'])
    expect(to('Governance'), 'no link under its own title').toEqual([])
    expect(drawn.trust.links, 'no link in the trust line').toEqual([])
    expect(to('State champions')).toEqual(['/about/champions'])
    expect(to('Calendar')).toEqual(['/tournaments?view=calendar'])
    expect(to('Results')).toEqual(['/results'])
    for (const words of FOOTER_WAITING) expect(to(words), `${words}, waiting for its switch`).toEqual([])
    expect(links.filter((l) => (NOT_BUILT as readonly (string | null)[]).includes(l.href)), 'no link to a page that is not built').toEqual([])
    // Each followed from the footer reaches its page, with its own heading.
    const pages = [
      [SITE.footerColumn, 'Board and regions', '/about/board', 'Board and regions'],
      [SITE.footerColumn, 'Bylaws and rules', '/about/bylaws', 'Bylaws and rules'],
      [SITE.footerColumn, 'Minutes', '/about/minutes', 'Minutes'],
      // With newNews and aboutChampions on (a11y-on) the footer's State champions is the Champions tab's own address.
      [SITE.footerColumn, 'State champions', '/about/champions', 'State champions'],
      [SITE.footerColumn, 'Results', '/results', 'Results'],
    ] as const
    for (const [part, words, path, heading] of pages) {
      await openQuiet(page, '/')
      await siteFooter(page).locator(part).getByRole('link', { name: words, exact: true }).click()
      await expect(page, words).toHaveURL(new RegExp(`${path}$`))
      await expect(page.getByRole('heading', { level: 1, name: heading }), `${words}: its page`).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Page not found' })).toHaveCount(0)
    }
    expect(external).toEqual([])
  })

  test('a11y-on at 1280 by 800 and 390 by 844 on / and /about: Q32, the footer\'s rook mark with nothing behind it but the footer\'s navy and nothing recolouring it, and no response on the page carrying the bytes of a logo file for the footer, since the mark took the official logo\'s place in the chrome design review that followed decision 118; on /about the page\'s own logo is still the 400 pixel file', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer\'s mark')
    const report: Record<string, unknown> = {}
    for (const [width, height] of SIZES) {
      // From a blank page, so no request the last page started as the window changed is still on its way when the watch begins.
      await page.goto('about:blank')
      await page.setViewportSize({ width, height })
      const watched = watchResponses(page)
      await openQuiet(page, '/')
      await throughThePage(page, watched.open)
      const where = `at ${width}`
      await expect(footerMark(page), where).toHaveCount(1)
      const mark = await markAsDrawn(footerMark(page))
      expect(mark.box, `${where}: drawn 44 pixels wide`).toEqual([44, 44])
      expect(mark.hidden, `${where}: hidden from screen readers, the name beside it in words`).toBe('true')
      expect(mark.behind, `${where}: nothing painted behind it`).toEqual([])
      expect(mark.ground, `${where}: but the footer's navy`).toBe(NAVY)
      expect(mark.fill, `${where}: white`).toBe('rgb(255, 255, 255)')
      expect(mark.recolour, `${where}: nothing recolouring it`).toEqual([])
      expect(mark.onTop, `${where}: nothing drawn over it`).toBe(true)
      await expect(siteFooter(page).locator('img'), `${where}: no image in the footer`).toHaveCount(0)
      const bodies = await bodiesOf(watched.seen)
      for (const [file, bytes] of [['56', LOGO_56], ['112', LOGO_112], ['400', LOGO_400]] as const) {
        expect(bodies.filter((b) => b.body.equals(bytes)).map((b) => b.url), `${where}: no response carrying the ${file} pixel file`).toEqual([])
      }
      report[where] = { ...mark, responses: bodies.length }
    }
    // /about: the page's own logo, on the hero's plate at 124 pixels, keeps the 400 pixel file; the footer's place is the mark's.
    await page.goto('about:blank')
    await page.setViewportSize({ width: 1280, height: 800 })
    const aboutWatched = watchResponses(page)
    await openQuiet(page, '/about')
    await throughThePage(page, aboutWatched.open)
    await expect(footerMark(page), 'the footer\'s mark on /about').toHaveCount(1)
    await expect(siteFooter(page).locator('img'), 'no image in the footer on /about').toHaveCount(0)
    const own = page.locator('main [data-slot="page-seal"] img')
    await expect(own).toHaveCount(1)
    await expect.poll(() => own.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
    const ownPath = await own.evaluate((img: HTMLImageElement) => new URL(img.currentSrc).pathname)
    const aboutBodies = await bodiesOf(aboutWatched.seen)
    expect(aboutBodies.find((b) => new URL(b.url).pathname === ownPath)?.body.equals(LOGO_400), 'the page\'s own logo, the 400 pixel file').toBe(true)
    report['/about'] = { page: ownPath }
    await testInfo.attach('footer-mark.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844 and 1280 by 800, light and dark: the gold ring on the footer\'s navy, at 3:1 or more, on its join slot, its Donate, a fold button, its links and an Appearance button', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer\'s rings')
    const seen: Record<string, unknown> = {}
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height })
        await openQuiet(page, '/')
        const footer = siteFooter(page)
        const brand = footer.locator(SITE.footerBrand)
        // Contact's fold opened below 768 pixels, where every fold starts closed, so Website help is on the screen.
        if (width < 768) await foldButtons(page).nth(3).click()
        const controls = [
          brand.getByRole('link', { name: FOOTER_BRAND[0][0], exact: true }),
          brand.getByRole('button', { name: FOOTER_BRAND[1][0], exact: true }),
          ...(width < 768 ? [foldButtons(page).first()] : []),
          footer.locator(SITE.footerColumn).getByRole('link', { name: 'Website help', exact: true }),
          appearanceControl(page).getByRole('button', { name: APPEARANCE_BUTTONS[0], exact: true }),
        ]
        for (const control of controls) {
          const r = await ringOnGround(page, control)
          const where = `${scheme} at ${width}: ${r.name}`
          seen[where] = r
          expect([r.ring.style, r.ring.width], where).toEqual(['solid', '2px'])
          expect([r.ring.colour, r.ground], where).toEqual([GOLD, NAVY])
          expect(r.ratio, where).toBeGreaterThanOrEqual(3)
        }
      }
    }
    await testInfo.attach('footer-rings.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-on, light and dark: axe, with the WCAG 2.0 to 2.2 A and AA rules, finds nothing in the new footer on / and /about at 390, its folds as they start, all open and all closed, or at 1280, each scan made with the whole footer on the screen', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer')
    const report: string[] = []
    const found: string[] = []
    const run = async (what: string) => {
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include(SITE.newFooter).analyze()
      report.push(`axe on the footer, ${what}: ${results.passes.length} rules passed, ${results.violations.length} with findings.`)
      found.push(...axeFindings(results).map((f) => `${what}: ${f}`))
      const ran = new Set([...results.passes, ...results.incomplete, ...results.inapplicable].map((r) => r.id))
      for (const rule of ['color-contrast', 'link-name', 'button-name', 'list', 'listitem', 'aria-allowed-attr']) expect(ran, `${what}: ${rule}`).toContain(rule)
    }
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const route of ['/', '/about']) {
        for (const [width, height] of SIZES) {
          await page.setViewportSize({ width, height })
          await openQuiet(page, route)
          const where = `${route} at ${width}, ${scheme}`
          if (width >= 768) {
            await wholeFooterInView(page, width, height)
            await run(where)
            continue
          }
          await wholeFooterInView(page, width, height)
          await run(`${where}, its folds as they start`)
          await setFolds(page, true)
          await wholeFooterInView(page, width, height)
          await run(`${where}, every fold open`)
          await setFolds(page, false)
          await wholeFooterInView(page, width, height)
          await run(`${where}, every fold closed`)
        }
      }
    }
    console.log(report.join('\n'))
    expect(found, report.join('\n')).toEqual([])
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844 and 1280 by 800: the contact page, /contact?subject=club and ?subject=membership filling the subject with the footer\'s links\' words; a press on the footer\'s Membership help, and on List or update your club, while on /contact fills it again over the person\'s own words; /contact alone and any other subject leave it empty', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer\'s two links to the contact page')
    const subject = page.getByLabel('Subject', { exact: true })
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      const addresses = [
        ['/contact?subject=club', 'List or update your club'],
        ['/contact?subject=membership', 'Membership help'],
        ['/contact', ''],
        ['/contact?subject=news', ''],
      ] as const
      for (const [address, words] of addresses) {
        await openDrawn(page, address, [page.getByRole('heading', { level: 1, name: 'Contact' }), subject])
        await expect(subject, `${width}, ${address}`).toHaveValue(words)
      }
      // While on /contact, each of the footer's two links fills the subject again, over what the person wrote.
      await openDrawn(page, '/contact', [subject])
      await subject.fill('A question about my rating')
      // Below 768 pixels every column starts closed, Help and contact's too since the chrome design review that followed decision 118.
      if (width < 768) await siteFooter(page).getByRole('button', { name: 'Help and contact', exact: true }).click()
      await siteFooter(page).getByRole('link', { name: 'Membership help', exact: true }).click()
      await expect(page).toHaveURL(/\/contact\?subject=membership$/)
      await expect(subject, `${width}: Membership help pressed`).toHaveValue('Membership help')
      // Below 768 pixels the Community column starts closed.
      if (width < 768) await siteFooter(page).getByRole('button', { name: 'Community', exact: true }).click()
      await siteFooter(page).getByRole('link', { name: 'List or update your club', exact: true }).click()
      await expect(page).toHaveURL(/\/contact\?subject=club$/)
      await expect(subject, `${width}: List or update your club pressed`).toHaveValue('List or update your club')
    }
    expect(external).toEqual([])
  })

  test('a11y-off: the contact page fills no subject whatever the address, as today', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    const subject = page.getByLabel('Subject', { exact: true })
    for (const address of ['/contact?subject=club', '/contact?subject=membership', '/contact']) {
      await openDrawn(page, address, [page.getByRole('heading', { level: 1, name: 'Contact' }), subject])
      await expect(subject, address).toHaveValue('')
    }
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844 and 1280 by 800: the clubs page, /clubs#map bringing the map\'s wrapper, the page\'s one #map, under the header once the clubs load, a press on the footer\'s Club map bringing it back, and /clubs alone staying at the top', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new footer comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390, 1280], 'the new footer\'s Club map')
    await page.addInitScript((flag) => { (window as unknown as Record<string, unknown>)[flag] = true }, 'lcaMapStandIn')
    const standIn = page.locator('main').getByRole('group', { name: NEW_MAP_NAME })
    /** The map's wrapper against the header: how far below the header's foot its top is, and how far the page is scrolled. */
    const mapAt = () =>
      page.evaluate((site) => {
        const map = document.getElementById('map')
        const bar = document.querySelector(site.header)!
        return map ? { gap: Math.round(map.getBoundingClientRect().top - bar.getBoundingClientRect().bottom), scrollY: window.scrollY } : null
      }, SITE)
    const seen: Record<string, unknown> = {}
    for (const [width, height] of SIZES) {
      // Each width arrives at /clubs#map on a page of its own. The round before ends on /clubs, from which the browser
      // takes /clubs#map as a move inside the same page, with no load: no clubs loading, and, on a busy machine, the
      // move made before the page has drawn the header for the new width, so the map was brought under the phone's
      // 56 pixel bar and the 64 pixel desktop header then took its place, leaving it 72 pixels below, not 80.
      await page.goto('about:blank')
      await page.setViewportSize({ width, height })
      await openDrawn(page, '/clubs#map', [standIn])
      await expect(page.locator('#map'), `${width}: one #map`).toHaveCount(1)
      await expect(page.locator('#map').getByRole('group', { name: NEW_MAP_NAME }), `${width}: the map's wrapper`).toBeVisible()
      // Under the header, by the wrapper's own 80 pixel margin, and the page scrolled to it.
      await expect.poll(async () => (await mapAt())?.gap, `${width}: the map under the header`).toBe(80)
      const arrived = (await mapAt())!
      expect(arrived.scrollY, `${width}: the page scrolled`).toBeGreaterThan(0)
      seen[`${width}, /clubs#map`] = arrived
      // A press on the footer's Club map, the page scrolled to the footer for it, brings the map back.
      if (width < 768) await siteFooter(page).getByRole('button', { name: 'Community', exact: true }).click()
      await siteFooter(page).getByRole('link', { name: 'Club map', exact: true }).click()
      await expect(page).toHaveURL(/\/clubs#map$/)
      await expect.poll(async () => (await mapAt())?.gap, `${width}: the map back under the header`).toBe(80)
      seen[`${width}, Club map pressed`] = await mapAt()
      // /clubs alone stays at the top. On a phone it opens on the list (clubsListFirst), with the map a chip away, so the list is what is waited for.
      await openDrawn(page, '/clubs', [width < 640 ? page.locator('main').getByRole('list', { name: /^Clubs, / }) : standIn])
      await frames(page)
      await page.waitForTimeout(300)
      expect(await page.evaluate(() => window.scrollY), `${width}: /clubs alone`).toBe(0)
    }
    await testInfo.attach('clubs-map.json', { body: JSON.stringify(seen, null, 2), contentType: 'application/json' })
    expect(external).toEqual([])
  })

  test('a11y-off at 390 by 844 and 1280 by 800: the clubs page gives its map no id and never scrolls to #map, as today', async ({ page, external }, testInfo) => {
    only(testInfo, OFF, 'today\'s site, on a11y-off')
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await openDrawn(page, '/clubs#map', [page.locator('main').getByRole('group', { name: MAP_NAME })])
      await frames(page)
      await page.waitForTimeout(300)
      await expect(page.locator('#map'), `${width}: no #map`).toHaveCount(0)
      expect(await page.evaluate(() => window.scrollY), `${width}: the page where it opened`).toBe(0)
    }
    expect(external).toEqual([])
  })

  test('a11y-on at 390 by 844 on /: Tab from the main\'s last control reaches the tab bar\'s five tabs and then the footer\'s first control, Join LCA, and Shift+Tab goes back the same way', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the dock and the new footer come with the chrome, on a11y-on')
    onlyNew(testInfo, 'footer', [390], 'the new footer after the dock')
    onlyNew(testInfo, 'header', [390], 'the app bar beside the tab bar')
    await page.setViewportSize({ width: 390, height: 844 })
    await openQuiet(page, '/')
    // The main's last control in the page's order that the keyboard can reach.
    await page.evaluate(() => {
      const reachable = (el: HTMLElement) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0 && !el.closest('[hidden], [inert], [aria-hidden="true"]')
      const controls = [...document.querySelectorAll<HTMLElement>('main a[href], main button, main input, main select, main textarea, main [tabindex]')].filter(reachable)
      controls.at(-1)!.setAttribute('data-fx-last', '')
    })
    await keyboardFocus(page, page.locator('[data-fx-last]'))
    const last = await focused(page)
    const forward: string[] = []
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      forward.push(await focused(page))
    }
    expect(forward, 'the five tabs, then the footer\'s first control').toEqual([...tabWords().map(asTabStop), stopName(...FOOTER_BRAND[0])])
    const back: string[] = []
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Shift+Tab')
      back.push(await focused(page))
    }
    expect(back, 'back through the five tabs to the main\'s last control').toEqual([...tabWords().map(asTabStop).reverse(), last])
    expect(external).toEqual([])
  })

  test('a11y-on: the Menu tab and the bars\' bordered Menu buttons are found by their own slots, one at a time, and /Clubs and /SCHOLASTIC mark the current tab, the app bar\'s section and the desktop header\'s section as /clubs and /scholastic do', async ({ page, external }, testInfo) => {
    only(testInfo, ON, 'the new chrome comes with the chrome, on a11y-on')
    onlyNew(testInfo, 'header', [390, 900, 1280], 'the app bar, the tab bar, the tablet header and the desktop header')
    // At 390 beside the tab bar: the Menu tab, and no Menu button in the app bar.
    await page.setViewportSize({ width: 390, height: 844 })
    await openHeader(page, '/')
    await expect(page.locator(SITE.menuTab)).toHaveCount(1)
    await expect(menuTab(page)).toHaveText(NEW_NAMES.menu)
    await expect(menuTab(page)).toHaveAttribute('data-tab', 'menu')
    await expect(page.locator(SITE.menuButton)).toHaveCount(0)
    await expect(menuControl(page)).toHaveAttribute('data-slot', 'menu-tab')
    // On a page that hides the tab bar, the app bar's own Menu button.
    await openHeader(page, '/donate/success')
    await expect(tabBar(page)).toHaveCount(0)
    await expect(page.locator(SITE.menuButton)).toHaveCount(1)
    await expect(siteHeader(page).locator(SITE.menuButton)).toHaveText(NEW_NAMES.menu)
    await expect(menuControl(page)).toHaveAttribute('data-slot', 'menu-button')
    // At 900, the tablet header's.
    await page.setViewportSize({ width: 900, height: 1024 })
    await openHeader(page, '/')
    await expect(page.locator(SITE.menuTab)).toHaveCount(0)
    await expect(page.locator(SITE.menuButton)).toHaveCount(1)
    await expect(siteHeader(page).locator(SITE.menuButton)).toHaveText(NEW_NAMES.menu)
    await expect(menuControl(page)).toHaveAttribute('data-slot', 'menu-button')
    // The letter case: the router matches /Clubs and /SCHOLASTIC as /clubs and /scholastic, and so do the marks.
    await page.setViewportSize({ width: 390, height: 844 })
    // Scholastic has a tab of its own for a visitor who is signed out (tabBarHome), so the app bar names no section there.
    const phone = [['/clubs', 'clubs', null], ['/Clubs', 'clubs', null], ['/scholastic', 'scholastic', null], ['/SCHOLASTIC', 'scholastic', null], ['/news', 'menu', 'News'], ['/NEWS', 'menu', 'News']] as const
    for (const [route, tab, section] of phone) {
      await openHeader(page, route)
      const current = tabBar(page).locator('[aria-current="page"]')
      await expect(current, route).toHaveCount(1)
      await expect(current, `${route}: the current tab`).toHaveAttribute('data-tab', tab)
      const named = siteHeader(page).locator('[data-slot="app-bar-section"]')
      if (section) await expect(named, `${route}: the app bar's section`).toHaveText(section)
      else await expect(named, `${route}: no section named beside Clubs`).toHaveCount(0)
    }
    await page.setViewportSize({ width: 1280, height: 800 })
    const desktop = [['/clubs', CHROME_NAMES.clubs], ['/Clubs', CHROME_NAMES.clubs], ['/scholastic', 'Scholastic'], ['/SCHOLASTIC', 'Scholastic']] as const
    for (const [route, words] of desktop) {
      await openHeader(page, route)
      const current = siteHeader(page).locator('[data-slot="site-header-sections"] [aria-current="page"]')
      await expect(current, route).toHaveCount(1)
      await expect(current, `${route}: the header's current section`).toHaveText(words)
    }
    expect(external).toEqual([])
  })
})
