// src/areas/households/components/ChildScholasticBuy.tsx
//
// "Buy Scholastic membership" for one child, wherever a parent sees the child: the family card on My LCA, the child's
// own page and the signed-in join path. It draws nothing for a child who holds a membership of another kind, such as
// cover under a Family membership. The parent ticks that the child is eligible, then goes to the payment page; the
// server checks the child is theirs and sets the price.
import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { createMembershipCheckout } from '@/lib/api'
import { cn } from '@/lib/utils'
import { canBuyChildScholastic } from '@domain/membership/childScholastic'
import { PRICE_FOR, TICK_CHILD } from '@domain/membership/priceFor'
import { hasActiveMembershipOn } from '@domain/membership/requirement'
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'
import { scanDay } from '@domain/scanner/scanDay'

export interface ScholasticChild {
  id: string
  full_name: string
  membership_status: string | null
  membership_expiry: string | null
  membership_type: string | null
}

export function ChildScholasticBuy({ child, className }: { child: ScholasticChild; className?: string }) {
  const [open, setOpen] = useState(false)
  const [ticked, setTicked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = useId()
  const today = scanDay()
  if (!canBuyChildScholastic(child, today)) return null
  const renewing = hasActiveMembershipOn(child, today)
  const price = MEMBERSHIP_TIER_PRICES.scholastic
  const start = `${renewing ? 'Renew' : 'Buy'} Scholastic membership, $${price}`

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ticked) {
      setError('Tick the box to say your child is eligible.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      const { paymentUrl } = await createMembershipCheckout('scholastic', { childId: child.id, confirmed: true })
      window.location.assign(paymentUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The payment could not start. Please try again.')
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className={className}>
        <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" aria-label={`${start} for ${child.full_name}`} onClick={() => setOpen(true)}>
          {start}
        </Button>
      </div>
    )
  }
  return (
    <form onSubmit={submit} noValidate className={cn('rounded-lg border bg-muted/20 p-3', className)}>
      <p className="text-sm text-ink">
        Scholastic membership for {child.full_name}: ${price} for one year.
        {renewing ? ' Renewing adds a year on top of the time left.' : ''}
      </p>
      <label htmlFor={id} className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink">
        <input id={id} type="checkbox" checked={ticked} onChange={(e) => { setTicked(e.target.checked); setError(null) }} className="size-6 shrink-0 accent-ink" />
        <span>
          <span className="block text-sm font-normal">{PRICE_FOR.scholastic}</span>{' '}
          <span className="block">{TICK_CHILD}</span>
        </span>
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" variant="gold" className="min-h-11" disabled={busy}>
          {busy ? 'Starting payment…' : `Continue to payment, $${price}`}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => { setOpen(false); setError(null) }}>Cancel</Button>
      </div>
    </form>
  )
}
