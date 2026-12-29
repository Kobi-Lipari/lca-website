// src/pages/MembershipPage.tsx
import { forgetPlace, keptTier } from '@/components/auth/profileStep'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, CreditCard, Shield, Trophy, Users } from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { createMembershipCheckout, type ApiMember } from '@/lib/api'
import { ACTION_SIZE, TEXT_LINK } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import { formatDate } from '@/lib/format'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { useSiteNote } from '@/lib/siteSettings'
import { DUES_FUND_LINE } from '@/areas/membership/components/WhatYourDuesDo'
import { FAMILY_MEMBERSHIP_CHILDREN } from '@/lib/family'
import { isMembershipTier, MEMBERSHIP_TIER_PRICES, type MembershipTier as TierId } from '@domain/membership/tiers'
import { PRICE_FOR, TICK_SELF } from '@domain/membership/priceFor'
import { pathTo, TIER_FACTS } from '@/areas/membership/joinPath'
import { HouseholdLabel } from '@/areas/membership/components/HouseholdLabel'
import { HOUSEHOLD_CARD, HOUSEHOLD_CHOICE } from '@/areas/membership/components/householdLook'

interface MembershipTier {
  id: string
  name: string
  /** The tier in one word, as the button under a signed-in member's choice says it. */
  short: string
  price: number
  period: string
  description: string
  /**
   * For the two tiers bound to an age, the sentence a signed-in member ticks
   * to say the tier still fits them, before its checkout. A visitor who is
   * signed out never sees it.
   */
  confirmation?: string
}

interface MembershipBenefit {
  icon: typeof Trophy
  title: string
  description: string
}

// One order on the whole site, the home page's: Adult, Scholastic, Senior,
// Family. Family keeps the household look (householdLook.ts).
const tiers: MembershipTier[] = [
  {
    id: 'adult',
    name: 'LCA Adult Membership',
    short: 'Adult',
    price: MEMBERSHIP_TIER_PRICES.adult,
    period: 'per year',
    description: 'For players 18 and up.',
  },
  {
    id: 'scholastic',
    name: 'LCA Scholastic Membership',
    short: 'Scholastic',
    price: MEMBERSHIP_TIER_PRICES.scholastic,
    period: 'per year',
    description: 'For students in kindergarten through grade 12. Same benefits as adult membership at a reduced rate to support youth chess.',
    // Both things a Scholastic member is asked to confirm: under 18, below the
    // Adult card's 18 and up, and still a student, kindergarten through grade 12.
    confirmation: PRICE_FOR.scholastic,
  },
  {
    id: 'senior',
    name: 'LCA Senior Membership',
    short: 'Senior',
    price: MEMBERSHIP_TIER_PRICES.senior,
    period: 'per year',
    description: 'For members 65 and up. Full membership benefits at a reduced rate.',
    confirmation: PRICE_FOR.senior,
  },
  {
    id: 'family',
    name: 'LCA Family Membership',
    short: 'Family',
    price: MEMBERSHIP_TIER_PRICES.family,
    period: 'per year',
    description: `Covers you and up to ${FAMILY_MEMBERSHIP_CHILDREN} children. Add your children on your profile and they are covered automatically.`,
  },
]

const benefits: MembershipBenefit[] = [
  {
    icon: Trophy,
    title: 'LCA tournament entry',
    description:
      'Eligible to enter LCA run tournaments across Louisiana.',
  },
  {
    icon: Users,
    title: 'Member profile',
    description:
      'Your official LCA profile connected with US Chess ID, rating tracking, and tournament history.',
  },
  {
    icon: Shield,
    title: 'Voting rights',
    description:
      'Regular members can vote in LCA board elections and on association bylaws.',
  },
  {
    icon: CreditCard,
    title: 'Online registration',
    description:
      'Register and pay for tournaments online with your member account.',
  },
]

const tierBenefits: Record<string, string[]> = {
  adult: [

  ],
  scholastic: [
  
  ],
  family: [

  ],
  senior: [
 
  ],/*
  test: [

  ],*/
}

const goldButtonClass =
  'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** A button whose words name the choice and its price: they wrap, and it grows, where a larger text size leaves them no room on one line. */
const WRAPPING = 'h-auto! min-h-11 py-2 text-center whitespace-normal'

/**
 * Where each card and the box to tick sit in the choice's grid on a phone,
 * by the tier's place in the list: the cards on the odd places, and the box
 * on the even place straight after the chosen card, so it comes into view
 * under the card the member just tapped. From lg the cards keep the page's
 * order and the box takes the last row. Written out whole so the styles
 * hold each class.
 */
const CARD_ORDER = ['order-1', 'order-3', 'order-5', 'order-7']
const BOX_ORDER = ['order-2', 'order-4', 'order-6', 'order-8']

/**
 * The tier a signed-in member's choice starts on: the one they held last,
 * as asked on Wednesday, November 4, 2026. A member whose record says
 * Adult, Scholastic, Senior or Family starts on that tier, whether the
 * membership is active or has expired, so a family renews as a family. A
 * member with no membership yet, or whose record holds no tier or any other
 * one (a single event membership, say), starts on Adult.
 *
 * A child on a family membership starts on Scholastic: the family
 * membership is the guardian's, and a child cannot hold one. The site writes
 * the same type and status (family, active) on each covered child's record
 * as on the guardian's (syncFamilyCoverage in functions/utils/family.ts), so
 * guardian_id, the guardian's member id on a child's record, is what tells
 * the two apart. Only a record that carries that cover counts, guardian_id
 * set and the type family (isCoveredChild below): a record with a guardian
 * and no family cover, with no membership yet or one of the child's own,
 * follows the rule above, its own tier among the four, else Adult. The line
 * above the choice (choiceNote) asks the same question.
 *
 * Before this (from Tuesday, November 3, 2026) the choice started on Adult
 * for everyone but a guardian with an active Family membership, in case a
 * child had turned 18 since they last joined. The reason for the change: a
 * child may have turned 18, so Scholastic asks for a confirmation rather
 * than being refused as a start. Scholastic and Senior each carry a sentence
 * the member ticks to say the tier still fits them (confirmation in the list
 * above), and the button waits for that tick.
 */
function startingTier(member: ApiMember | null): string {
  if (!member) return 'adult'
  if (isCoveredChild(member)) return 'scholastic'
  const held = member.membership_type
  const hadOne = member.membership_status === 'active' || member.membership_status === 'expired'
  if (hadOne && isMembershipTier(held)) return held
  // Never a member: the membership picked before the email was confirmed, if one was.
  const kept = keptTier(member.email)
  return kept && isMembershipTier(kept) ? kept : 'adult'
}

/** The line shown to someone who came back from the payment page without paying. */
export const LEFT_PAYMENT = 'You left the payment page before paying, so nothing was charged. Your choice is still here when you are ready.'

/** A child a guardian's family membership covers: a guardian on the record, and the family cover on it too. */
function isCoveredChild(member: ApiMember | null): boolean {
  return !!member?.guardian_id && member.membership_type === 'family'
}

/** Scholastic's and Senior's prices, as the line for a start on Adult says them. */
const LOWER_PRICES =
  `Scholastic ($${MEMBERSHIP_TIER_PRICES.scholastic}, for students in kindergarten through grade 12) ` +
  `or Senior ($${MEMBERSHIP_TIER_PRICES.senior}, for 65 and up), so if one of those fits you, choose it below.`

/** The line above a signed-in member's choice when it starts on Adult, every price read from the one price list checkout charges. */
const CHOICE_NOTE =
  `Adult is chosen to start, at $${MEMBERSHIP_TIER_PRICES.adult} a year. ` +
  `That is a little more than ${LOWER_PRICES} ` +
  `Family ($${MEMBERSHIP_TIER_PRICES.family}) covers you and up to ${FAMILY_MEMBERSHIP_CHILDREN} children.`

/**
 * Every tier's price, said after the first sentence of any start but
 * Adult's, so the line names all four whichever tier it starts on, and
 * Family with the children it covers.
 */
const PRICE_LIST_NOTE =
  `Adult is $${MEMBERSHIP_TIER_PRICES.adult} a year; ` +
  `Scholastic is $${MEMBERSHIP_TIER_PRICES.scholastic}, for students in kindergarten through grade 12; ` +
  `Senior is $${MEMBERSHIP_TIER_PRICES.senior}, for 65 and up; ` +
  `Family is $${MEMBERSHIP_TIER_PRICES.family} and covers you and up to ${FAMILY_MEMBERSHIP_CHILDREN} children. ` +
  'If another fits you, choose it below.'

/**
 * The line above a signed-in member's choice, by the tier it starts on, so
 * it never names a tier that is not chosen: Adult's own line, or for
 * Scholastic, Senior and Family why the choice starts there (the membership
 * the member holds while it is active and held last once it is not, or for a
 * child on a family membership, that they are or were one), then every
 * tier's price.
 */
function choiceNote(start: MembershipTier, child: boolean, active: boolean): string {
  if (start.id === 'adult') return CHOICE_NOTE
  const why = child
    ? `${start.short} is chosen to start, at $${start.price} a year, since you ${active ? 'are' : 'were'} a child on a family membership.`
    : `${start.short} is chosen to start, ${active ? 'the membership you hold' : 'the membership you held last'}, at $${start.price} a year.`
  return `${why} ${PRICE_LIST_NOTE}`
}

/** Why the start on Family matters, said under the line to a guardian whose own Family membership is active, and to no one else. */
const FAMILY_REASON = 'Your family membership covers the children on your account. Renewing as another tier ends their cover when your current membership runs out.'

/** A tier's own extras under its price, each with a tick. Every tier's list is empty for now. */
function TierBenefitList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn('mt-6 flex-1 space-y-2', className)}>
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-2 text-sm text-muted-foreground"
        >
          <Check className="mt-0.5 size-4 shrink-0 text-gold-ink" />
          {item}
        </li>
      ))}
    </ul>
  )
}

/**
 * Each card's way in for a visitor who is not signed in, Adult's the one primary (gold) button and the others outlined: the sign-up page,
 * handed this page as where they came from. Sign-up does not read that
 * today; a new account goes on to the dashboard, or to the email to confirm.
 */
function JoinNowLink({ tier, primary }: { tier: string; primary: boolean }) {
  return (
    <Button asChild variant={primary ? 'default' : 'outline'} className={cn('mt-6 w-full', ACTION_SIZE, primary && goldButtonClass)}>
      {/* With joinPath on, the guided path for this tier, which keeps it to the payment. */}
      <Link to={FEATURES.joinPath ? `/join?tier=${tier}` : '/register'} state={{ from: '/membership' }}>
        {/* With newLook off the words stay as test/a11y/baseline.json records them. */}
        {FEATURES.newLook ? 'Join now' : 'Join Now'}
      </Link>
    </Button>
  )
}

/**
 * With membershipChooser on, a visitor who is not signed in sees the four memberships as one group of radio buttons, Adult
 * chosen to start, and one gold button under them that names the choice and its price and opens the first question of the
 * join form for it. On a phone each is a row (name, who it is for, the price at the right); from 640 pixels each is a short
 * card with its full description and price, four side by side from lg, and none carries a button of its own. The words are the
 * cards' own: the join path's facts for who it is for, each tier's description and the one price list.
 */
export function TierChooser() {
  const [chosenId, setChosenId] = useState('adult')
  const chosen = tiers.find((tier) => tier.id === chosenId) ?? tiers[0]
  const joinTo = FEATURES.joinPath ? pathTo('join', 'about', chosen.id as TierId) : '/register'
  return (
    <>
      <fieldset className="mt-6 min-w-0">
        <legend className="sr-only">Choose your membership</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiers.map((tier) => {
            const isChosen = tier.id === chosen.id
            return (
              <label
                key={tier.id}
                data-testid={`tier-${tier.id}`}
                className={cn(
                  'flex min-h-[4.5rem] cursor-pointer items-center gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-col sm:items-stretch sm:gap-0 sm:p-5',
                  tier.id === 'family' && HOUSEHOLD_CHOICE,
                  isChosen ? 'border-lca-gold ring-2 ring-lca-gold/30 dark:border-lca-gold dark:ring-[3px] dark:ring-lca-gold' : 'hover:border-ink/30',
                )}
              >
                <span className="flex shrink-0 items-center gap-3 sm:mb-3">
                  <input
                    type="radio"
                    name="membership-tier"
                    value={tier.id}
                    checked={isChosen}
                    onChange={() => setChosenId(tier.id)}
                    className="size-5 shrink-0 accent-ink"
                  />
                  {tier.id === 'family' && <HouseholdLabel className="ml-auto hidden sm:inline-flex" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold text-ink sm:text-xl">
                    <span className="sm:hidden">{tier.short}</span>
                    <span className="hidden sm:inline">{tier.name}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground sm:mt-2 sm:text-base">
                    <span className="sm:hidden">{TIER_FACTS[tier.id as TierId].who}</span>
                    <span className="hidden sm:inline">{tier.description}</span>
                  </span>
                </span>
                <span className="shrink-0 text-right sm:mt-auto sm:pt-4 sm:text-left">
                  <span className="text-2xl font-bold text-ink sm:text-3xl">${tier.price}</span>{' '}
                  <span className="block text-sm text-muted-foreground sm:inline sm:text-base">a year</span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="mt-6">
        <Button asChild variant="gold" className={cn('w-full sm:w-auto', ACTION_SIZE, WRAPPING, 'text-base')}>
          <Link to={joinTo} state={{ from: '/membership' }}>
            Join as {chosen.short}, ${chosen.price}
          </Link>
        </Button>
        <p className="mt-3 text-base text-ink">About 2 minutes. Have your US Chess ID ready if you have one.</p>
        <p className="text-base text-ink">
          Already a member?{' '}
          <Link to={FEATURES.joinPath ? '/renew' : '/login'} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
            Renew
          </Link>
        </p>
      </div>
    </>
  )
}

/**
 * A signed-in member's join or renewal: the four tiers as one group of radio
 * buttons, chosen to start on the tier the member held last, or on Scholastic
 * for a child a family membership covers (startingTier above), a box to tick
 * when the choice is Scholastic or Senior, and one gold
 * button under them that names the choice and its price and starts the
 * checkout for that tier.
 */
export function TierChoice({ member }: { member: ApiMember | null }) {
  const noteId = useId()
  const reasonId = useId()
  const boxId = useId()
  const waitId = useId()
  // The member's own pick, or a press of the button, wins over the record.
  // Until they do either, the choice follows the record, so a member whose
  // record arrives after the page is drawn still starts where startingTier
  // puts them, and a record that arrives while a checkout is asked for
  // leaves the choice on the tier that checkout is for.
  const [picked, setPicked] = useState<string | null>(null)
  // The tier the member ticked the box for. A change of tier by the member
  // clears it, so a tick never carries over to another tier. A start that
  // moves with the member's record while nothing is picked keeps a tick
  // given for that same tier, which only a record arriving late can do.
  const [tickedFor, setTickedFor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Back from the payment page without paying (the address the server gives the payment page for Back): the
  // membership that checkout was for is the start, so the person need not find it again, and a line says nothing was charged.
  const [params] = useSearchParams()
  const leftPayment = params.get('payment') === 'cancelled'
  const leftTier = leftPayment ? params.get('tier') : null
  const recordStart = tiers.find((tier) => tier.id === startingTier(member)) ?? tiers[0]
  const start = tiers.find((tier) => tier.id === leftTier) ?? recordStart
  const chosen = tiers.find((tier) => tier.id === picked) ?? start
  const leftRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    // The choice is far down a long page: bring it into view with its line.
    if (leftPayment) leftRef.current?.scrollIntoView?.({ block: 'center' })
  }, [leftPayment])
  // Coming back with the browser's Back button can restore the page from memory with the button still waiting.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false)
    }
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])
  // Only a guardian whose own Family membership is active is told why the
  // start on Family matters. An expired one starts on Family too, with no
  // cover running that another tier could end.
  const coversChildren =
    member?.membership_type === 'family' && member.membership_status === 'active' && !member.guardian_id
  const ticked = tickedFor === chosen.id
  // Scholastic and Senior wait for the tick; Adult and Family ask none.
  const ready = !chosen.confirmation || ticked
  const status = member?.membership_status
  // No membership yet is a first join, any other status a renewal. While the
  // member's record is still on its way the status is not known, so the
  // button says both, as every tier's button did before.
  const verb = status === 'none' ? 'Join' : status ? 'Renew' : 'Join or renew'

  function choose(id: string) {
    setPicked(id)
    setTickedFor(null)
  }

  async function handleCheckout() {
    // The button is disabled until the box is ticked. This holds the same
    // rule for a press that reaches here all the same, so no Scholastic or
    // Senior checkout is asked for unticked.
    if (!ready) {
      // The box that is waiting takes the focus and comes into view.
      const box = document.getElementById(boxId)
      box?.focus()
      box?.scrollIntoView?.({ block: 'center' })
      return
    }
    setPicked(chosen.id)
    setLoading(true)
    setError(null)
    try {
      // A price that depends on who is buying goes with the tick (ready above holds it ticked).
      const checkout = await (chosen.confirmation ? createMembershipCheckout(chosen.id, { confirmed: true }) : createMembershipCheckout(chosen.id))
      sessionStorage.setItem('lca_pending_payment_id', checkout.paymentId)
      forgetPlace()
      // Same tab, on purpose. This used to open Stripe in a new tab after
      // the request came back, and browsers, phones above all, block a new
      // tab that is not opened straight from the tap. The button then went
      // quiet, nothing opened, and the member was left with a payment that
      // never started. Stripe sends the member back here when it is done.
      window.location.assign(checkout.paymentUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed')
      // Only a failure gives the button back: after a success the browser is on its way to the payment page, and a
      // second press would make a second checkout and close the first.
      setLoading(false)
    }
  }

  return (
    <>
      {leftPayment && (
        <p ref={leftRef} role="status" className="mt-6 scroll-mt-24 rounded-lg border border-lca-gold/40 bg-lca-gold/10 p-4 text-base text-ink">
          {LEFT_PAYMENT}
        </p>
      )}
      {/* The choice, and the box with it, hold while its checkout is asked for, so the payment is for the tier the button named. */}
      <fieldset
        className="mt-6 min-w-0"
        disabled={loading}
        aria-describedby={coversChildren ? `${noteId} ${reasonId}` : noteId}
      >
        <legend className="text-lg font-semibold text-ink">Choose your membership</legend>
        <p id={noteId} className="mt-2 max-w-3xl text-base text-ink">
          {start === recordStart
            ? choiceNote(recordStart, isCoveredChild(member), member?.membership_status === 'active')
            : `${start.short} is chosen, the membership you were about to pay for, at $${start.price} a year. ${PRICE_LIST_NOTE}`}
        </p>
        {coversChildren && (
          <p id={reasonId} className="mt-2 max-w-3xl text-base text-ink">
            {FAMILY_REASON}
          </p>
        )}
        {/* One column on a phone, four in a row from lg. The box sits in the same grid: on a phone it is drawn straight under the chosen card (ORDER below), so it is in view where the member just tapped; from lg it takes a row of its own under the four. */}
        {/* From lg each card shares the grid's rows (subgrid), so the names, words and prices line up across the four (decision 119). */}
        <div className="mt-6 grid gap-4 lg:grid-cols-4 lg:gap-y-0">
          {tiers.map((tier, index) => {
            const isChosen = tier.id === chosen.id
            const items = tierBenefits[tier.id]
            return (
              <div
                key={tier.id}
                className={cn(
                  'flex min-w-0 flex-col rounded-xl border bg-card shadow-sm lg:order-none lg:row-span-5 lg:grid lg:grid-rows-subgrid',
                  CARD_ORDER[index],
                  tier.id === 'family' && HOUSEHOLD_CHOICE,
                  isChosen ? 'border-lca-gold ring-2 ring-lca-gold/30 dark:border-lca-gold dark:ring-[3px] dark:ring-lca-gold' : 'hover:border-ink/30',
                )}
              >
                {/* The whole card is the radio's label. The spaces between its parts keep the radio's spoken name in words, as the card reads. */}
                <label className="flex flex-1 cursor-pointer flex-col p-5 sm:p-6 lg:row-span-4 lg:grid lg:grid-rows-subgrid">
                  <span className="mb-3 flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
                    <input
                      type="radio"
                      name="membership-tier"
                      value={tier.id}
                      checked={isChosen}
                      onChange={() => choose(tier.id)}
                      className="size-5 shrink-0 accent-ink"
                    />
                    {/* The word is for the eye, beside the gold ring; a screen reader hears the radio's own checked state. */}
                    {isChosen && (
                      <span aria-hidden="true" className="rounded-full bg-lca-gold/20 px-3 py-1 text-sm font-medium text-ink">
                        Selected
                      </span>
                    )}
                    {/* For the eye, like Selected; the card's own words say whom Family covers. */}
                    {tier.id === 'family' && <HouseholdLabel className="ml-auto" aria-hidden />}
                  </span>{' '}
                  <span className="text-xl font-bold text-ink">{tier.name}</span>{' '}
                  <span className="mt-2 text-base text-muted-foreground">{tier.description}</span>{' '}
                  <span className="mt-4">
                    <span className="text-3xl font-bold text-ink">${tier.price}</span>{' '}
                    <span className="text-base text-muted-foreground">{tier.period}</span>
                  </span>
                </label>
                {items.length > 0 && <TierBenefitList items={items} className="mt-0 flex-none px-6 pb-6" />}
              </div>
            )
          })}
          {/*
            The box to tick, in a panel of its own in the cards' style with the
            chosen card's gold edge, so it is hard to miss. The whole panel is
            the box's label, so a tap anywhere on it toggles the box, and the
            label is tied to the box by htmlFor as well. The box is 24 pixels
            and the panel at least 56 tall. It comes into the page without
            moving the page or taking the focus. The box has no ring or outline
            class of its own, so it takes the focus outline every control
            without one gets, as the radios do: with newLook off, as on the
            live site, the browser's own outline in the base layer's colour
            (outline-ring/50 in src/index.css); with newLook on, the new
            look's ring.
          */}
          {chosen.confirmation && (
            <label
              htmlFor={boxId}
              className={cn(
                'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-lca-gold bg-card px-5 py-4 text-base font-medium text-ink shadow-sm lg:order-last lg:col-span-4 lg:mt-4',
                BOX_ORDER[tiers.indexOf(chosen)],
              )}
            >
              <input
                id={boxId}
                type="checkbox"
                aria-describedby={ticked ? undefined : waitId}
                checked={ticked}
                onChange={(event) => setTickedFor(event.target.checked ? chosen.id : null)}
                className="size-6 shrink-0 accent-ink"
              />
              <span>
                <span className="block text-sm font-normal">{chosen.confirmation}</span>{' '}
                <span className="block">{TICK_SELF}</span>
              </span>
            </label>
          )}
        </div>
      </fieldset>
      <div className="mt-6">
        {error && <p role="alert" className="mb-2 text-base text-destructive">{error}</p>}
        <Button
          type="button"
          className={cn('w-full sm:w-auto', ACTION_SIZE, WRAPPING, 'text-base', goldButtonClass)}
          disabled={loading}
          aria-describedby={ready ? undefined : waitId}
          onClick={handleCheckout}
        >
          {loading ? 'Starting checkout…' : `${verb} as ${chosen.short}, $${chosen.price} a year`}
        </Button>
        {/* Why the button waits, said in words under it, not by its faded look alone. */}
        {!ready && (
          <p id={waitId} className="mt-3 text-base text-ink">
            Tick the box above to continue.
          </p>
        )}
        {status === 'active' && (
          <p className="mt-3 text-base text-ink">
            Renewing now adds a year on top of the time you have left.
          </p>
        )}
      </div>
    </>
  )
}

export function MembershipPage() {
  usePageMeta('membership')
  const { user, member } = useAuth()
  const navigate = useNavigate()
  // The owner's refund and cancellation note (Site settings); drawn under the tiers only when filled.
  const refundNote = useSiteNote('membershipRefundNote')

  return (
    <div>
      <PageHero
        photo="membership"
        title={PAGES.membership.name} trail={pageTrail('membership')}
        subtitle="Join the Louisiana Chess Association and support chess across the state."
      />

      {member && member.membership_status !== 'active' && (
        <section className="border-b bg-muted/40">
          <div className="mx-auto max-w-6xl px-6 py-4 text-sm text-ink">
            {member.membership_status === 'expired' ? (
              <>Your membership has <strong>expired</strong>{member.membership_expiry ? <> (it ran through {formatDate(member.membership_expiry, { year: true })})</> : null}. Renew below to keep your member benefits.</>
            ) : (
              <>No LCA membership on this account yet. Join below, or{' '}
                <Link to="/membership/success" className="font-medium underline">check your last payment</Link> if you already tried.</>
            )}
          </div>
        </section>
      )}

      {member?.membership_status === 'active' && (
        <section className="border-b bg-ok-50">
          <div className="mx-auto max-w-6xl px-6 py-4 text-sm text-ok-900">
            Your membership is <strong>active</strong>
            {member.membership_expiry && (
              <> through {formatDate(member.membership_expiry, { year: true })}</>
            )}
            .{' '}
            <button
              type="button"
              className="-my-3 inline-flex min-h-11 items-center font-medium text-ink underline"
              onClick={() => navigate('/dashboard')}
            >
              View my profile
            </button>
          </div>
        </section>
      )}

      <section className="bg-muted/30">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <h2 className="text-2xl font-bold text-ink">
            Membership tiers
          </h2>
          {user ? (
            <TierChoice member={member} />
          ) : FEATURES.membershipChooser ? (
            <TierChooser />
          ) : (
            /* From lg each card shares the list's rows (subgrid), so the names, words, prices and buttons line up across the four (decision 119). */
            <ul className="mt-8 grid gap-3 lg:grid-cols-4 lg:gap-y-0">
              {tiers.map((tier) => (
                <li
                  key={tier.id}
                  className={cn(
                    'flex flex-col rounded-xl border bg-card p-6 shadow-sm lg:row-span-6 lg:grid lg:grid-rows-subgrid',
                    tier.id === 'family' && HOUSEHOLD_CARD,
                  )}
                >
                  {/* The mark's row is on every card, empty but for Family's, so the rows below it line up. */}
                  <div>
                    {tier.id === 'family' && <HouseholdLabel className="mb-3" />}
                  </div>

                  <h3 className="text-xl font-bold text-ink">{tier.name}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {tier.description}
                  </p>

                  <div className="mt-4">
                    <span className="text-3xl font-bold text-ink">
                      ${tier.price}
                    </span>
                    <span className="ml-1 text-sm text-muted-foreground">
                      {tier.period}
                    </span>
                  </div>

                  <TierBenefitList items={tierBenefits[tier.id]} />

                  <JoinNowLink tier={tier.id} primary={tier.id === 'adult'} />
                </li>
              ))}
            </ul>
          )}
          {refundNote && (
            <p className="mt-6 max-w-3xl whitespace-pre-line text-sm text-ink" data-testid="refund-note">
              <span className="font-semibold">Refunds and cancellation. </span>
              {refundNote}
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-8">
        <h2 className="text-2xl font-bold text-ink">Member benefits</h2>
        <p className="mt-1 text-muted-foreground">
          Every membership tier includes access to the LCA community and
          platform.
        </p>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {benefits.map((benefit) => (
            <li
              key={benefit.title}
              className="flex gap-4 rounded-xl border bg-card p-5 shadow-sm"
            >
              <benefit.icon className="size-6 shrink-0 text-gold-ink" />
              <div>
                <h3 className="font-semibold text-ink">{benefit.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {benefit.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-8">
        <div className="rounded-xl border bg-card p-6 sm:p-8">
          <h2 className="text-xl font-bold text-ink">
            How membership works
          </h2>
          <ol className="mt-4 space-y-4 text-sm text-muted-foreground">
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">
                1
              </span>
              <span>
                Create a free account (or log in) and pick the membership that fits you.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">
                2
              </span>
              <span>
                Pay your annual dues by card. Checkout is handled by Stripe, so your card details go to Stripe and not to LCA. A membership lasts one year, and renewing early adds the year on top of the time you have left.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">
                3
              </span>
              <span>
                Your membership is active as soon as payment goes through, and you'll see it on your profile. If it doesn't show within a few minutes, contact us and we'll sort it out.
              </span>
            </li>
          </ol>

          <p className="mt-6 text-sm text-muted-foreground">
            <span className="font-semibold text-ink">What dues fund. </span>
            {DUES_FUND_LINE}
          </p>

          {/* A signed-in member already has the choice above, so only a visitor who is signed out is asked to log in. */}
          {!user && (
            <p className="mt-6 text-sm text-muted-foreground">
              Already a member?{' '}
              <Link to={FEATURES.joinPath ? '/renew' : '/login'} className={TEXT_LINK}>
                Log in to renew
              </Link>{' '}
              or manage your account.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}

