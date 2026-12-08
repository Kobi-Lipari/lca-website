// src/components/home/MembershipBand.tsx
//
// The membership band: the four prices and Join LCA. Its words promise no
// entry discount. It is left out for an active member, and while the
// signed-in person's record loads (decision 119), as today's page does.
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'
import { ACTION_SIZE } from '@/lib/brand'

const TIERS = [
  { name: 'Adult', price: MEMBERSHIP_TIER_PRICES.adult },
  { name: 'Scholastic', price: MEMBERSHIP_TIER_PRICES.scholastic },
  { name: 'Family', price: MEMBERSHIP_TIER_PRICES.family },
  { name: 'Senior', price: MEMBERSHIP_TIER_PRICES.senior },
]

export function MembershipBand({ renew = false }: { renew?: boolean }) {
  return (
    <section aria-labelledby="membership-heading" data-ground="dark" className="border-t-[3px] border-lca-gold bg-brand-navy px-4 py-12 text-center text-white sm:px-6">
      <div className="mx-auto max-w-2xl">
        <h2 id="membership-heading" className="text-2xl font-bold sm:text-3xl">{renew ? 'Renew your LCA membership' : 'Become an LCA member'}</h2>
        <p className="mt-3 text-base text-white/80">Support chess in Louisiana and get your official membership profile.</p>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIERS.map((t) => (
            <li key={t.name} className="rounded-lg border border-white/20 bg-white/5 px-3 py-3">
              <span className="block text-sm text-white/70">{t.name}</span>
              <span className="block text-xl font-bold">${t.price}</span>
            </li>
          ))}
        </ul>
        <div className="mt-7">
          <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
            <Link to="/membership">{renew ? 'Renew' : 'Join LCA'}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
