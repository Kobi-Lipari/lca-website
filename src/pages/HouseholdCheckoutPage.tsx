// src/pages/HouseholdCheckoutPage.tsx
//
// /tournaments/:id/register: the household checkout (WS06, householdCheckout). Pick who is playing, check one
// price, pay once. With ?order=<id> it shows where that order stands. The route is registered only while
// householdCheckout is on (src/App.tsx), so with it off the address is as it was.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { useNow } from '@/hooks/useNow'
import { usePageTitle } from '@/hooks/usePageTitle'
import { getMyChildren, getTournament, type ApiChild, type ApiTournamentDetail } from '@/lib/api'
import {
  HouseholdOrderStatus, HouseholdPicker, HouseholdSummary, previewHousehold,
  type PickerMember, type PreviewChoice, type PreviewMember,
} from '@/areas/registration'
import {
  cancelHouseholdOrder, getHouseholdCheckoutInfo, getHouseholdOrder, startHouseholdCheckout, type ApiHouseholdOrder,
} from '@/areas/registration/api'
import { dollarsToCents, formatCents, isRefusal } from '@domain/registration/householdCart'
import { priceShownSection } from '@/lib/pricing'

/** A new key for each distinct set of choices: the same choices pressed twice are one order, changed choices a new one. */
function newKey(): string {
  return `k${crypto.randomUUID().replace(/-/g, '')}`
}

export function HouseholdCheckoutPage() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { member } = useAuth()
  const orderId = search.get('order')
  usePageTitle('Register your household')
  const [nowMs, refreshNow] = useNow()
  const [tournament, setTournament] = useState<ApiTournamentDetail | null>(null)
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

  useEffect(() => {
    let cancelled = false
    Promise.all([getTournament(id), getMyChildren(id), getHouseholdCheckoutInfo().catch(() => ({ membershipRequiredForAll: false }))])
      .then(([t, kids, info]) => { if (!cancelled) { setTournament(t.tournament); setChildren(kids); setForceAll(info.membershipRequiredForAll) } })
      .catch(() => { if (!cancelled) setLoadFailed(true) })
    return () => { cancelled = true }
  }, [id])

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
  const members: PreviewMember[] = useMemo(() => {
    if (!member) return []
    return [
      { id: member.id, name: member.full_name, isPayer: true, membershipStatus: member.membership_status, membershipExpiry: member.membership_expiry, membershipType: member.membership_type ?? null, createdAt: '' },
      ...children.map((c) => ({ id: c.id, name: c.full_name, isPayer: false, membershipStatus: c.membership_status, membershipExpiry: c.membership_expiry, membershipType: c.membership_type, createdAt: c.created_at })),
    ]
  }, [member, children])

  const pickerMembers: PickerMember[] = members.map((m) => {
    const entry = m.isPayer ? null : children.find((c) => c.id === m.id)?.registration
    return { id: m.id, name: m.isPayer ? `${m.name} (me)` : m.name, locked: entry && !entry.withdrawn_at ? `Already registered for ${entry.section}` : null }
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
        <p className="text-sm"><Link className="inline-flex min-h-11 items-center underline" to={`/tournaments/${id}`}>Back to the event</Link></p>
      </div>
    )
  }

  if (loadFailed) {
    return <div className="mx-auto max-w-2xl px-4 py-8"><h1 className="text-2xl font-semibold text-ink">Register your household</h1><p role="alert" className="mt-3 text-sm text-destructive">This event could not be loaded. Reload the page to try again.</p></div>
  }
  if (!member) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-semibold text-ink">Register your household</h1>
        <p className="mt-3 text-sm text-muted-foreground">Sign in to choose who is playing and pay once for everyone.</p>
        <Link className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" to={`/login?redirect=${encodeURIComponent(`/tournaments/${id}/register`)}`}>Sign in</Link>
      </div>
    )
  }
  if (!tournament) return <div className="mx-auto max-w-2xl px-4 py-8"><p className="text-sm text-muted-foreground">Loading&hellip;</p></div>

  const sections = tournament.sections.map((s) => ({ name: s.name, priceCents: dollarsToCents(priceShownSection(s, tournament, nowMs).amount) }))
  const cart = previewHousehold(tournament, members, choices, nowMs, { senior, forceAll })
  const ready = !isRefusal(cart)
  const payerPicked = !!choices[member.id]?.selected
  const choose = (memberId: string, choice: PreviewChoice) => {
    keyRef.current = newKey()
    refreshNow()
    setChoices((prev) => ({ ...prev, [memberId]: { ...choice, section: choice.section || defaultSection } }))
  }

  async function pay() {
    if (!ready) return
    setBusy(true)
    setError(null)
    try {
      const players = members.filter((m) => choices[m.id]?.selected).map((m) => ({
        memberId: m.isPayer ? undefined : m.id,
        section: choices[m.id]!.section,
        senior: m.isPayer ? senior : undefined,
      }))
      const answer = await startHouseholdCheckout({ tournamentId: id, idempotencyKey: keyRef.current, players })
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
      <h1 className="text-2xl font-semibold text-ink">Register your household for {tournament.name}</h1>
      <HouseholdPicker members={pickerMembers} sections={sections} choices={choices} onChange={choose} />
      {payerPicked && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-6 accent-ink" checked={senior} onChange={(e) => { keyRef.current = newKey(); setSenior(e.target.checked) }} />
          I am 65 or older (a Senior membership is $10)
        </label>
      )}
      {ready && <HouseholdSummary cart={cart} />}
      {!ready && Object.values(choices).some((c) => c?.selected) && <p role="alert" className="text-sm text-destructive">{cart.message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button variant="gold" className="min-h-11 w-full" disabled={!ready || busy} onClick={() => void pay()}>
        {ready ? (cart.totalCents > 0 ? `Pay ${formatCents(cart.totalCents)}` : 'Register') : 'Choose who is playing'}
      </Button>
    </div>
  )
}
