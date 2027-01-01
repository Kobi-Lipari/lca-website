// src/pages/HouseholdCheckoutPage.tsx
//
// /tournaments/:id/register: the household checkout (WS06, householdCheckout). Pick who is playing, check one
// price, pay once. With ?order=<id> it shows where that order stands. It is open while householdCheckout is on, or
// while Admin's "Membership with the entry" setting (joinAndEnter) is; otherwise the address is not found, but for
// an order that already exists (HouseholdCheckoutRoute).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { useNow } from '@/hooks/useNow'
import { usePageTitle } from '@/hooks/usePageTitle'
import { getMyChildren, getTournament, type ApiChild, type ApiMyRegistration, type ApiTournamentDetail } from '@/lib/api'
import { confirmedRange, GradeConfirm, NO_TICKS } from '@/areas/events'
import {
  ByeRoundsPicker, forgetJoinChoices, HouseholdOrderStatus, HouseholdPicker, HouseholdSummary, keepJoinChoices, previewHousehold,
  readJoinChoices, type PickerMember, type PreviewChoice, type PreviewMember,
} from '@/areas/registration'
import {
  cancelHouseholdOrder, getHouseholdCheckoutInfo, getHouseholdOrder, startHouseholdCheckout, type ApiHouseholdOrder,
} from '@/areas/registration/api'
import { dollarsToCents, formatCents, isRefusal } from '@domain/registration/householdCart'
import { priceShownSection } from '@/lib/pricing'
import { effectiveRules, eligibilityProblem, needsGrade } from '@/lib/sectionRules'
import { needsMembershipAtCheckout } from '@domain/membership/requirement'
import { CANCELLED_NOTICE, isCancelled } from '@domain/events/cancelled'
import { NotFoundBody } from '@/components/NotFoundBody'
import { FEATURES } from '@/lib/features'
import { useJoinAndEnter } from '@/lib/siteSettings'
import { PRICE_FOR, TICK_CHILD, TICK_SELF } from '@domain/membership/priceFor'
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'

/** A new key for each distinct set of choices: the same choices pressed twice are one order, changed choices a new one. */
function newKey(): string {
  return `k${crypto.randomUUID().replace(/-/g, '')}`
}

/** The address's own gate: see the note at the top. */
export function HouseholdCheckoutRoute() {
  const joinOn = useJoinAndEnter()
  const [search] = useSearchParams()
  if (FEATURES.householdCheckout || joinOn === true || search.get('order')) return <HouseholdCheckoutPage />
  if (joinOn === null) return <div className="mx-auto max-w-2xl px-4 py-8"><p className="text-sm text-muted-foreground">Loading&hellip;</p></div>
  return <NotFoundBody title="Page not found" line="The page you asked for is not here. The address may have a typo." back={{ to: '/tournaments', label: 'Back to tournaments' }} />
}

export function HouseholdCheckoutPage() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { member } = useAuth()
  const orderId = search.get('order')
  usePageTitle('Register your household')
  // With joinAndEnter on, this is where a membership is added to an entry.
  const joining = useJoinAndEnter() === true
  const [student, setStudent] = useState(false)
  const [childrenConfirmed, setChildrenConfirmed] = useState(false)
  const [nowMs, refreshNow] = useNow()
  const [tournament, setTournament] = useState<ApiTournamentDetail | null>(null)
  const [myEntry, setMyEntry] = useState<ApiMyRegistration | null>(null)
  // An order begun earlier for this event and not paid: its players are held until it is paid, cancelled or runs out.
  const [openOrderId, setOpenOrderId] = useState<string | null>(null)
  const [children, setChildren] = useState<ApiChild[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [choices, setChoices] = useState<Record<string, PreviewChoice | undefined>>({})
  const [senior, setSenior] = useState(false)
  // Whether the site asks a membership for every event: the total shown must be the total Stripe charges.
  const [forceAll, setForceAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<ApiHouseholdOrder | null>(null)
  const keyRef = useRef(newKey())

  // Nothing is read for a visitor who is not signed in: the children's list would refuse them, and they are asked to sign in.
  const memberId = member?.id
  useEffect(() => {
    if (!memberId) return
    let cancelled = false
    Promise.all([getTournament(id), getMyChildren(id), getHouseholdCheckoutInfo(id).catch(() => ({ membershipRequiredForAll: false, openOrderId: null }))])
      .then(([t, kids, info]) => { if (!cancelled) { setTournament(t.tournament); setMyEntry(t.myRegistration ?? null); setChildren(kids); setForceAll(info.membershipRequiredForAll); setOpenOrderId(info.openOrderId) } })
      .catch(() => { if (!cancelled) setLoadFailed(true) })
    return () => { cancelled = true }
    // Read again on coming back from an order's own page, which may have cancelled it.
  }, [id, orderId, memberId])

  // Reads the order again: a pending one is checked with Stripe by the server, so it settles even if the webhook was late.
  const loadOrder = useCallback(async () => {
    if (!orderId) return
    setBusy(true)
    try { setOrder(await getHouseholdOrder(orderId)); setError(null) } catch (e) { setError(e instanceof Error ? e.message : 'Could not read the order.') } finally { setBusy(false) }
  }, [orderId])
  useEffect(() => {
    if (!orderId) return
    let cancelled = false
    getHouseholdOrder(orderId)
      .then((o) => { if (!cancelled) setOrder(o) })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not read the order.') })
    return () => { cancelled = true }
  }, [orderId])

  const defaultSection = tournament?.sections[0]?.name ?? ''
  // What was chosen on the event page, or here before leaving to pay, is filled in once.
  const restored = useRef(false)
  useEffect(() => {
    if (!joining || restored.current || !memberId || !tournament) return
    restored.current = true
    const kept = Object.entries(readJoinChoices(id)).map(([who, choice]) => [who === 'self' ? memberId : who, choice] as const)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read from the tab's storage once the event is here.
    if (kept.length > 0) setChoices((now) => ({ ...Object.fromEntries(kept), ...now }))
  }, [joining, memberId, tournament, id])
  const paid = order?.status === 'paid'
  useEffect(() => {
    if (paid) forgetJoinChoices(id)
  }, [paid, id])
  const members: PreviewMember[] = useMemo(() => {
    if (!member) return []
    return [
      { id: member.id, name: member.full_name, isPayer: true, membershipStatus: member.membership_status, membershipExpiry: member.membership_expiry, membershipType: member.membership_type ?? null, createdAt: '' },
      ...children.map((c) => ({ id: c.id, name: c.full_name, isPayer: false, membershipStatus: c.membership_status, membershipExpiry: c.membership_expiry, membershipType: c.membership_type, createdAt: c.created_at })),
    ]
  }, [member, children])

  const pickerMembers: PickerMember[] = members.map((m) => {
    const entry = m.isPayer ? myEntry : children.find((c) => c.id === m.id)?.registration
    const locked = !entry ? null
      : entry.withdrawn_at ? 'Withdrawn. Ask the tournament director to put them back in'
      : entry.waitlisted_at ? `On the waitlist for ${entry.section}`
      : entry.payment_status === 'pending' ? `Entered in ${entry.section}, not paid yet`
      : `Already registered for ${entry.section}`
    return { id: m.id, name: m.isPayer ? `${m.name} (me)` : m.name, locked }
  })

  if (orderId) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-semibold text-ink">Your order</h1>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {order ? (
          <HouseholdOrderStatus
            order={order}
            busy={busy}
            onRefresh={() => void loadOrder()}
            onCancel={async () => {
              setBusy(true)
              try { await cancelHouseholdOrder(order.orderId); await loadOrder() } catch (e) { setError(e instanceof Error ? e.message : 'Could not cancel the order.') } finally { setBusy(false) }
            }}
          />
        ) : !error && <p className="text-sm text-muted-foreground">Loading your order&hellip;</p>}
        {joining && (order?.status === 'cancelled' || order?.status === 'expired') && (
          <p className="text-sm"><Link className="inline-flex min-h-11 items-center font-medium underline" to={`/tournaments/${id}/register`}>Start again with your choices</Link></p>
        )}
        <p className="text-sm"><Link className="inline-flex min-h-11 items-center underline" to={`/tournaments/${id}`}>Back to the event</Link></p>
      </div>
    )
  }

  if (!member) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-semibold text-ink">Register your household</h1>
        <p className="mt-3 text-sm text-muted-foreground">Sign in to choose who is playing and pay once for everyone.</p>
        <Link className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" to={`/login?redirect=${encodeURIComponent(`/tournaments/${id}/register`)}`} state={{ from: `/tournaments/${id}/register` }}>Sign in</Link>
      </div>
    )
  }
  if (loadFailed) {
    return <div className="mx-auto max-w-2xl px-4 py-8"><h1 className="text-2xl font-semibold text-ink">Register your household</h1><p role="alert" className="mt-3 text-sm text-destructive">This event could not be loaded. Reload the page to try again.</p></div>
  }
  if (!tournament) return <div className="mx-auto max-w-2xl px-4 py-8"><p className="text-sm text-muted-foreground">Loading&hellip;</p></div>
  // A cancelled event takes no entries and no money, so there is nothing to choose or pay here.
  if (isCancelled(tournament.cancelled_at)) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 px-4 py-8">
        <h1 className="text-2xl font-semibold text-ink">Register your household for {tournament.name}</h1>
        <p className="text-base font-semibold text-ink">{CANCELLED_NOTICE}</p>
        <Link className="inline-flex min-h-11 items-center text-sm underline" to={`/tournaments/${id}`}>Back to the event</Link>
      </div>
    )
  }

  const sections = tournament.sections.map((s) => ({ name: s.name, priceCents: dollarsToCents(priceShownSection(s, tournament, nowMs).amount) }))
  // A student's own price is for an account with no children: a parent buys it for a child.
  const asStudent = joining && student && children.length === 0
  const cart = previewHousehold(tournament, members, choices, nowMs, { senior, student: asStudent, forceAll })
  const childScholastic = !isRefusal(cart) && cart.plan.purchases.some((p) => p.tier === 'scholastic' && p.playerIds.some((pid) => pid !== member.id))
  const needsTick = joining && childScholastic && !childrenConfirmed
  const payerNeeds = needsMembershipAtCheckout(
    { membership_status: member.membership_status, membership_expiry: member.membership_expiry },
    { club_id: tournament.club_id, requires_lca_membership: tournament.requires_lca_membership, date: tournament.date },
    { forceAll },
  )
  const sectionOf = (name: string) => tournament.sections.find((s) => s.name === name)
  const person = (memberId: string) => (memberId === member.id
    ? { name: member.full_name, uscfId: member.uscf_id ?? null, rating: member.uscf_rating ?? null }
    : (({ full_name, uscf_id, uscf_rating }: ApiChild) => ({ name: full_name, uscfId: uscf_id, rating: uscf_rating }))(children.find((c) => c.id === memberId)!))
  /** What stops one chosen player, in words; the grade box is asked for beside it. The server checks all of this again. */
  const stopOf = (memberId: string, choice: PreviewChoice): string | null => {
    const who = person(memberId)
    const section = sectionOf(choice.section)
    if (!section) return null
    if (tournament.is_rated !== 0 && !who.uscfId) return `This is a rated event, so ${who.name} needs a US Chess ID. Add it in My LCA first.`
    const rules = effectiveRules(section)
    return eligibilityProblem(section, { rating: who.rating, gradeRange: needsGrade(rules) ? { min: rules.gradeMin ?? 0, max: rules.gradeMax ?? 12 } : null })
  }
  const gradeOpen = (choice: PreviewChoice): boolean => {
    const section = sectionOf(choice.section)
    const ticks = choice.ticks ?? NO_TICKS
    return !!section && ((needsGrade(effectiveRules(section)) && !ticks.section) || confirmedRange(section, ticks) === 'conflict')
  }
  const gradeOf = (choice: PreviewChoice): string | null => {
    const range = confirmedRange(sectionOf(choice.section), choice.ticks ?? NO_TICKS)
    return range === 'conflict' ? null : range
  }
  const chosen = members.flatMap((m) => (choices[m.id]?.selected ? [{ id: m.id, choice: choices[m.id]! }] : []))
  const gradeMissing = chosen.some((c) => gradeOpen(c.choice))
  const blocked = gradeMissing || chosen.some((c) => stopOf(c.id, c.choice) !== null)
  const ready = !isRefusal(cart)
  const payerPicked = !!choices[member.id]?.selected
  const choose = (memberId: string, choice: PreviewChoice) => {
    keyRef.current = newKey()
    refreshNow()
    const next = { ...choices, [memberId]: { ...choice, section: choice.section || defaultSection } }
    setChoices(next)
    if (joining) keepJoinChoices(id, Object.fromEntries(Object.entries(next).flatMap(([who, c]) => (c ? [[who === member?.id ? 'self' : who, c]] : []))))
  }

  async function pay() {
    if (!ready || blocked || needsTick) return
    setBusy(true)
    setError(null)
    try {
      const players = members.filter((m) => choices[m.id]?.selected).map((m) => ({
        memberId: m.isPayer ? undefined : m.id,
        section: choices[m.id]!.section,
        byeRounds: choices[m.id]!.byes ?? [],
        gradeRange: gradeOf(choices[m.id]!),
        senior: m.isPayer ? senior : undefined,
        student: m.isPayer && asStudent ? true : undefined,
      }))
      const answer = await startHouseholdCheckout({ tournamentId: id, idempotencyKey: keyRef.current, players, childrenConfirmed: joining && childrenConfirmed ? true : undefined })
      if (answer.paymentUrl) window.location.assign(answer.paymentUrl)
      else navigate(`/tournaments/${id}/register?order=${encodeURIComponent(answer.orderId)}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-semibold text-ink">{joining && children.length === 0 ? 'Register' : 'Register your household'} for {tournament.name}</h1>
      {joining && (
        <p className="text-sm text-ink">A player without a current LCA membership gets one added below. You pay once, for the membership and the entry.</p>
      )}
      {openOrderId && (
        <div className="rounded-lg border border-lca-gold/40 bg-lca-gold/10 p-3 text-sm text-ink">
          <p>You began an order for this event and have not paid for it yet. Its players are held for now.</p>
          <Link className="inline-flex min-h-11 items-center font-medium underline" to={`/tournaments/${id}/register?order=${encodeURIComponent(openOrderId)}`}>Pay for it or cancel it</Link>
        </div>
      )}
      <HouseholdPicker members={pickerMembers} sections={sections} choices={choices} onChange={choose}
        extra={(m, choice) => {
          const stop = stopOf(m.id, choice)
          const name = person(m.id).name
          return (
            <div className="mt-3 space-y-3">
              <GradeConfirm section={sectionOf(choice.section)} ticks={choice.ticks ?? NO_TICKS} who={m.id === member.id ? null : name}
                onChange={(ticks) => choose(m.id, { ...choice, ticks })} />
              {stop && <p role="alert" className="text-sm text-destructive">{stop}</p>}
              <ByeRoundsPicker name={name} rounds={tournament.rounds} value={choice.byes ?? []} onChange={(byes) => choose(m.id, { ...choice, byes })} />
            </div>
          )
        }} />
      {payerPicked && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-6 shrink-0 accent-ink" checked={senior} onChange={(e) => { keyRef.current = newKey(); setSenior(e.target.checked); if (e.target.checked) setStudent(false) }} />
          I am 65 or older (a Senior membership is ${MEMBERSHIP_TIER_PRICES.senior})
        </label>
      )}
      {joining && payerPicked && payerNeeds && children.length === 0 && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-6 shrink-0 accent-ink" checked={student} onChange={(e) => { keyRef.current = newKey(); setStudent(e.target.checked); if (e.target.checked) setSenior(false) }} />
          <span>Scholastic membership (${MEMBERSHIP_TIER_PRICES.scholastic}). {PRICE_FOR.scholastic} {TICK_SELF}</span>
        </label>
      )}
      {ready && <HouseholdSummary cart={cart} />}
      {joining && childScholastic && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-6 shrink-0 accent-ink" checked={childrenConfirmed} onChange={(e) => { keyRef.current = newKey(); setChildrenConfirmed(e.target.checked) }} />
          <span>Scholastic membership. {PRICE_FOR.scholastic} {TICK_CHILD}</span>
        </label>
      )}
      {!ready && Object.values(choices).some((c) => c?.selected) && <p role="alert" className="text-sm text-destructive">{cart.message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button variant="gold" className="min-h-11 w-full" disabled={!ready || blocked || needsTick || busy} onClick={() => void pay()}>
        {ready && gradeMissing ? 'Confirm the grades above' : ready ? (cart.totalCents > 0 ? `Pay ${formatCents(cart.totalCents)}` : 'Register') : 'Choose who is playing'}
      </Button>
    </div>
  )
}
