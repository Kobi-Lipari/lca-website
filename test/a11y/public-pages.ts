// test/a11y/public-pages.ts
//
// The public pages the button rule is held on (one-gold.spec.ts and
// links-underlined.spec.ts), with what shows that each is drawn and the
// builds that draw it as visitors see it. A page only another build draws
// correctly lists it (/join and /give are the a11y-membership build's, which turns the
// guided join path and the Give pages on, as the site has them). The Home page visitors see is the
// lighter page, which only test/home-lighter/home-lighter.spec.ts builds, so it
// reads the same two rules there.
//
// It also holds the two readings the specs and the lighter home page's spec share: the gold buttons of a page, and its
// links in running text that are not underlined.

import type { Page } from '@playwright/test'
import { SITE } from './chrome'

export interface PublicPage {
  readonly route: string
  /** What shows the page is drawn. */
  readonly drawn: string
  /** The builds that run this page; the a11y-on build alone when left out. */
  readonly builds?: readonly string[]
}

/** The build a page runs on when it names none. */
export const DEFAULT_BUILDS: readonly string[] = ['a11y-on']

export const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }] as const

export const PAGES: readonly PublicPage[] = [
  { route: '/tournaments', drawn: 'main h1' },
  { route: '/tournaments/fx-t-open', drawn: 'main h1' },
  { route: '/tournaments/fx-t-done', drawn: 'main h1' },
  { route: '/clubs', drawn: 'main h1' },
  { route: '/clubs/fx-club-capital', drawn: 'main h1' },
  { route: '/champions', drawn: 'main h1' },
  // The old page in the a11y-on build and the new one (newMembership) in the a11y-membership build, each drawn as visitors see it with its switches.
  { route: '/membership', drawn: 'main h1', builds: ['a11y-on', 'a11y-membership'] },
  { route: '/give', drawn: 'main h1', builds: ['a11y-membership'] },
  { route: '/join', drawn: 'main h1', builds: ['a11y-membership'] },
  { route: '/about', drawn: 'main h1' },
  { route: '/history', drawn: 'main h1' },
  { route: '/history/longer', drawn: 'main h1' },
  { route: '/governance/board', drawn: 'main h1' },
  { route: '/governance/bylaws', drawn: 'main h1' },
  { route: '/governance/minutes', drawn: 'main h1' },
  { route: '/meeting', drawn: 'main' },
  { route: '/scholastic', drawn: 'main h1' },
  { route: '/run-a-tournament', drawn: 'main h1' },
  { route: '/news', drawn: 'main h1' },
  { route: '/contact', drawn: 'main h1' },
  { route: '/support', drawn: 'main h1' },
  { route: '/sponsor', drawn: 'main h1' },
  { route: '/login', drawn: 'main h1' },
  { route: '/register', drawn: 'main h1' },
  { route: '/forgot-password', drawn: 'main h1' },
  { route: '/glossary', drawn: 'main h1' },
  { route: '/scanner', drawn: 'main h1' },
]

/** The shown gold buttons and links outside the header and the footer, by their words. */
export async function goldButtons(page: Page): Promise<string[]> {
  return page.evaluate((site) => {
    const GOLD = 'rgb(200, 169, 74)'
    const found: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('a[href], button, [role="button"]')) {
      if (el.closest(`${site.header}, ${site.footer}`)) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      const box = el.getBoundingClientRect()
      if (box.width < 24 || box.height < 24) continue
      // Hidden behind an ancestor (a closed menu, a collapsed section)?
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue
      if (style.backgroundColor !== GOLD) continue
      found.push((el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40))
    }
    return found
  }, SITE)
}

/** Links in running text that are drawn without an underline, by their words. */
export async function plainLinksInText(page: Page): Promise<string[]> {
  return page.evaluate((site) => {
    const found: string[] = []
    for (const a of document.querySelectorAll<HTMLAnchorElement>('main a[href]')) {
      if (a.closest(`${site.header}, ${site.footer}, nav, [role="navigation"], [data-slot="button"], button`)) continue
      if (a.getAttribute('role') === 'button') continue
      const style = getComputedStyle(a)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      const box = a.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      if (!a.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue
      // Running text: words of the sentence sit beside the link in the same parent, as text.
      const beside = [a.previousSibling, a.nextSibling].some((n) => n?.nodeType === Node.TEXT_NODE && /[A-Za-z]{2}/.test(n.textContent ?? ''))
      if (!beside) continue
      const own = (a.textContent ?? '').replace(/\s+/g, ' ').trim()
      const all = (a.parentElement?.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (style.textDecorationLine.includes('underline')) continue
      found.push(`${own.slice(0, 40)} (in "${all.slice(0, 50)}")`)
    }
    return found
  }, SITE)
}
