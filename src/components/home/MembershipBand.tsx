// src/components/home/MembershipBand.tsx
//
// The membership band: the four prices and Join LCA. Its words promise no
// entry discount. It is left out for an active member, and while the
// signed-in person's record loads (decision 119), as today's page does.
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'
import { FAMILY_MEMBERSHIP_CHILDREN } from '@domain/households/family'
import { ACTION_SIZE } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { useAuth } from '@/contexts/auth-context'
import { joinSlotOf } from '@/components/layout/headerParts'
import { BAND_PAD, BAND_WIDTH, CAPS_LABEL, HEADING_FONT } from '@/components/home/bandsStyle'
import { MEMBERSHIP_BENEFITS, navTo } from '@/components/home/bandsData'
import { LIGHTER_H2, lighterOn } from '@/components/home/lighterData'
import { ONCE_WORDS, onceOn } from '@/components/home/homeOnceData'

const TIERS = [
  { name: 'Adult', price: MEMBERSHIP_TIER_PRICES.adult },
  { name: 'Scholastic', price: MEMBERSHIP_TIER_PRICES.scholastic },
  { name: 'Senior', price: MEMBERSHIP_TIER_PRICES.senior },
  { name: 'Family', price: MEMBERSHIP_TIER_PRICES.family },
]

/** The four prices in the order and words of spec 5.9. The prices are the checkout's own list. */
const PRICE_LIST = [
  { name: 'Adult', who: '18 and up', price: MEMBERSHIP_TIER_PRICES.adult },
  { name: 'Scholastic', who: 'Kindergarten through grade 12', price: MEMBERSHIP_TIER_PRICES.scholastic },
  { name: 'Senior', who: '65 and up', price: MEMBERSHIP_TIER_PRICES.senior },
  { name: 'Family', who: `You and up to ${FAMILY_MEMBERSHIP_CHILDREN} children`, price: MEMBERSHIP_TIER_PRICES.family },
]

/** The compact membership band (spec 5.9, homeMembershipV2): six benefits, the ruled price list, Join LCA and Renew. No card, no discounts. */
function CompactMembership() {
  return (
    <section aria-labelledby="membership-heading" className={`border-t border-hairline ${BAND_PAD}`}>
      <div className={`${BAND_WIDTH} grid items-start gap-8 min-[901px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] min-[901px]:gap-12`}>
        <div>
          <p className={CAPS_LABEL}>Membership</p>
          <h2 id="membership-heading" style={HEADING_FONT} className="mb-3.5 mt-1.5 text-[23px] text-ink min-[601px]:text-[28px] min-[901px]:text-[30px]">Join the Louisiana Chess Association</h2>
          <ul className="grid gap-x-[22px] gap-y-2 text-[15px] leading-[1.4] text-ink min-[601px]:grid-cols-2">
            {MEMBERSHIP_BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="font-bold text-gold-ink">✓</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <Link to={navTo('membership')} className="mt-3.5 inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">See everything membership includes →</Link>
        </div>
        <div>
          <div aria-hidden="true" className="border-t-[3px] border-double border-ink" />
          <ul>
            {PRICE_LIST.map((t) => (
              <li key={t.name} className="flex flex-wrap items-baseline gap-x-2.5 border-b border-hairline py-2.5">
                <span className="text-base font-semibold text-ink">{t.name}</span>
                <span className="text-sm text-ink-muted">{t.who}</span>
                <span className="ml-auto shrink-0 whitespace-nowrap text-lg font-bold tabular-nums text-ink">${t.price}<span className="text-sm font-normal text-ink-muted"> /yr</span></span>
              </li>
            ))}
          </ul>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button asChild className={ACTION_SIZE}>
              <Link to={navTo('joinLca')}>Join LCA</Link>
            </Button>
            <span className="text-sm font-medium text-ink-muted">Already a member? <Link to={navTo('renew')} className="inline-flex min-h-11 items-center font-semibold text-gold-ink underline underline-offset-4">Renew</Link></span>
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * The lighter membership band: the four prices, Join LCA and Renew, and one link to everything membership includes. The six
 * benefits live on the Membership page. With homeOnce on it is the navy band below.
 */
function LighterMembership() {
  if (onceOn()) return <NavyMembership />
  return (
    <section aria-labelledby="membership-heading" className={`border-t border-hairline ${BAND_PAD}`}>
      <div className={`${BAND_WIDTH} grid items-center gap-6 min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-[901px]:gap-12`}>
        <div>
          <p className={CAPS_LABEL.replace('text-[11px]', 'text-xs')}>Membership</p>
          <h2 id="membership-heading" style={HEADING_FONT} className={`mb-3 mt-1.5 text-ink ${LIGHTER_H2}`}>Join the Louisiana Chess Association</h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Button asChild className={ACTION_SIZE}>
              <Link to={navTo('joinLca')}>Join LCA</Link>
            </Button>
            <span className="text-sm font-medium text-ink-muted">Already a member? <Link to={navTo('renew')} className="inline-flex min-h-11 items-center font-semibold text-gold-ink underline underline-offset-4">Renew</Link></span>
          </div>
          <Link to={navTo('membership')} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">See everything membership includes →</Link>
        </div>
        <div>
          <div aria-hidden="true" className="border-t-[3px] border-double border-ink" />
          <ul>
            {PRICE_LIST.map((t) => (
              <li key={t.name} className="flex flex-wrap items-baseline gap-x-2.5 border-b border-hairline py-2">
                <span className="text-base font-semibold text-ink">{t.name}</span>
                <span className="text-sm text-ink-muted">{t.who}</span>
                <span className="ml-auto shrink-0 whitespace-nowrap text-xl font-bold tabular-nums text-ink">${t.price}<span className="text-sm font-normal text-ink-muted"> /yr</span></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/**
 * The band with homeOnce: navy, the four prices as tiles and one button to the Membership page, white because the page's gold
 * is the hero's and the header holds Join (in dark mode it is the light button every navy button becomes). On a phone the button stands under the tiles; from 901 pixels the words and the
 * button stand beside them. The navy is the brand's own in every look.
 */
function NavyMembership() {
  return (
    <section aria-labelledby="membership-heading" data-ring-ground="navy" className={`border-t border-white/15 bg-brand-navy text-white ${BAND_PAD}`}>
      <div className={`${BAND_WIDTH} grid gap-5 min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-[901px]:grid-rows-2 min-[901px]:gap-x-12`}>
        <div className="min-[901px]:self-end">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-lca-gold">Membership</p>
          <h2 id="membership-heading" style={HEADING_FONT} className={`mt-1.5 ${LIGHTER_H2}`}>Join the Louisiana Chess Association</h2>
        </div>
        <ul className="grid grid-cols-2 gap-2.5 min-[901px]:col-start-2 min-[901px]:row-span-2 min-[901px]:row-start-1">
          {PRICE_LIST.map((t) => (
            <li key={t.name} className="rounded-xl border border-white/25 p-3.5 min-[901px]:p-5">
              <span className="block text-base font-semibold">{t.name}</span>{' '}
              <span className="my-1 block whitespace-nowrap text-[26px] font-bold leading-tight tabular-nums">${t.price}<span className="text-sm font-normal text-white/80"> /yr</span></span>{' '}
              <span className="block text-sm leading-snug text-white/80">{t.who}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col items-center gap-1 min-[601px]:flex-row min-[601px]:flex-wrap min-[601px]:gap-x-5 min-[901px]:self-start">
          <Button asChild variant="do" className={`w-full min-[601px]:w-auto ${ACTION_SIZE} bg-surface text-ink hover:bg-surface-2 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/80`}>
            <Link to={navTo('membership')}>{ONCE_WORDS.seeMembership}</Link>
          </Button>
          <span className="text-sm font-medium text-white/80">Already a member? <Link to={navTo('renew')} className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">Renew</Link></span>
        </div>
      </div>
    </section>
  )
}

/**
 * The band for the page: nothing for a signed-in member whose membership is
 * active, and nothing while the signed-in person's record loads (the same
 * rule the page has always used, decision 119).
 */
export function MembershipBandGate() {
  const auth = useAuth()
  const slot = joinSlotOf(auth)
  if (auth.user && slot === null) return null
  return <MembershipBand renew={slot === 'renew'} />
}

export function MembershipBand({ renew = false }: { renew?: boolean }) {
  if (FEATURES.homeMembershipV2) return lighterOn() ? <LighterMembership /> : <CompactMembership />
  return (
    <section aria-labelledby="membership-heading" className="border-t-[3px] border-lca-gold bg-brand-navy px-4 py-12 text-center text-white sm:px-6">
      <div className="mx-auto max-w-2xl">
        <h2 id="membership-heading" className="text-2xl font-bold sm:text-3xl">{renew ? 'Renew your LCA membership' : 'Become an LCA member'}</h2>
        <p className="mt-3 text-base text-white/80">Support chess in Louisiana and get your official membership profile.</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIERS.map((t) => (
            <li key={t.name} className="rounded-lg border border-white/20 px-3 py-3">
              <span className="block text-sm text-white/70">{t.name}</span>
              <span className="block text-xl font-bold">${t.price}</span>
            </li>
          ))}
        </ul>
        <div className="mt-7">
          <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
            <Link to={renew ? navTo('renew') : '/membership'}>{renew ? 'Renew' : 'Join LCA'}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
