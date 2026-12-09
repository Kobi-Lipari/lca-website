// src/components/dashboard/rail/DashboardRail.tsx
//
// The rail of My LCA (decision 126): a navigation named "My LCA sections" with
// a group of items, each a link to its address, the current one marked with
// aria-current, 44 pixels tall, with its count spoken in its name ("Registrations,
// 2 with payment pending") and drawn in a pill that is hidden from a screen
// reader so it is heard once. A count that is not known is left out, never 0.
//
// Steps 3 and 4 of the build draw the Me group and Account. The model keeps a
// slot for every role group (railModel.ts); they come in step 5.
// TEMPORARY: until then the last item, "More of My LCA", opens the tabs page of
// the same person (the page as it is with the switch off), so nothing that
// the tabs hold is out of reach. It goes when the groups it stands in for do.
import { CalendarDays, CreditCard, Home, KeyRound, LayoutList, LifeBuoy, User, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import { searchForItem } from '@/components/dashboard/rail/railAddress'
import type { RailGroup } from '@/components/dashboard/rail/railModel'
import { itemLabel } from '@/components/dashboard/rail/railWords'
import { cn } from '@/lib/utils'

const ICONS: Partial<Record<RailItemId, typeof Home>> = { home: Home, registrations: CalendarDays, membership: CreditCard, family: Users, profile: User, security: KeyRound, support: LifeBuoy }

/** The address of the tabs page of the same person, while the groups it holds are not in the rail. TEMPORARY. */
export const CLASSIC_VIEW_HREF = '/dashboard?view=classic'

export function DashboardRail({ groups, current, counts, onChoose }: {
  groups: ReadonlyArray<RailGroup>
  current: RailItemId
  counts: Partial<Record<RailItemId, number | null>>
  /** Told when a person picks an item, so the page can move the focus to its heading. */
  onChoose: () => void
}) {
  const row = 'flex min-h-11 items-center gap-3 rounded-lg border-l-4 px-3 py-2 text-sm text-ink'
  return (
    <nav aria-label="My LCA sections" className="md:sticky md:top-20 md:max-h-[calc(100vh-6rem)] md:self-start md:overflow-y-auto">
      {groups.map((group) => (
        <div key={group.id} className="mb-5">
          <p id={`rail-group-${group.id}`} className="px-3 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">{group.label}</p>
          <ul aria-labelledby={`rail-group-${group.id}`} className="space-y-1">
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
                    onClick={onChoose}
                    className={cn(row, on ? 'border-l-lca-gold bg-card font-bold shadow-sm' : 'border-l-transparent hover:bg-card/70')}
                  >
                    {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <span className="min-w-0 flex-1 break-words">
                      {item.label}
                    </span>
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
      {/* TEMPORARY (step 5): the role groups are not in the rail yet. */}
      <div className="border-t pt-3">
        <Link to={CLASSIC_VIEW_HREF} className={cn(row, 'border-l-transparent hover:bg-card/70')}>
          <LayoutList className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1">More of My LCA</span>
        </Link>
      </div>
    </nav>
  )
}
