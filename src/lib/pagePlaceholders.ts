// src/lib/pagePlaceholders.ts
//
// What src/components/layout/PagePlaceholder.tsx draws for an address while
// the page's code is on its way (switch loadingShapes): the page's name and
// breadcrumb where src/lib/pageNames.ts knows them, whether a list or a page
// about one thing is coming, and the parts of its header that take room (a
// row of filters, the About pages' "Since 1909" mark), so the header has its
// height from the start. An address it does not know gets a header with a
// quiet bar in the title's place.
import { SECTION_STEPS, pageTrail, PAGES, type PageKey, type PageTrailStep } from '@/lib/pageNames'
import type { HeaderPhotoPage } from '@/lib/pageHeaderPhotos'
import { isStaffPath } from '@/lib/typeSwitches'

export interface PagePlaceholderShape {
  /** The page's name, when the address alone gives it. */
  readonly title?: string
  readonly trail?: readonly PageTrailStep[]
  /** Rows of a list, a page about one thing, or one card in the middle (the sign-in pages). */
  readonly body: 'list' | 'detail' | 'card'
  /** Whether the page draws the navy page header at all. */
  readonly header: boolean
  /** Whether a line of words stands under the title. */
  readonly line: boolean
  /** Whether a row of filters closes the header. */
  readonly filters?: true
  /** An About page, whose header carries the heritage look's mark. */
  readonly heritage?: true
  /** The Clubs directory's wider column and lower header. */
  readonly wide?: true
  /** The page whose hall photo lies behind the header, with pageHeaderPhotos on. */
  readonly photo?: HeaderPhotoPage
}

/** The named pages by address, and what is particular to each. */
const NAMED: Record<string, { key: PageKey } & Partial<PagePlaceholderShape>> = {
  '/tournaments': { key: 'tournaments', filters: true },
  '/clubs': { key: 'clubs', wide: true },
  '/champions': { key: 'champions', heritage: true, photo: 'about' },
  '/about/champions': { key: 'champions', heritage: true, photo: 'about' },
  '/membership': { key: 'membership', photo: 'membership' },
  '/about': { key: 'about', heritage: true, body: 'detail', photo: 'about' },
  '/history': { key: 'history', heritage: true, body: 'detail', photo: 'about' },
  '/history/longer': { key: 'longerHistory', heritage: true, body: 'detail', photo: 'about' },
  '/about/board': { key: 'board', heritage: true, photo: 'about' },
  '/about/bylaws': { key: 'bylaws', heritage: true, photo: 'about' },
  '/about/records': { key: 'records', heritage: true, photo: 'about' },
  '/about/minutes': { key: 'minutes', heritage: true, photo: 'about' },
  '/governance/board': { key: 'board', heritage: true, photo: 'about' },
  '/governance/bylaws': { key: 'bylaws', heritage: true, photo: 'about' },
  '/governance/minutes': { key: 'minutes', heritage: true, photo: 'about' },
  '/meeting': { key: 'annualMeeting', heritage: true, body: 'detail', photo: 'about' },
  '/scholastic': { key: 'scholastic', photo: 'scholastic' },
  '/news': { key: 'news' },
  '/contact': { key: 'contact', body: 'detail' },
  '/support': { key: 'support' },
  '/sponsor': { key: 'sponsor', photo: 'sponsor' },
  '/search': { key: 'search' },
  '/register': { key: 'register', body: 'card' },
  '/scanner': { key: 'scanner', body: 'detail' },
  '/run-a-tournament': { key: 'runTournament', body: 'detail' },
}

/** Pages that open with no page header of the shared kind: a card, a step of a form, or a sheet to print. */
const NO_HEADER = [/^\/(forgot-password|reset-password|finish-profile|join|renew)$/, /^\/tournaments\/[^/]+\/(print|tv)$/]

/** The placeholder for one address. `centeredForms` is the switch that takes the header off Log in. */
export function pagePlaceholder(pathname: string, switches: { readonly centeredForms: boolean }): PagePlaceholderShape {
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/'
  if (path === '/login') return { title: PAGES.login.name, body: 'card', header: !switches.centeredForms, line: true }
  const named = NAMED[path]
  if (named) {
    const { key, ...own } = named
    return { title: PAGES[key].name, trail: pageTrail(key), body: 'list', header: true, line: true, ...own }
  }
  if (path === '/clubs/suggest') return { body: 'detail', header: true, line: false, trail: [{ label: PAGES.home.name, to: '/' }, SECTION_STEPS.clubs, { label: '\u00a0' }] }
  if (NO_HEADER.some((pattern) => pattern.test(path))) return { body: 'card', header: false, line: false }
  if (isStaffPath(path)) return { body: 'list', header: true, line: true }
  return { body: 'detail', header: true, line: true }
}
