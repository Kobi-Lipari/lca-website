// src/areas/governance/aboutTabs.ts
//
// The tabs of the About page (WS14): each is a page of its own at its own
// address, so the row is a row of links. The Champions tab is the honor roll;
// it takes the last place when the aboutChampions switch is on (aboutTabs()),
// and until then the row holds the others.
import { FEATURES } from '@/lib/features'
import { PAGES } from '@/lib/pageNames'

export interface AboutTab {
  id: 'about' | 'history' | 'board' | 'bylaws' | 'minutes' | 'records' | 'meeting' | 'champions'
  label: string
  href: string
}

export const ABOUT_TABS: readonly AboutTab[] = [
  { id: 'about', label: 'About', href: '/about' },
  { id: 'history', label: PAGES.history.name, href: PAGES.history.path },
  { id: 'board', label: 'Board and regions', href: '/about/board' },
  { id: 'bylaws', label: 'Bylaws and rules', href: '/about/bylaws' },
  { id: 'minutes', label: 'Minutes', href: '/about/minutes' },
  { id: 'meeting', label: PAGES.annualMeeting.name, href: PAGES.annualMeeting.path },
]

/** The Champions tab, in the last place. */
export const CHAMPIONS_TAB: AboutTab = { id: 'champions', label: 'State champions', href: '/about/champions' }

/** The Records tab, in the place of Minutes with recordsPage on. */
const RECORDS_TAB: AboutTab = { id: 'records', label: PAGES.records.name, href: PAGES.records.path }

/** The tabs on screen: those above, with Records in the place of Minutes (recordsPage), and the Champions tab with aboutChampions on, until State champions is a page of its own (championsPage). */
export function aboutTabs(): readonly AboutTab[] {
  const tabs = FEATURES.recordsPage ? ABOUT_TABS.map((tab) => (tab.id === 'minutes' ? RECORDS_TAB : tab)) : ABOUT_TABS
  return FEATURES.aboutChampions && !FEATURES.championsPage ? [...tabs, CHAMPIONS_TAB] : tabs
}

/** The tab an address is on: the longest tab address the path is at or under. */
export function tabOf(pathname: string): AboutTab | null {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/'
  let best: AboutTab | null = null
  for (const tab of aboutTabs()) {
    const on = path === tab.href || path.startsWith(`${tab.href}/`)
    if (on && (!best || tab.href.length > best.href.length)) best = tab
  }
  return best
}

/** Whether an address is one of the About page's tabs. */
export const onAboutTab = (pathname: string): boolean => tabOf(pathname) !== null

/** Whether the Champions tab is open: the old champions addresses then lead to it. */
export const championsTabOn = (): boolean => FEATURES.newAbout && FEATURES.aboutChampions && !FEATURES.championsPage
