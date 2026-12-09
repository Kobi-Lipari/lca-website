// src/components/dashboard/rail/RailTabBar.tsx
//
// The rail on a phone (decision 126, step 6; dashboardRail, off): under 768
// pixels the rail's groups are not drawn down the side. Instead a bar of tabs,
// one for each item of the Me group (Home, Registrations, Membership, Family),
// and a More tab that opens a sheet holding every other group (the roles'
// groups, then Account). It is one navigation named "My LCA sections", each
// tab a link to its address, 44 pixels or more each way, the open one marked
// aria-current="page" and bold with a gold bar, never by colour alone.
//
// It cooperates with the site's own phone dock (BottomDock.tsx), which holds
// the site's tab bar (Tournaments, Clubs, My LCA, Menu) at the window's foot:
// the rail's bar takes the dock's page action place (DockBar kind "action"),
// so it stands directly above the site's bar, inside the one dock, and the
// dock's height (--bottom-chrome-h) already counts it, so nothing is covered
// and the page keeps its room. Where the dock draws no tab bar (the keyboard
// is open, the window is very short, the chrome is off) the bar is drawn at the
// page's foot in the flow, with the safe area under it.
import { useRef, useState } from 'react'
import { CalendarDays, CreditCard, Ellipsis, Home, KeyRound, LayoutList, LifeBuoy, User, Users, X } from 'lucide-react'
import { Link } from 'react-router-dom'

import { DockBar } from '@/components/layout/BottomDock'
import { useDock } from '@/components/layout/dockParts'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import { searchForItem } from '@/components/dashboard/rail/railAddress'
import { CLASSIC_VIEW_HREF } from '@/components/dashboard/rail/DashboardRail'
import type { RailGroup } from '@/components/dashboard/rail/railModel'
import { itemLabel } from '@/components/dashboard/rail/railWords'
import { cn } from '@/lib/utils'

const ICONS: Partial<Record<RailItemId, typeof Home>> = { home: Home, registrations: CalendarDays, membership: CreditCard, family: Users, profile: User, security: KeyRound, support: LifeBuoy }

const TAB = 'relative flex min-h-14 min-w-11 flex-1 flex-col items-center justify-center gap-[3px] border-t-4 px-1 text-xs leading-[1.2] text-ink max-[360px]:text-[11px]'

/** The ids of the group the bar holds as tabs: Me. Every other group is in the More sheet. */
const TAB_GROUP = 'me'

export function RailTabBar({ groups, current, counts, onChoose, focusHeading }: {
  groups: ReadonlyArray<RailGroup>
  current: RailItemId
  counts: Partial<Record<RailItemId, number | null>>
  /** Told when a person picks an item, so the page can move the focus to its heading. */
  onChoose: () => void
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

  const bar = (
    <nav aria-label="My LCA sections" data-slot="rail-tabs" className="border-t border-hairline bg-card pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <ul className="flex">
        {tabs.map((item) => {
          const on = item.id === current
          const count = counts[item.id] ?? null
          const Icon = ICONS[item.id]
          return (
            <li key={item.id} className="flex min-w-0 flex-1">
              <Link
                to={{ pathname: '/dashboard', search: searchForItem('', item.id) }}
                aria-current={on ? 'page' : undefined}
                aria-label={count !== null ? itemLabel(item.label, item.id, count) : undefined}
                onClick={onChoose}
                className={cn(TAB, on ? 'border-t-lca-gold font-bold' : 'border-t-transparent')}
              >
                <span className="relative">
                  {Icon && <Icon className="size-5" aria-hidden="true" />}
                  {count !== null && (
                    <span aria-hidden="true" className="absolute -right-3 -top-2 inline-flex min-w-4 items-center justify-center rounded-full bg-brand-navy px-1 text-[10px] font-bold leading-4 text-white">
                      {count.toLocaleString('en-US')}
                    </span>
                  )}
                </span>
                <span className="max-w-full break-words text-center">{item.label}</span>
              </Link>
            </li>
          )
        })}
        {more.length > 0 && (
          <li className="flex min-w-0 flex-1">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-current={inMore ? 'page' : undefined}
              onClick={() => setOpen(true)}
              className={cn(TAB, 'bg-transparent', inMore ? 'border-t-lca-gold font-bold' : 'border-t-transparent')}
            >
              <Ellipsis className="size-5" aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
  )

  return (
    <>
      {dock?.tabBar ? <DockBar kind="action">{bar}</DockBar> : <div className="mt-6 pb-[env(safe-area-inset-bottom)]">{bar}</div>}
      <Dialog open={open} onOpenChange={setOpen}>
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
                          onClick={() => { chose.current = true; onChoose(); setOpen(false) }}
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
            {/* TEMPORARY (step 5): the role groups are not in the rail yet, so the tabs page stays one tap away. */}
            <div className="mt-2 border-t pt-2">
              <Link to={CLASSIC_VIEW_HREF} className="flex min-h-11 items-center gap-3 rounded-lg border-l-4 border-l-transparent px-3 py-2 text-sm text-ink">
                <LayoutList className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">More of My LCA</span>
              </Link>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
