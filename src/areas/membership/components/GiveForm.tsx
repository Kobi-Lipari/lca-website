// src/areas/membership/components/GiveForm.tsx
//
// The one form on /give: an amount as one radio group (the quick amounts and
// Other), and one gold button. No name, email or address is asked; Stripe's
// checkout asks for the email and the card. Rules are in
// domain/membership/give.ts. The gift is made through the donation checkout
// the Donate dialog already uses, with returnTo 'give' so Stripe sends the
// donor back to the Give pages.
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { createDonationCheckout } from '@/lib/api'
import { ACTION_SIZE } from '@/lib/brand'
import { cn } from '@/lib/utils'
import {
  GIVE_AMOUNTS,
  GIVE_DEFAULT_AMOUNT,
  GIVE_MIN_WORDS,
  checkOtherAmount,
  giveButtonLabel,
  otherAmountProblem,
} from '@domain/membership/give'

const OTHER = 'other'

export interface GiveFormProps {
  /** The amount to start on, kept after a cancelled checkout. */
  initialAmount?: number
  /** Where the donor is sent; the same tab, unless a test hands in its own. */
  handOff?: (url: string) => void
}

function sameTab(url: string) {
  window.location.assign(url)
}

export function GiveForm({ initialAmount = GIVE_DEFAULT_AMOUNT, handOff = sameTab }: GiveFormProps) {
  const groupId = useId()
  const otherId = useId()
  const problemId = useId()
  const quick = (GIVE_AMOUNTS as readonly number[]).includes(initialAmount)
  const [choice, setChoice] = useState<string>(quick ? String(initialAmount) : OTHER)
  const [other, setOther] = useState(quick ? '' : String(initialAmount))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const otherCheck = checkOtherAmount(other)
  const amount = choice === OTHER ? (otherCheck.ok ? otherCheck.amount : null) : Number(choice)
  const problem = choice === OTHER ? otherAmountProblem(otherCheck) : null

  // Coming back to this page with the browser's Back button from Stripe can restore it from memory with the button still waiting.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false)
    }
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (amount === null || loading) return
    setLoading(true)
    setError(null)
    try {
      const checkout = await createDonationCheckout(amount, { returnTo: 'give' })
      handOff(checkout.paymentUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the payment. Please try again.')
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border bg-card p-5 sm:p-6" noValidate>
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-ink">Amount</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {GIVE_AMOUNTS.map((value) => (
            <label
              key={value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-semibold text-ink has-[:checked]:border-lca-gold has-[:checked]:ring-2 has-[:checked]:ring-lca-gold/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              )}
            >
              <input
                type="radio"
                name={groupId}
                value={value}
                className="sr-only"
                checked={choice === String(value)}
                onChange={() => setChoice(String(value))}
              />
              ${value}
            </label>
          ))}
          <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-semibold text-ink has-[:checked]:border-lca-gold has-[:checked]:ring-2 has-[:checked]:ring-lca-gold/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
            <input
              type="radio"
              name={groupId}
              value={OTHER}
              className="sr-only"
              checked={choice === OTHER}
              onChange={() => setChoice(OTHER)}
            />
            Other
          </label>
        </div>
      </fieldset>

      {/* The Other box and its line are always in the layout, so choosing Other moves nothing; the region is polite, so a problem with the amount is read out. */}
      <div className="mt-4 min-h-[5.5rem]" aria-live="polite">
        {choice === OTHER && (
          <>
            <label htmlFor={otherId} className="text-sm font-semibold text-ink">Other amount, in dollars</label>
            <input
              id={otherId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={other}
              onChange={(e) => setOther(e.target.value)}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problemId}
              className="mt-1 block h-11 w-full rounded-md border bg-background px-3 text-base text-ink"
            />
            <p id={problemId} className="mt-1 text-sm text-muted-foreground">{problem ?? GIVE_MIN_WORDS}</p>
          </>
        )}
      </div>

      <Button
        type="submit"
        disabled={amount === null || loading}
        className={cn('mt-2 w-full bg-lca-gold text-brand-navy hover:bg-lca-gold/90', ACTION_SIZE)}
      >
        {loading ? 'Starting checkout…' : amount === null ? 'Continue to Stripe' : giveButtonLabel(amount)}
      </Button>
      <p role="alert" className="mt-2 min-h-5 text-sm text-destructive">{error}</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Stripe&rsquo;s checkout asks for your email and card. LCA never sees or stores your card number. Stripe emails
        you a receipt.
      </p>
    </form>
  )
}
