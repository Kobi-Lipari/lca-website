// src/components/layout/BottomTabs.tsx
//
// The phone's tab bar of the new chrome (WS02 step 7), which the dock,
// src/components/layout/BottomDock.tsx, draws at the window's foot below 768
// pixels with the chrome on (newNav and newLook, chromeOn in src/lib/nav.ts),
// as the decided phone board draws it (Nav-Mobile-Final):
//
// - one <nav aria-label="Main">, white with the look's hairline above it
//   (the dark table's #111a2c under .dark), 56 pixels high and the safe area
//   under it, so the row stays whole above a phone's home indicator, and
//   taller where a larger text size needs it;
// - four tabs, navTabs in src/lib/nav.ts, each the full cell and at least 44
//   by 44 pixels, an icon over its label, the label always shown, at 12
//   pixels and 11 under 360, wrapping inside its tab where a larger text
//   size leaves it no room on one line: Tournaments and Clubs, the entries
//   themselves;
//   Log in, which hands /login the page, or My LCA once signed in; and Menu,
//   which opens the Menu sheet and keeps its word while the sheet is open,
//   when a press on it closes the sheet: the sheet's own close control is
//   the one Close (decision 118);
// - with tabBarHome on, five tabs in fifths of the width: Home, Tournaments,
//   Clubs, Scholastic (My LCA once signed in) and Menu, and Log in is only the
//   Menu sheet's top button;
// - the current tab (currentTab), its label bold, its icon in the gold-ink
//   token and its control aria-current="page", with a 3 pixel bar across
//   its top, a mark beside the bold label and never colour alone; Menu is
//   current on the pages of the sections the sheet holds. While the sheet
//   is open Menu is the one tab drawn as current, and the page's own tab
//   keeps its aria-current alone.
//
// The icons are nav.ts's names, each mapped to its lucide-react icon in
// src/components/layout/navIcons.ts, hidden from screen readers, so a tab is
// heard by its words alone. Every colour is a token of the new look, but for
// the current tab's bar in the light look (WS02_GOLD in
// test/unit/fixtures/goldAllowlist.ts).
import { Link, useLocation } from 'react-router-dom'
import { useDock } from '@/components/layout/dockParts'
import { logInFrom } from '@/components/layout/headerParts'
import { NAV_ICONS } from '@/components/layout/navIcons'
import { useAuth } from '@/contexts/auth-context'
import { currentTab, navEntry, navLabel, navTabs } from '@/lib/nav'
import { cn } from '@/lib/utils'

/**
 * A tab: the whole cell, the icon over its label, 12 pixels at weight 500
 * (11 under 360 pixels, the words never changing), in the look's ink, its
 * muted ink in dark mode; the current one bold in the full ink.
 */
const TAB =
  'relative flex h-full min-h-11 w-full min-w-11 flex-col items-center justify-center gap-[3px] text-xs leading-[1.2] max-[360px]:text-[11px]'

/**
 * The current tab's bar: 3 pixels across the middle of its top, rounded
 * below, in gold-ink #866a1e on the tab bar's white (5.13:1), a line and
 * never words, as test/unit/fixtures/goldAllowlist.ts's tab bar entry
 * allows it, and in dark mode the gold-ink token, brand gold #c8a94a on the
 * dark surface (7.6:1).
 */
const MARK = 'pointer-events-none absolute inset-x-[22%] top-0 rounded-b-[3px] border-t-[3px] border-t-[#866a1e] dark:border-t-gold-ink'

export function BottomTabs() {
  const dock = useDock()
  const auth = useAuth()
  const location = useLocation()
  const signedIn = !auth.loading && !!auth.user
  const current = currentTab(location.pathname, signedIn)
  const tabs = navTabs(signedIn)
  const five = tabs.length === 5
  const open = dock?.sheet.open ?? false
  // Log in hands /login the page the person is on, its query and its hash,
  // as the header's and the sheet's do (logInFrom).
  const from = logInFrom(location)

  return (
    <nav aria-label="Main" data-slot="tab-bar" className="border-t border-hairline bg-surface pb-[env(safe-area-inset-bottom)] text-ink">
      {/* At least 56 pixels, and taller where a larger text size wraps a label, so no label runs out of the bar. */}
      <ul className={cn('grid min-h-14', five ? 'grid-cols-5' : 'grid-cols-4')}>
        {tabs.map((tab) => {
          const here = current === tab.id
          // Drawn as current: the page's tab, or Menu alone while the sheet is open.
          const shown = open ? tab.id === 'menu' : here
          const Icon = NAV_ICONS[tab.icon]
          const words = navLabel(tab.entry)
          // Five tabs hold their 44 pixel least width in pixels, not rem: at twice the text size five of 2.75rem would be wider than a phone.
          const look = cn(TAB, five && 'min-w-[44px]', shown ? 'font-bold' : 'font-medium dark:text-ink-muted')
          const inside = (
            <>
              {shown && <span aria-hidden="true" data-slot="tab-mark" className={MARK} />}
              <Icon aria-hidden="true" className={cn('size-5 flex-none', shown && 'text-gold-ink')} />
              {/* Inside its tab at any text size: it wraps there, breaking a word too long for the tab, rather than run past the window's edge.
                  With five tabs, from 361 pixels up the tabs are wide enough for the words at the text's own size, so the rule holds; up to
                  360 they are 64 to 72 pixels, narrower than Tournaments at 11 or 12 pixels, so there each label stays on one line and is
                  centred on its tab, a few pixels wider at most, into the free room beside the short words next to it. */}
              <span className={cn('text-center', five ? 'max-[360px]:whitespace-nowrap min-[361px]:max-w-full min-[361px]:[overflow-wrap:anywhere]' : 'max-w-full hyphens-auto [overflow-wrap:anywhere]')}>{words}</span>
            </>
          )
          if (tab.id === 'menu') {
            return (
              <li key={tab.id} className="flex">
                <button
                  type="button"
                  data-slot="menu-tab"
                  data-tab={tab.id}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  aria-controls={open && dock ? dock.sheetId : undefined}
                  aria-current={here ? 'page' : undefined}
                  disabled={!dock}
                  onClick={(event) => {
                    if (!dock) return
                    // A press on Menu while the sheet is open is a press outside it, which closes it and opens nothing.
                    if (open) dock.sheet.setOpen(false)
                    else dock.openSheet(event.currentTarget)
                  }}
                  className={look}
                >
                  {inside}
                </button>
              </li>
            )
          }
          const entry = navEntry(tab.entry)
          if (entry.href === null) return null
          return (
            <li key={tab.id} className="flex">
              <Link
                to={entry.href}
                state={tab.entry === 'logIn' ? { from } : undefined}
                data-tab={tab.id}
                aria-current={here ? 'page' : undefined}
                className={look}
              >
                {inside}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
