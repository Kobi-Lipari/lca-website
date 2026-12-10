// src/areas/governance/aboutTabs.ts
//
// The tabs of the About page (WS14): each is a page of its own at its own
// address, so the row is a row of links. The Champions tab belongs to the
// News work (it is WS10's page, and shows with newNews on); until that page
// exists the slot below stays empty and the row holds the other four.

export interface AboutTab {
  id: 'about' | 'board' | 'bylaws' | 'minutes'
  label: string
  href: string
}

export const ABOUT_TABS: readonly AboutTab[] = [
  { id: 'about', label: 'About', href: '/about' },
  { id: 'board', label: 'Board & regions', href: '/about/board' },
  { id: 'bylaws', label: 'Bylaws & rules', href: '/about/bylaws' },
  { id: 'minutes', label: 'Minutes', href: '/about/minutes' },
]

// The Champions tab (id 'champions', href '/about/champions') is added here
// by the workstream that builds that page, in the fifth place.

/** The tab an address is on: the longest tab address the path is at or under. */
export function tabOf(pathname: string): AboutTab | null {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/'
  let best: AboutTab | null = null
  for (const tab of ABOUT_TABS) {
    const on = path === tab.href || path.startsWith(`${tab.href}/`)
    if (on && (!best || tab.href.length > best.href.length)) best = tab
  }
  return best
}

/** Whether an address is one of the About page's tabs. */
export const onAboutTab = (pathname: string): boolean => tabOf(pathname) !== null
