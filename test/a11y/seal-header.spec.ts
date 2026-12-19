// test/a11y/seal-header.spec.ts
//
// The Seal Left page header (decision 127), run through the browser with the switch on: the plate, the breadcrumbs and
// the phone back link on every section page and on both event heroes, at 1280 and 390 pixels, in the light and the dark
// theme. Each page is read for axe (WCAG 2.0, 2.1 and 2.2 A and AA, every finding fails), one h1, a named breadcrumb
// that ends in the current page as plain text, the phone back link a 44 pixel target, the plate's picture hidden from
// readers (it sits beside the title, which names the page), no sideways scroll, a focus order that follows the page,
// and the plate staying drawn when the browser forces its own colours.
//
// Only the two Seal Left builds run this file (playwright.config.ts): a11y-seal turns pageHeaderSeal on, and
// a11y-seal-event adds newEventPage, so the new event page's band (EventBand) is read there and today's event hero
// (EventHeader's sibling in TournamentDetailPage) on a11y-seal, where newEventPage, which ships on, is turned
// off in the page's switches file for that row.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, holdTodaysEventPage, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [1280, 390] as const
const SCHEMES = ['light', 'dark'] as const
const SEAL = 'a11y-seal'
const SEAL_EVENT = 'a11y-seal-event'

interface HeaderPage {
  name: string
  route: string
  /** The trail's last step: its words, or 'h1' for the page's own title. */
  last: string
  /** The step above it, which the phone's back link names and goes to. */
  parent: { label: string; to: string }
  /** The builds that read it. */
  builds: readonly string[]
}

const GOV = { label: 'About LCA', to: '/about' }
const TOURNEYS = { label: 'Tournaments', to: '/tournaments' }
const HOME = { label: 'Home', to: '/' }

const PAGES: readonly HeaderPage[] = [
  { name: 'About', route: '/about', last: 'About LCA', parent: HOME, builds: [SEAL] },
  { name: 'Board', route: '/governance/board', last: 'h1', parent: GOV, builds: [SEAL] },
  { name: 'Bylaws', route: '/governance/bylaws', last: 'h1', parent: GOV, builds: [SEAL] },
  { name: 'Minutes', route: '/governance/minutes', last: 'h1', parent: GOV, builds: [SEAL] },
  { name: 'Annual meeting', route: '/meeting', last: 'h1', parent: GOV, builds: [SEAL] },
  { name: 'Champions', route: '/champions', last: 'h1', parent: HOME, builds: [SEAL] },
  { name: 'Tournaments', route: '/tournaments', last: 'Tournaments', parent: HOME, builds: [SEAL] },
  // The Clubs page is the new directory since newClubs shipped on; its hero, with the Home > Clubs trail, is read by the a11y-clubs project.
  { name: 'Membership', route: '/membership', last: 'Membership', parent: HOME, builds: [SEAL] },
  { name: 'News', route: '/news', last: 'News', parent: HOME, builds: [SEAL] },
  { name: 'Scholastic', route: '/scholastic', last: 'Scholastic', parent: HOME, builds: [SEAL] },
  { name: 'Support', route: '/support', last: 'Website help', parent: HOME, builds: [SEAL] },
  { name: 'Contact', route: '/contact', last: 'Contact', parent: HOME, builds: [SEAL] },
  { name: 'Scanner', route: '/scanner', last: 'Scoresheet scanner', parent: TOURNEYS, builds: [SEAL] },
  { name: 'a news post', route: '/news/fixture-summer-recap', last: 'Fixture Summer Championship recap', parent: { label: 'News', to: '/news' }, builds: [SEAL] },
  { name: 'an event page (today\'s hero)', route: '/tournaments/fx-t-open', last: 'Fixture Fall Open', parent: { label: 'Tournaments', to: '/tournaments' }, builds: [SEAL] },
  { name: 'an event page (the new band)', route: '/tournaments/fx-t-open', last: 'Fixture Fall Open', parent: { label: 'Tournaments', to: '/tournaments' }, builds: [SEAL_EVENT] },
]

/** Opens a page and waits until its title is drawn and the hero's trail is in it. */
async function open(page: Page, route: string) {
  await page.goto(route)
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(page.locator('[data-slot="hero-trail"]')).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
}

for (const scheme of SCHEMES) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })

    for (const width of WIDTHS) {
      for (const p of PAGES) {
        test(`${p.name} at ${width} in ${scheme}: clean for axe, one h1, a named trail ending in the page, a 44 pixel back link on a phone, a hidden plate picture, no sideways scroll, a focus order that follows the page`, async ({ page, external }, testInfo) => {
          test.skip(!p.builds.includes(testInfo.project.name), `${p.name} is read on ${p.builds.join(' and ')}`)
          await page.setViewportSize({ width, height: 900 })
          if (p.name.includes('today')) await holdTodaysEventPage(page)
          await open(page, p.route)
          const phone = width < 640
          if (scheme === 'dark') expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)

          // axe, every finding failing the test; the findings are attached.
          const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          const found = results.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => `${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 140)}`) }))
          await testInfo.attach(`axe-seal-${p.name.replace(/\W+/g, '-')}-${width}-${scheme}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' })
          expect(found, `axe on ${p.name} at ${width} in ${scheme}`).toEqual([])

          // One h1, and it is the hero's.
          const h1s = await page.locator('h1').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))
          expect(h1s, 'one h1').toHaveLength(1)

          const hero = page.locator('[data-slot="hero-trail"]').locator('xpath=ancestor::section[1]')
          const trail = page.locator('[data-slot="hero-trail"]')
          const last = p.last === 'h1' ? h1s[0] : p.last

          // The breadcrumb: a nav named "Breadcrumb", ending in the page as plain text with aria-current, not a link.
          const nav = trail.getByRole('navigation', { name: 'Breadcrumb', exact: true })
          const back = trail.getByRole('link', { name: p.parent.label, exact: true }).first()
          if (phone) {
            await expect(nav).toBeHidden()
            await expect(back).toBeVisible()
            await expect(back).toHaveAttribute('href', p.parent.to)
            const box = (await back.boundingBox())!
            expect(box.height, `${p.name} back link height`).toBeGreaterThanOrEqual(44)
            expect(box.width, `${p.name} back link width`).toBeGreaterThanOrEqual(44)
          } else {
            await expect(nav).toBeVisible()
            const items = nav.locator('ol > li')
            const labels = await items.evaluateAll((lis) => lis.map((li) => (li.textContent ?? '').trim()))
            expect(labels[0]).toBe('Home')
            expect(labels[labels.length - 1]).toBe(last)
            const lastItem = items.last()
            await expect(lastItem.getByRole('link')).toHaveCount(0)
            await expect(lastItem.locator('[aria-current="page"]')).toHaveText(last)
            await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
            // Every earlier step is a link, and the links are each a 44 pixel high target.
            const earlier = await nav.getByRole('link').evaluateAll((as) => as.map((a) => ({ h: a.getBoundingClientRect().height, href: a.getAttribute('href') })))
            expect(earlier.length).toBe(labels.length - 1)
            for (const a of earlier) expect(a.h, `${p.name} trail link ${a.href}`).toBeGreaterThanOrEqual(44)
          }

          // The plate: a picture with empty words (the title beside it names the page), the right size, inside the hero.
          // On a phone, phoneHeaderCompact (on) leaves the plate out of the standard page header; the event pages' own heroes (today's and the new band) draw their own plate and keep it.
          const compact = phone && !p.name.startsWith('an event page')
          const plate = hero.locator('[data-slot="page-seal"]')
          await expect(plate).toHaveCount(1)
          if (compact) await expect(plate).toBeHidden()
          else await expect(plate).toBeVisible()
          const img = plate.locator('img')
          await expect(img).toHaveCount(1)
          await expect(img).toHaveAttribute('alt', '')
          expect(await plate.evaluate((el) => el.querySelectorAll('a, button, [tabindex]').length), 'nothing to tab to in the plate').toBe(0)
          const size = compact ? { x: 0, y: 0, width: 0, height: 0 } : (await plate.boundingBox())!
          if (!compact) {
            expect([Math.round(size.width), Math.round(size.height)], 'the plate').toEqual(phone ? [68, 68] : [124, 124])
            expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), 'the picture loaded').toBe(true)
            expect(size.x, 'the plate is left of the title').toBeLessThan((await hero.getByRole('heading', { level: 1 }).boundingBox())!.x)
          }
          // From 640 pixels the trail is in the column beside the plate, above the title, not over the plate.
          if (!phone) {
            const crumbs = (await nav.boundingBox())!
            const title = (await hero.getByRole('heading', { level: 1 }).boundingBox())!
            expect(crumbs.x, 'the trail starts right of the plate').toBeGreaterThan(size.x + size.width)
            expect(crumbs.y + crumbs.height, 'the trail ends above the title').toBeLessThanOrEqual(title.y + 1)
            // On a section page the trail, the title and the words under them are one column centred on the plate,
            // so the header stands balanced. The event heroes' columns hold more than the plate is tall, so there the
            // trail simply heads the column.
            if (!p.name.startsWith('an event page')) {
              const column = await trail.evaluate((el) => { const r = el.parentElement!.parentElement!.getBoundingClientRect(); return { top: r.top + window.scrollY, height: r.height } })
              expect(Math.abs(column.top + column.height / 2 - (size.y + size.height / 2)), 'the column is centred on the plate').toBeLessThanOrEqual(2)
            }
          }

          // No sideways scroll, on the page and in the hero.
          const over = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth, document.body.scrollWidth - document.documentElement.clientWidth])
          expect(over, 'sideways scroll of the page').toEqual([0, 0])
          expect(await hero.evaluate((el) => el.scrollWidth - el.clientWidth), 'sideways scroll of the hero').toBeLessThanOrEqual(0)

          // Focus order: what Tab reaches inside the hero goes top to bottom, left to right, trail first, and the
          // trail comes before the title in the page's order.
          const stops = await hero.evaluate((section) => {
            const sel = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
            return [...section.querySelectorAll<HTMLElement>(sel)]
              .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' })
              .map((el) => { const r = el.getBoundingClientRect(); return { text: (el.textContent ?? '').trim().slice(0, 30), top: Math.round(r.top), left: Math.round(r.left), inTrail: !!el.closest('[data-slot="hero-trail"]') } })
          })
          expect(stops.length, 'the hero has a stop to reach').toBeGreaterThan(0)
          expect(stops[0].inTrail, 'the first stop in the hero is the trail').toBe(true)
          expect(await hero.evaluate((el) => el.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])').length), 'no tabindex above 0 in the hero').toBe(0)
          // The trail's own stops go top to bottom, left to right (the hero's other controls, such as a page's filters,
          // are the page's own and come after the trail in the page's order, which the first stop above shows).
          const inTrail = stops.filter((s) => s.inTrail)
          expect(stops.slice(0, inTrail.length).every((s) => s.inTrail), 'the trail is reached before anything else in the hero').toBe(true)
          for (let i = 1; i < inTrail.length; i++) {
            const a = inTrail[i - 1]
            const b = inTrail[i]
            const sameRow = Math.abs(a.top - b.top) < 12
            expect(sameRow ? b.left >= a.left : b.top >= a.top, `${p.name}: Tab goes from "${a.text}" to "${b.text}"`).toBe(true)
          }
          // Real Tab key: the first stop after the skip link and the site's header is reached in the page's order.
          await page.locator('body').click({ position: { x: 1, y: 1 } })
          const target = stops[0].text
          let reached = false
          for (let i = 0; i < 40 && !reached; i++) {
            await page.keyboard.press('Tab')
            reached = await page.evaluate((text) => (document.activeElement?.textContent ?? '').trim().slice(0, 30) === text && !!document.activeElement?.closest('[data-slot="hero-trail"]'), target)
          }
          expect(reached, `Tab reaches "${target}" in the trail`).toBe(true)
          const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return { outline: s.outlineStyle, w: parseFloat(s.outlineWidth), shadow: s.boxShadow } })
          expect(ring.outline !== 'none' && ring.w > 0 || ring.shadow !== 'none', 'the focused trail link shows a ring').toBe(true)

          expect(external, 'nothing outside was requested').toEqual([])
        })
      }
    }
  })
}

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active', reducedMotion: 'reduce' })
  for (const width of WIDTHS) {
    for (const p of PAGES.filter((x) => ['About', 'Tournaments', 'a news post', 'an event page (today\'s hero)', 'an event page (the new band)'].includes(x.name))) {
      test(`${p.name} at ${width} with the browser's colours forced: the plate stays drawn and the title and trail stay readable`, async ({ page }, testInfo) => {
        test.skip(!p.builds.includes(testInfo.project.name), `${p.name} is read on ${p.builds.join(' and ')}`)
        await page.setViewportSize({ width, height: 900 })
        if (p.name.includes('today')) await holdTodaysEventPage(page)
        await open(page, p.route)
        expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true)
        const hero = page.locator('[data-slot="hero-trail"]').locator('xpath=ancestor::section[1]')
        const img = hero.locator('[data-slot="page-seal"] img')
        // On a phone, phoneHeaderCompact (on) leaves the plate out of the standard page header (the event pages' own heroes keep theirs); from 640 pixels it stays drawn.
        if (width < 640 && !p.name.startsWith('an event page')) {
          await expect(hero.locator('[data-slot="page-seal"]')).toBeHidden()
        } else {
          await expect(img).toBeVisible()
          expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0 && getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).opacity === '1')).toBe(true)
          // The plate still has an edge of its own that the browser keeps (its ring is a shadow, which forced colours drop),
          // so the logo's white ground is told from the page by a border or outline, or the page itself is not white.
          const edge = await hero.locator('[data-slot="page-seal"]').evaluate((el) => {
            const s = getComputedStyle(el)
            const bg = getComputedStyle(el.closest('section')!).backgroundColor
            return { border: parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none', outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, heroBg: bg }
          })
          const rgb = (c: string) => (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number)
          const heroIsWhite = rgb(edge.heroBg).every((n) => n > 240)
          expect(edge.border || edge.outline || !heroIsWhite, `${p.name}: the white plate has an edge on the hero's ground (${edge.heroBg})`).toBe(true)
        }
        // The title and the trail's text are drawn in colours that differ from the hero's ground.
        const colours = await hero.evaluate((section) => {
          const bg = getComputedStyle(section).backgroundColor
          const read = (el: Element | null) => (el ? getComputedStyle(el).color : '')
          return { bg, h1: read(section.querySelector('h1')), trail: read(section.querySelector('[data-slot="hero-trail"] a')) }
        })
        expect(colours.h1, 'title colour is not the ground').not.toBe(colours.bg)
        expect(colours.trail, 'trail colour is not the ground').not.toBe(colours.bg)
      })
    }
  }
})
