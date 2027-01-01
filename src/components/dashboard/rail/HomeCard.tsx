// src/components/dashboard/rail/HomeCard.tsx
//
// The membership card at the top of My LCA's Home for someone with no entry coming up: the association, the state of the
// membership in a word, the name and the end date, and the way to the full card. The facts are the card page's own
// (cardFacts). Navy with a gold edge in every look, as the card itself is.
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import type { CardFacts } from '@/areas/membership/memberCardModel'

export function HomeCard({ facts, cardLink }: { facts: CardFacts; cardLink: boolean }) {
  return (
    <section aria-label="Your membership card" data-slot="home-card" data-ring-ground="navy" className="max-w-xl rounded-2xl border-t-[3px] border-lca-gold bg-brand-navy p-4 text-white shadow-lg sm:p-5">
      <div className="flex items-start justify-between gap-3 text-sm font-semibold">
        <p className="pt-0.5">Louisiana Chess Association</p>
        <p className="flex-none rounded-full bg-lca-gold px-3 py-0.5 text-brand-navy">{facts.status}</p>
      </div>
      <p data-slot="home-card-name" className="mt-4 break-words text-[26px] leading-tight font-semibold font-[family-name:var(--font-fraunces,Georgia,serif)] tracking-[-0.01em]">{facts.name}</p>
      <p className="mt-1 text-[15px] text-white/80">{facts.through ?? 'LCA member'}</p>
      {cardLink && (
        <Button asChild variant="outline" className="mt-4 h-11 w-full border-white/60 bg-transparent text-base font-semibold text-white hover:bg-transparent hover:text-white hover:underline dark:border-white/60 dark:bg-transparent dark:hover:bg-transparent">
          <Link to="/dashboard/card">Show my card</Link>
        </Button>
      )}
    </section>
  )
}
