// src/areas/membership/components/TierCards.tsx
//
// Pick by who it covers: the four tier cards (WS12), Family last in the
// household look (householdLook.ts). Join and Renew send a
// visitor to the same sign-up and sign-in pages the old page used; a signed-in
// member joins or renews from the checkout panel under the cards.
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { FEATURES } from '@/lib/features'
import { ACTION_SIZE } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { HouseholdLabel } from './HouseholdLabel'
import { HOUSEHOLD_CARD } from './householdLook'
import { FAMILY_MATH, PRICE_FOOTNOTE, TIER_CARDS } from './tierCopy'

export function TierCards({ signedIn }: { signedIn: boolean }) {
  return (
    <div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TIER_CARDS.map((tier) => (
          <li
            key={tier.id}
            data-tier={tier.id}
            className={cn(
              'flex flex-col rounded-xl border bg-card p-6 shadow-sm',
              tier.id === 'family' && HOUSEHOLD_CARD,
            )}
          >
            <h3 className="text-xl font-bold text-ink">{tier.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{tier.who}</p>
            {/* The tag row is always there, empty on three cards, so the cards do not shift. */}
            <p className="mt-2 flex min-h-6 flex-wrap items-center gap-2 text-xs font-semibold text-ink">
              {tier.id === 'family' && <HouseholdLabel />}
              {tier.tag && <span className="rounded-full bg-lca-gold/20 px-2.5 py-0.5">{tier.tag}</span>}
            </p>
            <p className="mt-2">
              <span className="text-3xl font-bold text-ink">${tier.price}</span>
              <span className="ml-1 text-sm text-muted-foreground">per year</span>
            </p>
            {tier.id === 'family' && (
              <p className="mt-2 text-sm text-muted-foreground">Everyone on the plan gets an LCA membership.</p>
            )}
            <div className="mt-auto flex flex-col gap-2 pt-5">
              {signedIn ? (
                <Button asChild className={cn('w-full bg-lca-gold text-brand-navy hover:bg-lca-gold/90', ACTION_SIZE)}>
                  <a href="#join-or-renew">Choose {tier.name}</a>
                </Button>
              ) : (
                <>
                  <Button asChild className={cn('w-full bg-lca-gold text-brand-navy hover:bg-lca-gold/90', ACTION_SIZE)}>
                    <Link to={FEATURES.joinPath ? `/join?tier=${tier.id}` : '/register'} state={{ from: '/membership' }}>Join {tier.name}</Link>
                  </Button>
                  <Link
                    to={FEATURES.joinPath ? `/renew?tier=${tier.id}` : '/login'}
                    state={{ from: '/membership' }}
                    className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-ink underline underline-offset-2"
                  >
                    Renew
                  </Link>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">{FAMILY_MATH}</p>
      <p className="mt-1 text-sm text-muted-foreground">{PRICE_FOOTNOTE}</p>
    </div>
  )
}
