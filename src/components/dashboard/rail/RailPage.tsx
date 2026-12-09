// src/components/dashboard/rail/RailPage.tsx
//
// My LCA with the rail on (decision 126, dashboardRail), for a window 768
// pixels wide or more. One h1 ("My LCA"), the rail, and under it the open
// item, whose name is an h2 and takes the focus when a person chooses it. A
// "Skip to My LCA content" link comes first. Loading draws a shape that
// says "Loading your page" to a screen reader; a failed load is one alert with
// "Try again". Every number comes from the rules (todoRules.ts, railModel.ts).
//
// Steps 3 and 4 draw Home, Registrations, Membership and Family, then Profile, Security and Support. An address that
// opens anything else is not drawn here: DashboardPage draws the tabs page for
// it instead (see railDrawn), so no address stops working.
import { useEffect, useRef, type ReactNode } from 'react'
import { Check } from 'lucide-react'

import type { ApiMember } from '@/areas/membership/api'
import type { ApiRegistration } from '@/areas/registration/api'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { DashboardRail } from '@/components/dashboard/rail/DashboardRail'
import { FamilyPanel } from '@/components/dashboard/rail/FamilyPanel'
import { HomePanel } from '@/components/dashboard/rail/HomePanel'
import { MembershipPanel } from '@/components/dashboard/rail/MembershipPanel'
import { RailTabBar } from '@/components/dashboard/rail/RailTabBar'
import { RailSkeleton } from '@/components/dashboard/rail/RailParts'
import { RegistrationsPanel } from '@/components/dashboard/rail/RegistrationsPanel'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import { usePayNow } from '@/components/dashboard/rail/usePayNow'
import { railDrawn } from '@/components/dashboard/rail/railDrawn'
import { RAIL_ITEM_LABELS, railCounts, railGroups, type RailPerson } from '@/components/dashboard/rail/railModel'
import { dayWords } from '@/components/dashboard/rail/railWords'
import { dayOf, owesPayment, todoRows, type TodoFacts } from '@/components/dashboard/rail/todoRules'

export interface RailPageProps {
  readonly person: RailPerson
  readonly facts: TodoFacts
  readonly current: RailItemId
  readonly displayName: string
  readonly member: ApiMember | null
  readonly registrations: ReadonlyArray<ApiRegistration>
  readonly children: ReadonlyArray<{ id: string; full_name: string }>
  readonly loading: boolean
  readonly error: string | null
  readonly onRetry: () => void
  /** Reads the entries again; called when Back brings the page out of memory, so a paid entry stops offering Pay now. */
  readonly onRefresh?: () => void | Promise<unknown>
  /** What the family card needs; the page holds the switches that decide them. */
  readonly family: {
    readonly planActive: boolean
    readonly openToAll: boolean
    readonly hadFamilyPlan: boolean
    readonly setup: boolean
    readonly onChildrenChange: (children: Array<{ id: string; full_name: string }>) => void
  }
  /**
   * The Account items' blocks, as My LCA draws them on the tabs page (the page holds the state they read, so the
   * sign in and profile calls are the same ones): Profile, Security and Support.
   */
  readonly account: { readonly profile: ReactNode; readonly security: ReactNode; readonly support: ReactNode }
  /** The address's "#" part, scrolled to once the page is drawn. */
  readonly hash?: string
  /** Below 768 pixels: the Me group as a bar of tabs with a More sheet, one column, no side rail. */
  readonly phone?: boolean
  readonly now?: Date
}

export function RailPage(props: RailPageProps) {
  const { person, facts, current, displayName, member, registrations, children, loading, error, onRetry, family, account, hash, onRefresh } = props
  const phone = props.phone ?? false
  const now = props.now ?? new Date()
  const heading = useRef<HTMLHeadingElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const chose = useRef(false)
  // One Pay now guard for the whole page, whichever panel is open.
  const pay = usePayNow({
    onReturn: onRefresh,
    owes: (id) => registrations.some((reg) => reg.id === id && owesPayment(reg, now)),
    focusFallback: () => heading.current,
  })

  // Choosing an item moves the focus to its heading; a first visit, or a Back, leaves it where it is.
  useEffect(() => {
    if (chose.current) {
      chose.current = false
      heading.current?.focus()
    }
  }, [current])

  // The address's "#" part, such as #family, scrolls to its place once the page is drawn.
  useEffect(() => {
    if (loading || error || !hash) return
    let id: string
    try {
      id = decodeURIComponent(hash.replace(/^#/, ''))
    } catch {
      return
    }
    const target = id ? document.getElementById(id) : null
    if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start' })
  }, [loading, error, hash, current])

  const groups = railGroups(person)
    .map((group) => ({ ...group, items: group.items.filter((item) => railDrawn(item.id)) }))
    .filter((group) => group.items.length > 0)
  const counts = railCounts(person, facts, now)
  const rows = todoRows(facts, now)

  const through = member?.membership_status === 'active' ? dayOf(member.membership_expiry) : null

  let panel: ReactNode = null
  if (current === 'home') panel = <HomePanel rows={rows} registrations={registrations} now={now} pay={pay} />
  else if (current === 'registrations') panel = <RegistrationsPanel registrations={registrations} now={now} pay={pay} />
  else if (current === 'membership') panel = <MembershipPanel member={member} />
  else if (current === 'profile') panel = account.profile
  else if (current === 'security') panel = account.security
  else if (current === 'support') panel = account.support
  else if (current === 'family') panel = <FamilyPanel children={children} registrations={registrations} now={now} {...family} />

  return (
    <div>
      {!phone && <a
        href="#my-lca-content"
        onClick={(event) => {
          event.preventDefault()
          content.current?.focus()
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:font-semibold focus:text-ink focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        Skip to My LCA content
      </a>}
      <PageHero
        title="My LCA"
        subtitle={<>Welcome back, {displayName}.</>}
        meta={through ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/40 px-3 py-1 text-sm font-medium text-white">
            <Check className="size-4" aria-hidden="true" />
            LCA member through {dayWords(through)}
          </p>
        ) : undefined}
      />
      <div className={phone ? 'mx-auto max-w-6xl px-[max(1rem,env(safe-area-inset-left))] py-6' : 'mx-auto max-w-6xl px-6 py-10'}>
        {loading && <RailSkeleton />}
        {!loading && error && (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-5 text-ink">
            <p className="font-semibold">We could not load your page.</p>
            <p className="mt-1 text-sm">{error}</p>
            <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={onRetry}>Try again</Button>
          </div>
        )}
        {!loading && !error && (
          <div className={phone ? 'block' : 'grid gap-8 md:grid-cols-[232px_minmax(0,1fr)]'}>
            {!phone && <DashboardRail groups={groups} current={current} counts={counts} onChoose={() => { chose.current = true }} />}
            <div id="my-lca-content" ref={content} tabIndex={-1} className="min-w-0 outline-none">
              <h2 ref={heading} tabIndex={-1} className="mb-5 text-2xl font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                {RAIL_ITEM_LABELS[current]}
              </h2>
              {panel}
            </div>
            {phone && <RailTabBar groups={groups} current={current} counts={counts} onChoose={() => { chose.current = true }} focusHeading={() => heading.current?.focus()} />}
          </div>
        )}
      </div>
    </div>
  )
}
