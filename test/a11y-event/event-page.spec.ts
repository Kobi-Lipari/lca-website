// test/a11y-event/event-page.spec.ts
//
// Readiness of the new event page (newEventPage on, on top of the a11y-on switches) for each state an event can be
// in, at 1280 and 390 pixels, light and dark: axe (WCAG 2.2 AA), one h1, no sideways scroll, 44 pixel targets, the
// registration card's entry points against the old page's, the page's own links, and a page with no optional data.
// Screenshots go to $EVENT_SHOTS (default test-results-event/shots). Findings are appended to $EVENT_SHOTS/findings.json.
import AxeBuilder from '@axe-core/playwright'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from '../a11y/support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SHOTS = process.env.EVENT_SHOTS ?? 'test-results-event/shots'
mkdirSync(SHOTS, { recursive: true })
const OLD = 'http://127.0.0.1:8806'

const STATES = [
  { key: 'upcoming', id: 'fx-t-legacy', title: 'Fixture Winter Swiss', note: 'upcoming, registration not open, plain section names' },
  { key: 'open', id: 'fx-t-open', title: 'Fixture Fall Open', note: 'LCA event, registration open' },
  { key: 'closed', id: 'ev-closed', title: 'Fixture Closed Classic', note: 'LCA event, registration closed' },
  { key: 'full', id: 'ev-full', title: 'Fixture Full House', note: 'LCA event, full' },
  { key: 'waitlist', id: 'ev-wait', title: 'Fixture Waitlist Open', note: 'LCA event, full with a waitlist' },
  { key: 'past', id: 'fx-t-done', title: 'Fixture Summer Championship', note: 'past event with results' },
  { key: 'bare', id: 'ev-bare', title: 'Fixture Bare Bones', note: 'no venue, no sections, no prizes, no description' },
] as const

function log(row: Record<string, unknown>) {
  appendFileSync(join(SHOTS, 'findings.jsonl'), `${JSON.stringify(row)}\n`)
}

async function open(page: Page, id: string, title: string) {
  await openDrawn(page, `/tournaments/${id}`, [page.getByRole('heading', { level: 1, name: title })])
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390] as const) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ viewport: { width, height: width === 1280 ? 900 : 844 }, colorScheme: scheme, reducedMotion: 'reduce' })
      for (const s of STATES) {
        test(`${s.key}: axe, one h1, no sideways scroll, 44 pixel targets`, async ({ page }) => {
          await open(page, s.id, s.title)
          const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          const axe = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`))
          const h1 = await page.getByRole('heading', { level: 1 }).count()
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
          const small = await page.evaluate(() => {
            const out: string[] = []
            for (const el of document.querySelectorAll<HTMLElement>('main a[href], main button, main input, main select, main textarea, main [role=button], main [role=tab]')) {
              const r = el.getBoundingClientRect()
              const cs = getComputedStyle(el)
              if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || el.closest('[aria-hidden=true]') || el.matches('.sr-only, .sr-only *')) continue
              if (el.matches('a') && cs.display === 'inline' && [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim())) continue // a link inside a sentence is exempt (WCAG 2.5.8)
              if (r.width < 44 || r.height < 44) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
            }
            return out
          })
          await page.screenshot({ path: join(SHOTS, `${s.key}-${width}-${scheme}.png`), fullPage: true })
          log({ state: s.key, width, scheme, axe, h1, overflow, small })
          expect.soft(axe, 'axe').toEqual([])
          expect.soft(h1, 'h1 count').toBe(1)
          expect.soft(overflow, 'sideways scroll').toBeLessThanOrEqual(0)
          expect.soft(small, '44 pixel targets').toEqual([])
        })
      }
    })
  }
}

test.describe('keyboard order, light 1280', () => {
  test.use({ viewport: { width: 1280, height: 900 } })
  test('Tab reaches the sub navigation, then the main column, then the registration card, with a visible ring', async ({ page }) => {
    await open(page, 'fx-t-open', 'Fixture Fall Open')
    const seen: string[] = []
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      const d = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) return null
        const cs = getComputedStyle(el)
        return { name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40), y: Math.round(el.getBoundingClientRect().top + scrollY), ring: cs.outlineStyle !== 'none' || cs.boxShadow !== 'none' }
      })
      if (d) seen.push(`${d.name}|${d.ring ? 'ring' : 'NORING'}`)
    }
    log({ state: 'keyboard', seen })
    expect(seen.filter((x) => x.endsWith('NORING')), 'focused with no visible ring').toEqual([])
    const iSub = seen.findIndex((x) => x.startsWith('Overview'))
    const iReg = seen.findIndex((x) => /^(Register|Sign in|Create)/i.test(x))
    expect(iSub, 'sub navigation reached').toBeGreaterThanOrEqual(0)
    expect(iReg, 'registration entry reached').toBeGreaterThan(iSub)
  })
})

test.describe('entry points against the old page', () => {
  test.use({ viewport: { width: 1280, height: 900 } })
  for (const s of STATES) {
    test(`${s.key}: the registration card has the same links and buttons, to the same places`, async ({ page, browser }) => {
      const card = async (p: Page, base: string) => {
        await p.goto(`${base}/tournaments/${s.id}`)
        await expect(p.getByRole('heading', { level: 1, name: s.title })).toBeVisible()
        const reg = p.locator('h2', { hasText: /^(Register|Your registration)$/ }).locator('xpath=ancestor::div[contains(@class,"overflow-hidden")][1]')
        await expect(reg).toBeVisible()
        return reg.evaluate((el) => [...el.querySelectorAll('a[href], button')].map((e) => `${e.tagName.toLowerCase()} ${(e.textContent ?? '').trim()} ${e.getAttribute('href') ?? ''}`))
      }
      const next = await card(page, '')
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
      const old = await card(await ctx.newPage(), OLD)
      await ctx.close()
      log({ state: s.key, entry: { next, old } })
      expect(next).toEqual(old)
    })
  }
})

test.describe('the page\'s own links, light 1280', () => {
  test.use({ viewport: { width: 1280, height: 900 } })
  test('Get directions opens a maps search for the venue and city, in a new tab, safely', async ({ page }) => {
    await open(page, 'fx-t-open', 'Fixture Fall Open')
    const link = page.getByRole('link', { name: /Get directions/ })
    await expect(link).toBeVisible()
    const href = (await link.getAttribute('href'))!
    log({ state: 'directions', href, target: await link.getAttribute('target'), rel: await link.getAttribute('rel') })
    expect(href).toMatch(/^https:\/\/(www\.google\.com\/maps|maps\.google\.com|www\.openstreetmap\.org)/)
    expect(decodeURIComponent(href).replace(/\+/g, ' ')).toContain('Fixture Community Center')
    expect(await link.getAttribute('target')).toBe('_blank')
    expect(await link.getAttribute('rel')).toMatch(/noopener|noreferrer/)
  })

  test('Copy link to share copies the page address and says so', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await open(page, 'fx-t-open', 'Fixture Fall Open')
    await page.getByRole('button', { name: 'Copy link to share' }).click()
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/tournaments\/fx-t-open$/)
  })

  test('sub navigation links go to sections that exist', async ({ page }) => {
    await open(page, 'fx-t-open', 'Fixture Fall Open')
    const nav = page.getByRole('navigation', { name: 'On this page' })
    const hrefs = await nav.getByRole('link').evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''))
    log({ state: 'subnav', hrefs })
    for (const h of hrefs.filter((x) => x.startsWith('#'))) await expect(page.locator(h), h).toHaveCount(1)
  })

  test('Add to calendar saves a calendar file for the event\'s days and place', async ({ page }) => {
    await open(page, 'fx-t-open', 'Fixture Fall Open')
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to calendar' }).click()])
    expect(download.suggestedFilename()).toBe('fixture-fall-open.ics')
    const text = await (await import('node:fs/promises')).readFile((await download.path())!, 'utf8')
    log({ state: 'calendar', ics: text.split('\r\n').slice(0, 12) })
    expect(text).toMatch(/SUMMARY:Fixture Fall Open/)
    expect(text).toMatch(/DTSTART;VALUE=DATE:\d{8}/)
    expect(text).toMatch(/LOCATION:Fixture Community Center\\, Baton Rouge\\, LA/)
  })
})

test.describe('missing optional data', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('no venue, no sections, no prizes, no description: the page draws, with no empty headings, "undefined" or "null"', async ({ page }) => {
    await open(page, 'ev-bare', 'Fixture Bare Bones')
    const text = await page.locator('main').innerText()
    expect(text).not.toMatch(/undefined|null|NaN|\[object/)
    const empty = await page.evaluate(() => [...document.querySelectorAll('main h2, main h3')].filter((h) => {
      const sec = h.closest('section, div')
      return !!sec && (sec.textContent ?? '').trim() === (h.textContent ?? '').trim()
    }).map((h) => (h.textContent ?? '').trim()))
    log({ state: 'bare-empty-headings', empty })
    expect(empty, 'a heading with nothing under it').toEqual([])
    await expect(page.locator('#sections')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Sections and prizes' })).toHaveCount(0)
  })
})

test.describe('copy rules', () => {
  test.use({ viewport: { width: 1280, height: 900 } })
  for (const s of STATES) {
    test(`${s.key}: American spelling, US Chess, no dashes in sentences`, async ({ page }) => {
      await open(page, s.id, s.title)
      const text = await page.locator('main').innerText()
      const bad: string[] = []
      for (const [re, why] of [
        [/\b(colour|centre|programme|organis\w+|cancell?ed|licence|favour\w*|neighbour\w*|metre)\b/i, 'British spelling'],
        [/\b(USCF|US ?CF)\b/, 'USCF in UI copy (use US Chess)'],
        [/[—–]/, 'em or en dash'],
        [/\w - \w/, 'spaced hyphen as a dash'],
      ] as const) {
        const m = text.match(re)
        if (m) bad.push(`${why}: "${m[0]}"`)
      }
      log({ state: s.key, copy: bad })
      expect(bad).toEqual([])
    })
  }
})
