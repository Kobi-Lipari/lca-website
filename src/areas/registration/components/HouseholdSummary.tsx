// src/areas/registration/components/HouseholdSummary.tsx
//
// "Check your answers": one line per player and per membership at the price paid, one total. The price shown is the
// price paid: there is no card fee line. Says in a sentence what Family covers when the plan is Family, and what a
// fourth child adds. The server prices the order again when it is made.
import { formatCents, type CartResult } from '@domain/registration/householdCart'
import { familySavingsCents } from '../householdPreview'

export function HouseholdSummary({ cart }: { cart: CartResult }) {
  const savings = familySavingsCents(cart)
  const family = cart.plan.purchases.find((p) => p.tier === 'family')
  const extra = cart.plan.purchases.find((p) => p.tier === 'scholastic' && family)
  return (
    <section aria-labelledby="household-summary-title" className="rounded-lg border p-4">
      <h2 id="household-summary-title" className="text-base font-semibold text-ink">Check your answers</h2>
      <ul className="mt-3 divide-y text-sm">
        {cart.lines.filter((l) => l.kind !== 'adjustment' || l.amountCents !== 0).map((l, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 py-2">
            <span className={l.kind === 'adjustment' ? 'pl-4 text-muted-foreground' : undefined}>{l.label}</span>
            <span className="tabular-nums">{l.kind === 'family_covered' ? 'Included' : formatCents(l.amountCents)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-baseline justify-between gap-4 border-t pt-3 text-base font-semibold text-ink">
        <span>Total</span>
        <span className="tabular-nums" data-testid="household-total">{formatCents(cart.totalCents)}</span>
      </p>
      {family && (
        <p className="mt-3 text-sm text-muted-foreground">
          A Family membership covers you and up to 3 children for {formatCents(family.amountCents)} a year
          {savings > 0 ? `, which saves ${formatCents(savings)} here` : ''}.
          {extra ? ` Each child after the third adds a Scholastic membership at ${formatCents(extra.amountCents / extra.playerIds.length)}.` : ''}
        </p>
      )}
    </section>
  )
}
