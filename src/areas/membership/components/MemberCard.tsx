// src/areas/membership/components/MemberCard.tsx
//
// The digital membership card (WS13, behind eventDayCard): the member's name,
// the state of their LCA membership in words with its end date, and their US
// Chess ID under the label "US Chess ID". It draws only what cardFacts gives
// it, makes no request of its own and loads no font or picture from outside
// the site, so a card already on the screen stays readable with no signal.
//
// Made to be read outdoors on a phone: white type on the navy ground (brand navy, which no look or dark mode changes) at a
// large size (the ID is 28px and heavy), the status as a word in a plate and
// never colour alone, and the same navy plate in light and dark so it does
// not wash out in sun. Its height does not depend on the data (the lines are
// always drawn, the end date and the ID falling back to a dash with words),
// so the page below it never moves when the member arrives.
//
// It is a plain block, not a landmark: the section that holds it names it
// ("Membership card"), so a screen reader meets one region, not two.
//
// The official logo, which D1 gives the card on a cream plate, comes with the
// membership work that owns the card's face; this card names the association in
// words until then.
//
// The signed QR waits for WS12's token and WS08's check-in (see
// memberCardModel.ts); the card has no QR slot until then.
import type { CardFacts } from '../memberCardModel'

export function MemberCard({ facts, headingLevel = 2 }: { facts: CardFacts; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <div data-slot="member-card" className="w-full max-w-md rounded-2xl border-2 border-line-on-navy bg-brand-navy p-5 text-on-navy shadow-lg sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="text-base font-bold leading-tight">Louisiana Chess Association</p>
        <span className="rounded-full bg-lca-gold px-3 py-1 text-sm font-bold tracking-wide text-brand-navy">{facts.status}</span>
      </div>
      <Heading className="mt-5 min-h-[2.5rem] break-words text-3xl font-extrabold leading-tight">{facts.name}</Heading>
      <p className="mt-1 text-base font-semibold text-on-navy">{facts.state === 'active' ? 'LCA member' : 'Not a current LCA member'}</p>
      <dl className="mt-5 grid gap-4">
        <div>
          <dt className="text-sm font-semibold uppercase tracking-wide text-on-navy">Membership</dt>
          <dd className="min-h-[1.75rem] text-xl font-bold">{facts.through ?? (facts.state === 'none' ? 'No membership on this account' : 'No end date on record')}</dd>
        </div>
        <div>
          <dt className="text-sm font-semibold uppercase tracking-wide text-on-navy">US Chess ID</dt>
          <dd className="min-h-[2.25rem] text-3xl font-extrabold tabular-nums tracking-wider">{facts.usChessId ?? <span className="text-xl font-bold">Not on this account</span>}</dd>
        </div>
      </dl>
    </div>
  )
}
