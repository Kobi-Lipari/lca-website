// src/components/dashboard/rail/RailTabBar.tsx
//
// The rail on a phone (decision 126, step 6): under 768 pixels the rail's
// groups are not drawn down the side. Instead one bar of tabs, one for each
// item of the Me group (Home, Registrations, Membership, Family), and a Menu
// tab. It is one navigation named "My LCA sections", each tab a link to its
// address, 44 pixels or more each way, the open one marked
// aria-current="page" and bold with a gold bar, never by colour alone.
//
// It takes the place of the site's own tab bar (DockBar kind "tabs" in
// BottomDock.tsx), so there is one bar at the window's foot. Menu opens the
// site's Menu sheet (MobileMenu.tsx), which shows every other group (the
// roles' groups, then Account) first and then all the site's Menu holds.
// Where the dock draws no bar (the keyboard is open, the window is very
// short) this bar is drawn at the page's foot in the flow, with the safe area
// under it. With the site's chrome off there is no such sheet and no tab bar
// of the site's: the last tab is More, which opens a sheet of the other
// groups alone.
import { useLayoutEffect, useRef, useState } from 'react'
import { Building2, CalendarDays, CreditCard, Ellipsis, FileText, Flag, Home, Inbox, KeyRound, LifeBuoy, Mail, Megaphone, Menu as MenuIcon, ReceiptText, Send, Shield, Trophy, User, UserRound, Users, X } from 'lucide-react'
import { Link } from 'react-router-dom'

import { DockBar } from '@/components/layout/BottomDock'
import { useDock } from '@/components/layout/dockParts'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import { searchForItem } from '@/components/dashboard/rail/railAddress'
import type { RailGroup } from '@/components/dashboard/rail/railModel'
import { itemLabel } from '@/components/dashboard/rail/railWords'
import { cn } from '@/lib/utils'

const ICONS: Partial<Record<RailItemId, typeof Home>> = { admin: Shield, email: Send, inbox: Inbox, entry: UserRound, review: FileText, clubs: Building2, events: Trophy, club: Flag, announce: Megaphone, mail: Mail, home: Home, registrations: CalendarDays, membership: CreditCard, family: Users, profile: User, security: KeyRound, payments: ReceiptText, support: LifeBuoy }

const TAB = 'relative flex min-h-[56px] min-w-11 flex-auto flex-col items-center justify-center gap-[3px] border-t-4 px-2 text-xs leading-[1.2] text-ink max-[360px]:text-[11px]'

/** The ids of the group the bar holds as tabs: Me. Every other group is in the More sheet. */
const TAB_GROUP = 'me'

export function RailTabBar({ groups, current, counts, onChoose, focusHeading }: {
  groups: ReadonlyArray<RailGroup>
  current: RailItemId
  counts: Partial<Record<RailItemId, number | null>>
  /** Told when a person picks an item, so the page can move the focus to its heading. */
  onChoose?: () => void
  /** Moves the focus to the open item's heading, once the sheet has closed. */
  focusHeading: () => void
}) {
  const dock = useDock()
  const [open, setOpen] = useState(false)
  const chose = useRef(false)
  const tabs = groups.find((g) => g.id === TAB_GROUP)?.items ?? []
  const more = groups.filter((g) => g.id !== TAB_GROUP)
  const moreItems = more.flatMap((g) => g.items.map((i) => i.id))
  const inMore = moreItems.includes(current)
  // The Menu sheet is the site's own where the chrome is on; this page's other groups go first in it.
  const bars = dock?.bars ?? null
  const menuOpen = dock?.sheet.open ?? false
  useLayoutEffect(() => bars?.setMenu({
    onChoose,
    focusChosen: focusHeading,
    groups: more.map((group) => ({
      id: group.id,
      label: group.label,
      items: group.items.map((item) => {
        const count = counts[item.id] ?? null
        return { id: item.id, label: item.label, name: count !== null ? itemLabel(item.label, item.id, count) : undefined, count, current: item.id === current, to: { pathname: '/dashboard', search: searchForItem('', item.id) }, icon: ICONS[item.id] }
      }),
    })),
  }))
  /** The last tab is drawn as current while the sheet is open, and alone: the open item's tab keeps its aria-current. */
  const lastShown = dock ? menuOpen || inMore : inMore

  const bar = (
    <nav aria-label="My LCA sections" data-slot="rail-tabs" className={cn('border-t border-hairline bg-card', dock?.tabBar ? 'pb-[env(safe-area-inset-bottom)]' : 'pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]')}>
      {/* The tabs wrap to a second row where a larger text size leaves one row no room, so Menu is never past the window. */}
      <ul className="flex flex-wrap">
        {tabs.map((item) => {
          const on = item.id === current
          const count = counts[item.id] ?? null
          const Icon = ICONS[item.id]
          return (
            <li key={item.id} className="flex flex-auto">
              <Link
                to={{ pathname: '/dashboard', search: searchForItem('', item.id) }}
                aria-current={on ? 'page' : undefined}
                aria-label={count !== null ? itemLabel(item.label, item.id, count) : undefined}
                onClick={() => onChoose?.()}
                className={cn(TAB, on && !menuOpen ? 'border-t-lca-gold font-bold' : 'border-t-transparent')}
              >
                <span className="relative">
                  {Icon && <Icon className="size-5" aria-hidden="true" />}
                  {count !== null && (
                    <span aria-hidden="true" className="absolute -right-3 -top-2 inline-flex min-w-4 items-center justify-center rounded-full bg-brand-navy px-1 text-[10px] font-bold leading-4 text-white">
                      {count.toLocaleString('en-US')}
                    </span>
                  )}
                </span>
                <span className="text-center">{item.label}</span>
              </Link>
            </li>
          )
        })}
        {(dock || more.length > 0) && (
          <li className="flex flex-auto">
            <button
              type="button"
              data-slot={dock ? 'menu-tab' : undefined}
              aria-haspopup="dialog"
              aria-expanded={dock ? menuOpen : open}
              aria-controls={dock && menuOpen ? dock.sheetId : undefined}
              aria-current={inMore ? 'page' : undefined}
              onClick={(event) => {
                if (!dock) setOpen(true)
                // A press on Menu while the sheet is open is a press outside it, which closes it and opens nothing.
                else if (menuOpen) dock.sheet.setOpen(false)
                else dock.openSheet(event.currentTarget)
              }}
              className={cn(TAB, 'bg-transparent', lastShown ? 'border-t-lca-gold font-bold' : 'border-t-transparent')}
            >
              {dock ? <MenuIcon className="size-5" aria-hidden="true" /> : <Ellipsis className="size-5" aria-hidden="true" />}
              <span>{dock ? 'Menu' : 'More'}</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
  )

  return (
    <>
      {dock?.tabBar ? <DockBar kind="tabs">{bar}</DockBar> : <div className="mt-6 pb-[env(safe-area-inset-bottom)]">{bar}</div>}
      {!dock && <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          hideClose
          onCloseAutoFocus={(event) => {
            // After choosing an item the focus goes to its heading, not back to More.
            if (chose.current) {
              chose.current = false
              event.preventDefault()
              focusHeading()
            }
          }}
          className="inset-x-0 top-auto bottom-[var(--bottom-chrome-h,0px)] left-0 max-h-[85dvh] max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto overflow-x-hidden rounded-t-xl rounded-b-none border-hairline bg-surface p-0 pb-[env(safe-area-inset-bottom)] text-ink"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between px-4 pt-2">
            <DialogTitle className="text-lg">More of My LCA</DialogTitle>
            <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 text-sm font-semibold text-ink">
              <X className="size-4" aria-hidden="true" />
              Close
            </button>
          </div>
          <DialogDescription className="sr-only">The other parts of My LCA.</DialogDescription>
          <div className="px-2 pb-3">
            {more.map((group) => (
              <div key={group.id} className="mt-2">
                <p id={`rail-sheet-${group.id}`} className="px-3 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">{group.label}</p>
                <ul aria-labelledby={`rail-sheet-${group.id}`}>
                  {group.items.map((item) => {
                    const on = item.id === current
                    const count = counts[item.id] ?? null
                    const Icon = ICONS[item.id]
                    return (
                      <li key={item.id}>
                        <Link
                          to={{ pathname: '/dashboard', search: searchForItem('', item.id) }}
                          aria-current={on ? 'page' : undefined}
                          aria-label={count !== null ? itemLabel(item.label, item.id, count) : undefined}
                          onClick={() => { chose.current = true; onChoose?.(); setOpen(false) }}
                          className={cn('flex min-h-11 items-center gap-3 rounded-lg border-l-4 px-3 py-2 text-sm text-ink', on ? 'border-l-lca-gold bg-card font-bold' : 'border-l-transparent')}
                        >
                          {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                          <span className="min-w-0 flex-1 break-words">{item.label}</span>
                          {count !== null && (
                            <span aria-hidden="true" className="inline-flex min-w-6 items-center justify-center rounded-full bg-brand-navy px-2 py-0.5 text-xs font-bold text-white">
                              {count.toLocaleString('en-US')}
                            </span>
                          )}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>}
    </>
  )
}
