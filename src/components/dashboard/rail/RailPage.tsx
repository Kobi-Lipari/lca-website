// src/components/dashboard/rail/RailPage.tsx
//
// My LCA with the rail on (decision 126, dashboardRail), for a window 768
// pixels wide or more. One h1 ("My LCA"), the rail, and under it the open
// item, whose name is an h2 and takes the focus when a person chooses it. A
// "Skip to My LCA content" link comes first. Loading draws a shape that
// says "Loading your page" to a screen reader; a failed load is one alert with
// "Try again". Every number comes from the rules (todoRules.ts, railModel.ts).
//
// Steps 3 to 5 draw every item: the Me group, the role groups a person holds (their cards are the page's own, passed
// as `roles`) and Account. ?view=classic still draws the tabs page. On a phone (step 6) the same items are a bar of
// tabs (Me) with Menu, whose sheet shows the role groups and Account first.
import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, IdCard } from 'lucide-react'

import type { ApiMember } from '@/areas/membership/api'
import { cardFacts } from '@/areas/membership/memberCardModel'
import type { ApiRegistration } from '@/areas/registration/api'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { DashboardRail } from '@/components/dashboard/rail/DashboardRail'
import { FamilyPanel } from '@/components/dashboard/rail/FamilyPanel'
import { HomeCard } from '@/components/dashboard/rail/HomeCard'
import { HomePanel } from '@/components/dashboard/rail/HomePanel'
import { MembershipPanel } from '@/components/dashboard/rail/MembershipPanel'
import { useNextLcaEvents } from '@/components/dashboard/rail/useNextLcaEvents'
import { PaymentsPanel } from '@/components/dashboard/rail/PaymentsPanel'
import { RailTabBar } from '@/components/dashboard/rail/RailTabBar'
import { RailSkeleton } from '@/components/dashboard/rail/RailParts'
import { RegistrationsPanel } from '@/components/dashboard/rail/RegistrationsPanel'
import type { RailItemId } from '@/components/dashboard/rail/railAddress'
import { usePayNow } from '@/components/dashboard/rail/usePayNow'
import { railDrawn } from '@/components/dashboard/rail/railDrawn'
import { RAIL_ITEM_LABELS, railCounts, railGroups, type RailPerson } from '@/components/dashboard/rail/railModel'
import { dayWords } from '@/components/dashboard/rail/railWords'
import { dayOf, nextEntry, owesPayment, todoRows, type TodoFacts } from '@/components/dashboard/rail/todoRules'
import { useSiteEventSetting } from '@/lib/siteSettings'
import { cn } from '@/lib/utils'

export interface RailPageProps {
  readonly person: RailPerson
  readonly facts: TodoFacts
  readonly current: RailItemId
  /** The address's history key: the focus moves only when this changes with the open item (a click, a link or Back), not when the item list arrives late. */
  readonly navKey?: string
  readonly displayName: string
  /** Your club and My region, for whoever has them, at the top of the page. */
  readonly places?: ReadonlyArray<{ label: string; href: string }>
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
  /** The role items' blocks, the page's own role cards as the roles tab draws them (null for an item the person does not have). */
  readonly roles: Partial<Record<RailItemId, ReactNode>>
  /** The events the person directs, for the Events you direct count. */
  readonly directed: ReadonlyArray<{ readonly date: string; readonly status: string }>
  /**
   * The Account items' blocks, as My LCA draws them on the tabs page (the page holds the state they read, so the
   * sign in and profile calls are the same ones): Profile, Security and Support.
   */
  readonly account: { readonly profile: ReactNode; readonly security: ReactNode; readonly support: ReactNode }
  /** Your tools, or the tools card, drawn under Home: the links the tabs page's Overview offered that no item holds (null for none). */
  readonly tools?: ReactNode
  /** The address's "#" part, scrolled to once the page is drawn. */
  readonly hash?: string
  /** Below 768 pixels: the Me group as a bar of tabs with Menu, one column, no side rail. */
  readonly phone?: boolean
  readonly now?: Date
}

/** Your club and My region, as buttons in the heading band. */
export function PlaceLinks({ places }: { places: ReadonlyArray<{ label: string; href: string }> }) {
  if (places.length === 0) return null
  return (
    <p data-slot="my-places" className="mt-3 flex flex-wrap gap-2">
      {places.map((place) => (
        <Link key={place.href} to={place.href} className="inline-flex min-h-11 items-center rounded-lg border border-white/70 px-4 text-sm font-semibold text-white hover:border-white">
          {place.label}
        </Link>
      ))}
    </p>
  )
}

export function RailPage(props: RailPageProps) {
  const { person, facts, current, navKey, displayName, member, registrations, children, loading, error, onRetry, family, account, roles, directed, hash, tools, onRefresh, places = [] } = props
  const phone = props.phone ?? false
  const now = props.now ?? new Date()
  const heading = useRef<HTMLHeadingElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const drawn = useRef<{ item: RailItemId; key: string | undefined } | null>(null)
  // One Pay now guard for the whole page, whichever panel is open.
  const pay = usePayNow({
    onReturn: onRefresh,
    owes: (id) => registrations.some((reg) => reg.id === id && owesPayment(reg, now)),
    focusFallback: () => heading.current,
  })

  // A change of the open item after the first draw (a click in the rail, or a link in a panel such as the Profile note
  // or a To do button) moves the focus to the new item's heading; a first visit leaves it where it is.
  useEffect(() => {
    const before = drawn.current
    drawn.current = { item: current, key: navKey }
    if (before !== null && before.item !== current && before.key !== navKey) {
      heading.current?.focus()
    }
  }, [current, navKey])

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
  const counts = railCounts(person, facts, now, directed)
  const rows = todoRows(facts, now)

  const through = member?.membership_status === 'active' ? dayOf(member.membership_expiry) : null
  // The way to /dashboard/card (eventDayCard, and Admin's Site settings): the first control under the title, for anyone
  // who holds or has held an LCA membership. The page itself reads the same setting.
  const cardOn = useSiteEventSetting('eventDayCard', null)
  const showCard = cardOn && !!member && member.membership_status !== 'none'

  // Home with no entry coming up opens with the membership card and then LCA's next tournaments; the card then says what the
  // header's membership line and Show my card say, so the header leaves those two out.
  const unentered = current === 'home' && !loading && !error && nextEntry(registrations, now) === null
  const nextEvents = useNextLcaEvents(unentered)
  const homeCard = unentered && member && member.membership_status !== 'none' ? cardFacts(member) : null
  // While the page loads, Home's header waits too, so it does not shrink when the card takes its place.
  const headerFacts = !homeCard && !(current === 'home' && loading)
  const lead = unentered ? { card: homeCard && <HomeCard facts={homeCard} cardLink={showCard} />, events: nextEvents } : undefined

  let panel: ReactNode = null
  if (current === 'home') panel = <><HomePanel rows={rows} registrations={registrations} now={now} pay={pay} lead={lead} />{tools && <div className="mt-8">{tools}</div>}</>
  else if (current === 'registrations') panel = <RegistrationsPanel registrations={registrations} now={now} pay={pay} />
  else if (current === 'membership') panel = <MembershipPanel member={member} childIsMember={facts.childIsMember} />
  else if (current === 'profile') panel = account.profile
  else if (current === 'security') panel = account.security
  else if (current === 'support') panel = account.support
  else if (current === 'payments') panel = <PaymentsPanel />
  else if (current in roles) panel = roles[current]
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
        meta={(headerFacts && (through || showCard)) || places.length > 0 ? (
          <>
            <PlaceLinks places={places} />
            {through && headerFacts && (
              <p className="mt-3 inline-flex items-center gap-1.5 self-start rounded-full border border-white/40 px-3 py-1 text-sm font-medium text-white sm:self-center">
                <Check className="size-4" aria-hidden="true" />
                LCA member through {dayWords(through)}
              </p>
            )}
            {showCard && headerFacts && (
              <Link
                to="/dashboard/card"
                className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/70 px-4 text-base font-semibold text-white hover:border-white sm:mt-3 sm:min-h-11 sm:w-auto sm:text-sm"
              >
                <IdCard className="size-5" aria-hidden="true" />
                Show my card
              </Link>
            )}
          </>
        ) : undefined}
      />
      <div className={phone ? 'mx-auto max-w-6xl px-[max(1rem,env(safe-area-inset-left))] py-6' : 'mx-auto max-w-6xl px-4 sm:px-6 py-10'}>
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
            {!phone && <DashboardRail groups={groups} current={current} counts={counts} />}
            <div id="my-lca-content" ref={content} tabIndex={-1} className="min-w-0 outline-none">
              <h2 ref={heading} tabIndex={-1} className={cn('mb-5 text-2xl font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2', homeCard && phone && 'sr-only')}>
                {RAIL_ITEM_LABELS[current]}
              </h2>
              {panel}
            </div>
            {phone && <RailTabBar groups={groups} current={current} counts={counts} focusHeading={() => heading.current?.focus()} />}
          </div>
        )}
      </div>
    </div>
  )
}
