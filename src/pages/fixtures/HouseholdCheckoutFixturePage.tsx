// src/pages/fixtures/HouseholdCheckoutFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage
// (src/pages/fixtures/ScopeFixturePage.tsx) draws it at /__fixtures/household-checkout and /__fixtures/household-order.
// The first draws the household checkout's picker and "Check your answers" from made-up data (a guardian and four
// children, Family covering three and a Scholastic membership for the fourth); the second draws an order held for
// review. Nothing here asks the server for anything. Every name is made up.
import { useState } from 'react'
import { HeldOrdersList } from '@/areas/registration/components/HeldOrdersList'
import { HouseholdOrderStatus, HouseholdPicker, HouseholdSummary, previewHousehold, type PreviewChoice, type PreviewMember } from '@/areas/registration'
import type { ApiHeldHouseholdOrder, ApiHouseholdOrder } from '@/areas/registration/api'

const MEMBERS: PreviewMember[] = [
  { id: 'g', name: 'Fixture Parent', isPayer: true, membershipStatus: 'none', membershipExpiry: null, membershipType: null, createdAt: '' },
  ...[1, 2, 3, 4].map((n) => ({ id: `c${n}`, name: `Fixture Child ${n}`, isPayer: false, membershipStatus: 'none', membershipExpiry: null, membershipType: null, createdAt: `2025-01-0${n} 10:00:00` })),
]

const TOURNAMENT = {
  date: '2027-03-06',
  club_id: null,
  requires_lca_membership: null,
  entry_fee: 30,
  early_deadline: null,
  early_discount: null,
  late_after: null,
  late_fee: null,
  sections: [
    { name: 'Open', fees: { regular: 30, early: null, late: null } },
    { name: 'Under 1200', fees: { regular: 20, early: null, late: null } },
    { name: 'Free play', fees: { regular: 0, early: null, late: null } },
  ],
}

const REVIEW_ORDER: ApiHouseholdOrder = {
  orderId: 'fixture-order',
  status: 'review',
  totalCents: 14500,
  paymentUrl: null,
  message: 'Your payment is being checked by LCA. Nothing has been confirmed yet, and you do not need to pay again.',
  lines: [
    { kind: 'entry', memberId: 'g', label: 'Fixture Parent: Fixture Open (Open)', amountCents: 3000 },
    { kind: 'membership', memberId: 'g', label: 'LCA Family Membership (1 year)', amountCents: 2500 },
    { kind: 'family_covered', memberId: 'c1', label: 'Fixture Child 1: covered by your Family membership', amountCents: 0 },
  ],
}

const HELD: ApiHeldHouseholdOrder[] = [{
  orderId: 'ord-fixture-1',
  reason: 'An entry was withdrawn before the payment arrived.',
  totalCents: 14500,
  createdAt: '2027-01-02 10:00:00',
  payerName: 'Fixture Parent',
  stripeSessionId: 'cs_test_fixture_session_0001',
  stripePaymentIntent: 'pi_fixture_0001',
  entries: [{ kind: 'entry', label: 'Fixture Parent: Fixture Open (Open)', amountCents: 3000 }, { kind: 'membership', label: 'LCA Family Membership (1 year)', amountCents: 2500 }],
  refundsNeeded: [{ label: 'Refund needed: Fixture Child 1: Fixture Open (Open)', amountCents: 3000 }],
  canSettle: false,
  canRelease: true,
}, { orderId: 'ord-fixture-2', reason: 'Charged 100 cents; the order is 5500 cents.', totalCents: 5500, createdAt: '2027-01-03 09:00:00', payerName: 'Fixture Guardian', stripeSessionId: 'cs_test_fixture_session_0002', stripePaymentIntent: null, entries: [{ kind: 'entry', label: 'Fixture Guardian: Fixture Open (Open)', amountCents: 3000 }], refundsNeeded: [], canSettle: true, canRelease: true }]

export function HouseholdCheckoutFixture({ order, held = false }: { order: boolean; held?: boolean }) {
  const [choices, setChoices] = useState<Record<string, PreviewChoice | undefined>>({
    g: { selected: true, section: 'Open' },
    c1: { selected: true, section: 'Under 1200' },
    c2: { selected: true, section: 'Under 1200' },
    c3: { selected: true, section: 'Free play' },
    c4: { selected: true, section: 'Free play' },
  })
  if (held) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-semibold text-ink">Household orders held for review</h1>
        <HeldOrdersList orders={HELD} onSettle={() => undefined} onRelease={() => undefined} />
      </div>
    )
  }
  if (order) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-semibold text-ink">Your order</h1>
        <HouseholdOrderStatus order={REVIEW_ORDER} onRefresh={() => undefined} />
      </div>
    )
  }
  const cart = previewHousehold(TOURNAMENT, MEMBERS, choices, Date.UTC(2027, 0, 1))
  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-semibold text-ink">Register your household for Fixture Open</h1>
      <HouseholdPicker
        members={MEMBERS.map((m) => ({ id: m.id, name: m.isPayer ? `${m.name} (me)` : m.name }))}
        sections={TOURNAMENT.sections.map((s) => ({ name: s.name, priceCents: Math.round(s.fees.regular * 100) }))}
        choices={choices}
        onChange={(id, choice) => setChoices((prev) => ({ ...prev, [id]: choice }))}
      />
      {'lines' in cart && <HouseholdSummary cart={cart} />}
      <button type="button" className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
        {'totalCents' in cart ? 'Pay' : 'Choose who is playing'}
      </button>
    </div>
  )
}
