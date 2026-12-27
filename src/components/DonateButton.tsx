// src/components/DonateButton.tsx
//
// The donation dialog: an amount, then Stripe's checkout for it. The new
// header opens it from the About menu's Donate row, and in its tablet form
// from the drawer's Donate, never from a button in its bar (decision 68),
// until the Give page exists behind newMembership; DonateButton is the
// dialog with its own trigger, as it has always been drawn.
//
// The dialog sends the donor to the checkout in the same tab. It used to
// open the checkout in a new tab once the request came back, and browsers,
// phones above all, block a new tab that is not opened straight from the
// tap; with noopener the call says nothing either way, so the dialog closed
// and nothing happened. The membership and household checkouts hand off the
// same way. Stripe sends the donor back to /donate/success, or to the home
// page if they cancel.
//
// A donor who closes the dialog while the checkout is being asked for has
// changed their mind: when the answer comes, the tab stays where it is and
// the button is theirs again. The same holds if the dialog leaves the page.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Heart, X } from 'lucide-react'
import { Link, useInRouterContext, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { createDonationCheckout } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import {
  DONATE_AMOUNTS,
  DONATE_DEFAULT_AMOUNT,
  DONATE_BUSINESS_LINE,
  DONATE_IMPACT_LINE,
  DONATE_LIMIT_WORDS,
  DONATE_PAYMENT_LINE,
  checkOtherAmount,
  donateOtherProblem,
  giveLabel,
} from '@/components/donateParts'

/** Sends the donor to the payment page in this tab. */
function sameTab(url: string) {
  window.location.assign(url)
}

export interface DonateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A control that opens the dialog, drawn as its own trigger. */
  trigger?: ReactNode
  /**
   * Where the focus goes when the dialog closes, when that is not its
   * trigger: the control that opened it, such as the About menu's button
   * once the menu's Donate row is gone.
   */
  returnFocus?: () => HTMLElement | null
  /** Hands the donor to the payment page; the same tab, unless a test hands in its own. */
  handOff?: (url: string) => void
}

export function DonateDialog({ open, onOpenChange, trigger, returnFocus, handOff = sameTab }: DonateDialogProps) {
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /**
   * Set when the dialog is closed, or leaves the page, so a checkout asked
   * for before then sends the donor nowhere; each press of Continue to
   * payment clears it.
   */
  const dropped = useRef(false)

  // A donor who comes back with the browser's Back button gets the page as
  // they left it, kept by the browser, waiting on the checkout; the button
  // is given back to them then.
  useEffect(() => {
    function onShow(event: PageTransitionEvent) {
      if (event.persisted) setLoading(false)
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  // The dialog leaving the page drops a checkout still on its way.
  useEffect(() => {
    return () => {
      dropped.current = true
    }
  }, [])

  function changeOpen(next: boolean) {
    if (!next) dropped.current = true
    onOpenChange(next)
  }

  async function handleDonate() {
    const parsed = Number(amount)
    if (!amount || isNaN(parsed) || parsed < 1) {
      setError('Please enter an amount of at least $1')
      return
    }
    await startCheckout(parsed)
  }

  /** Asks for the checkout for an amount in dollars and hands the donor to it. */
  async function startCheckout(parsed: number) {
    if (loading) return
    dropped.current = false
    setLoading(true)
    setError(null)
    try {
      const checkout = await createDonationCheckout(parsed)
      // Closed while the checkout was asked for: the donor stays where they
      // are, and the button is theirs again.
      if (dropped.current) {
        setLoading(false)
        return
      }
      // The page leaves for the checkout: the dialog stays as it is, saying
      // "Starting checkout…", until it has gone.
      handOff(checkout.paymentUrl)
    } catch (err) {
      // A failure the donor no longer waits for is not shown when the dialog
      // is opened again.
      if (!dropped.current) setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        className="sm:max-w-sm"
        hideClose
        onCloseAutoFocus={(event) => {
          const to = returnFocus?.()
          if (!to || !to.isConnected) return
          event.preventDefault()
          // Without scrolling, as the dialog's own focus moves are made: the
          // control named is in a bar fixed to the top of the window, and the
          // page's scroll padding would otherwise move the page under it.
          to.focus({ preventScroll: true })
        }}
      >
        <DialogHeader className="pr-9">
          <DialogTitle className="leading-snug">Support the Louisiana Chess Association</DialogTitle>
        </DialogHeader>
        {FEATURES.donatePresets ? (
          <PresetBody loading={loading} error={error} onGive={startCheckout} onLeave={() => changeOpen(false)} />
        ) : (
          <div className="space-y-3 pt-2">
            <p className="text-sm text-muted-foreground">
              Your donation helps fund scholastic programs, tournaments, and chess access across Louisiana.
            </p>
            <div>
              <Label htmlFor="donation-amount" className="text-xs">Amount (USD)</Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                <Input
                  id="donation-amount"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="25"
                  className="pl-6"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              type="button"
              className="w-full bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90"
              disabled={loading}
              onClick={handleDonate}
            >
              {loading ? 'Starting checkout…' : 'Continue to payment'}
            </Button>
          </div>
        )}
        {/* The close button is a 44 pixel square, drawn here, with 8 pixels clear between it and the title, which may wrap; last in the dialog, as the shared one is, so the focus starts on the amounts. */}
        <DialogClose className="absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-md opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
          <X aria-hidden="true" className="size-4" />
          <span className="sr-only">Close</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}

const CHOICE_BOX =
  'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border bg-background px-3 text-sm font-semibold text-ink has-[:checked]:border-lca-gold has-[:checked]:ring-2 has-[:checked]:ring-lca-gold/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring'

/**
 * The dialog's body with amount buttons: one radio group ($25, $50, $100,
 * Other), a box for Other, one line on what a gift pays for, and a button
 * that says the amount. Whole dollars, $1 to $10,000, as the checkout takes.
 */
function PresetBody({ loading, error, onGive, onLeave }: { loading: boolean; error: string | null; onGive: (dollars: number) => void; onLeave: () => void }) {
  const groupName = useId()
  const otherId = useId()
  const helpId = useId()
  const problemId = useId()
  const otherRef = useRef<HTMLInputElement>(null)
  const [choice, setChoice] = useState<string>(String(DONATE_DEFAULT_AMOUNT))
  const [other, setOther] = useState('')
  const [shownProblem, setShownProblem] = useState<string | null>(null)

  const isOther = choice === 'other'
  const check = checkOtherAmount(other)
  const amount = isOther ? (check.ok ? check.amount : null) : Number(choice)

  function choose(next: string) {
    setChoice(next)
    setShownProblem(null)
    if (next === 'other') requestAnimationFrame(() => otherRef.current?.focus())
  }

  function give() {
    if (amount === null) {
      setShownProblem(donateOtherProblem(check))
      otherRef.current?.focus()
      return
    }
    onGive(amount)
  }

  const problem = isOther ? shownProblem : null
  return (
    <form
      className="space-y-4 pt-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        give()
      }}
    >
      <p className="text-sm text-muted-foreground">{DONATE_IMPACT_LINE}</p>
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-ink">Amount</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 min-[360px]:grid-cols-4">
          {DONATE_AMOUNTS.map((value) => (
            <label key={value} className={CHOICE_BOX}>
              <input
                type="radio"
                name={groupName}
                value={value}
                className="sr-only"
                checked={choice === String(value)}
                onChange={() => choose(String(value))}
              />
              ${value}
            </label>
          ))}
          <label className={CHOICE_BOX}>
            <input
              type="radio"
              name={groupName}
              value="other"
              className="sr-only"
              checked={isOther}
              onChange={() => choose('other')}
            />
            Other
          </label>
        </div>
      </fieldset>
      {isOther && (
        <div>
          <Label htmlFor={otherId} className="text-sm font-semibold text-ink">Other amount, in dollars</Label>
          <div className="relative mt-1">
            <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-base text-muted-foreground">$</span>
            <Input
              ref={otherRef}
              id={otherId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={other}
              onChange={(event) => {
                setOther(event.target.value)
                setShownProblem(null)
              }}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? `${helpId} ${problemId}` : helpId}
              className="h-11 pl-7 text-base"
            />
          </div>
          <p id={helpId} className="mt-1 text-sm text-muted-foreground">{DONATE_LIMIT_WORDS}</p>
          {problem && <p id={problemId} role="alert" className="mt-1 text-sm font-medium text-destructive">{problem}</p>}
        </div>
      )}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button
        type="submit"
        className="min-h-11 w-full bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90"
        disabled={loading}
      >
        {loading ? 'Starting checkout…' : amount === null ? 'Donate' : giveLabel(amount)}
      </Button>
      <p className="text-center text-sm text-muted-foreground">{DONATE_PAYMENT_LINE}</p>
      {FEATURES.becomeSponsor && (
        <p className="border-t border-hairline pt-3 text-center text-sm text-muted-foreground">
          {DONATE_BUSINESS_LINE} <SponsorLink onLeave={onLeave} />
        </p>
      )}
    </form>
  )
}

const SPONSOR_LINK_CLASS = 'inline-flex min-h-11 items-center px-1 font-semibold text-ink underline underline-offset-4 hover:no-underline'

/** The link to the Become a sponsor page; a plain link where the dialog is drawn outside a router, as a test may. */
function SponsorLink({ onLeave }: { onLeave: () => void }) {
  const inRouter = useInRouterContext()
  if (!inRouter) return <a href="/sponsor" className={SPONSOR_LINK_CLASS}>Become a sponsor</a>
  return <Link to="/sponsor" className={SPONSOR_LINK_CLASS} onClick={onLeave}>Become a sponsor</Link>
}

/** The query that asks for the dialog, as /?donate=1. */
export const DONATE_QUERY = 'donate'

/**
 * The dialog opened by the address /?donate=1, which /donate and /give go to while the Give page is off (newMembership).
 * Closing it takes the mark off the address, so a reload or the Back button does not bring it up again. It is drawn
 * by src/App.tsx only while the address asks, so the dialog's code is fetched only then.
 */
export function DonateFromAddress() {
  const { search } = useLocation()
  const navigate = useNavigate()
  function close() {
    const next = new URLSearchParams(search)
    next.delete(DONATE_QUERY)
    const rest = next.toString()
    navigate({ pathname: '/', search: rest ? `?${rest}` : '' }, { replace: true })
  }
  return <DonateDialog open onOpenChange={(open) => { if (!open) close() }} />
}

export function DonateButton() {
  const [open, setOpen] = useState(false)
  return (
    <DonateDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button type="button" variant="outline" size="sm" className="min-h-11">
          <Heart className="mr-1.5 size-3.5" />
          Donate
        </Button>
      }
    />
  )
}
