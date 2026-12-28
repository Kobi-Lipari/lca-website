// test/home-lighter/metrics.ts
//
// How the homepage is counted, in the browser, the same way for every build. "The first screen" is what a visitor sees
// before scrolling: the window's own width and height (1440 by 900 on a computer, 390 by 844 on a phone), the page at the
// top, its fonts loaded and its lists in.
//
//   words          the words of every visible piece of text that reaches into the first screen (the masthead's included);
//                  text that is only for a screen reader, hidden, or scrolled out of the window is not counted
//   controls       the visible links, buttons, fields and tabs that reach into the first screen, and how many of them are
//                  outside the masthead (the masthead is the same on every page)
//   textSizes      the distinct font sizes (computed, in pixels) of the visible text: on the first screen, in the page's own
//                  content (inside <main>), and in the whole page with the masthead and footer, which every page shares
//   founded        how many times "1909" is written in the page's content, and in the whole page
//   nextEvent      how many times the name of the event in the "Next up" panel is written on the first screen
//   links          the page's links and how many of them go to its four most linked addresses
//   bands          the page's content bands: the sections that are direct children of the page's root
//   screens        the page's height in windows
import type { Page } from '@playwright/test'

export interface Metrics {
  variant: string
  width: number
  height: number
  words: number
  controls: number
  controlsBelowMasthead: number
  textSizesFirstScreen: number
  textSizesContent: number
  textSizesPage: number
  sizesContent: number[]
  founded: { content: number; page: number }
  nextEvent: { name: string; mentions: number }
  links: { total: number; topFour: number; topFourTargets: string[] }
  bands: number
  headings: { h1: number; h2: number; h3: number }
  screens: number
}

/** Opens the homepage and waits until its lists are in and the fonts are loaded. */
export async function openHome(page: Page, width: number, height: number, scheme: 'light' | 'dark' = 'light'): Promise<void> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await page.getByRole('heading', { level: 1, name: /Find your next game in Louisiana\.|Your next game is closer than you think\./ }).waitFor({ state: 'visible', timeout: 30_000 })
  // The lists load after the first draw: wait for the band that comes last, then for the fonts.
  await page.getByRole('heading', { level: 2, name: 'Join the Louisiana Chess Association' }).waitFor({ state: 'attached', timeout: 15_000 }).catch(() => undefined)
  await page.getByRole('heading', { level: 2, name: 'State champions' }).waitFor({ state: 'attached', timeout: 15_000 }).catch(() => undefined)
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.scrollTo(0, 0))
}

export async function measure(page: Page, variant: string): Promise<Metrics> {
  const m = await page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const visible = (el: Element): boolean => {
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false
      return true
    }
    /** An element a screen reader alone reads: clipped to a pixel or two. */
    const clipped = (r: DOMRect) => r.width < 2 || r.height < 2
    /** True when the element or an ancestor is shown to nobody's eyes: hidden, or clipped to a pixel (a screen reader's own words). */
    const shown = (el: Element | null): boolean => {
      for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
        if (!visible(e)) return false
        const s = getComputedStyle(e)
        if (s.position === 'absolute' && parseFloat(s.width) <= 2 && parseFloat(s.height) <= 2 && s.overflow !== 'visible') return false
      }
      return true
    }
    const main = document.querySelector('main') ?? document.body
    type Piece = { text: string; size: number; inFirst: boolean; inMain: boolean }
    const pieces: Piece[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').replace(/\s+/g, ' ').trim()
      const parent = n.parentElement
      if (!text || !parent || parent.closest('script,style,noscript,template') || !shown(parent)) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      const rects = Array.from(range.getClientRects()).filter((r) => !clipped(r))
      if (rects.length === 0) continue
      const inFirst = rects.some((r) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw)
      pieces.push({ text, size: parseFloat(getComputedStyle(parent).fontSize), inFirst, inMain: main.contains(parent) })
    }
    // A word has a letter or a digit in it: an arrow or a tick drawn for the eye is not one.
    const words = (list: Piece[]) => list.reduce((sum, p) => sum + p.text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0)
    const sizes = (list: Piece[]) => Array.from(new Set(list.map((p) => Math.round(p.size * 10) / 10))).sort((a, b) => a - b)
    const first = pieces.filter((p) => p.inFirst)
    const content = pieces.filter((p) => p.inMain)

    const controlsSelector = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],summary'
    const firstControls = Array.from(document.querySelectorAll(controlsSelector)).filter((el) => {
      if (!shown(el)) return false
      const r = el.getBoundingClientRect()
      return !clipped(r) && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw
    })
    const controls = firstControls.length
    const controlsBelowMasthead = firstControls.filter((el) => !el.closest('header')).length

    const links = Array.from(document.querySelectorAll('a[href]')).filter((el) => shown(el) && !clipped(el.getBoundingClientRect()))
    const counts = new Map<string, number>()
    for (const a of links) {
      const u = new URL((a as HTMLAnchorElement).href, location.href)
      const key = u.origin === location.origin ? u.pathname : u.origin
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4)

    const name = document.querySelector('[data-slot="glass-panel"] h2')?.textContent?.trim() ?? ''
    const firstText = first.map((p) => p.text).join(' \n ')
    const mentions = name ? firstText.split(name).length - 1 : 0
    const count1909 = (list: Piece[]) => list.reduce((sum, p) => sum + (p.text.match(/1909/g)?.length ?? 0), 0)
    const root = main.firstElementChild
    const bands = root ? Array.from(root.children).filter((c) => c.tagName === 'SECTION').length : 0

    return {
      words: words(first),
      controls,
      controlsBelowMasthead,
      first: sizes(first).length,
      content: sizes(content),
      page: sizes(pieces).length,
      founded: { content: count1909(content), page: count1909(pieces) },
      nextEvent: { name, mentions },
      links: { total: links.length, topFour: top.reduce((s, [, c]) => s + c, 0), topFourTargets: top.map(([k, c]) => `${k} ×${c}`) },
      bands,
      headings: { h1: document.querySelectorAll('h1').length, h2: document.querySelectorAll('h2').length, h3: document.querySelectorAll('h3').length },
      screens: Math.round((document.documentElement.scrollHeight / vh) * 10) / 10,
      vw,
      vh,
    }
  })
  return {
    variant,
    width: m.vw,
    height: m.vh,
    words: m.words,
    controls: m.controls,
    controlsBelowMasthead: m.controlsBelowMasthead,
    textSizesFirstScreen: m.first,
    textSizesContent: m.content.length,
    textSizesPage: m.page,
    sizesContent: m.content,
    founded: m.founded,
    nextEvent: m.nextEvent,
    links: m.links,
    bands: m.bands,
    headings: m.headings,
    screens: m.screens,
  }
}
