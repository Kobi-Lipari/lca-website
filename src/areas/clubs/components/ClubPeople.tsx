// src/areas/clubs/components/ClubPeople.tsx
//
// The new club page's People who run the club (decision 19): each person the
// answer lists, as their role in words and then their full name, in the
// order the club's keepers added them. The answer gives them only while
// CLUB_PAGES_ON is set, and never with an email address or a member's id;
// the page draws this section only when there is someone in it
// (drawnSections in src/areas/clubs/clubPage.ts).
import { cn } from '@/lib/utils'
import { CLEAR_OF_BARS } from '@/areas/clubs/clubPage'
import { SectionHeading } from '@/areas/clubs/components/ClubAbout'
import { PEOPLE_HEADING } from '@domain/clubs/pageWords'
import type { ClubPageResponse } from '@domain/contracts'

type Person = NonNullable<ClubPageResponse['people']>[number]

export function ClubPeople({ id, people }: { id: string; people: readonly Person[] }) {
  return (
    <section id={id} className={cn(CLEAR_OF_BARS, 'py-8')}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading compact={false}>{PEOPLE_HEADING}</SectionHeading>
        <ul className="mt-4 grid gap-3 @3xl:grid-cols-3">
          {people.map((person, i) => (
            <li key={`${i}-${person.role}-${person.name}`} data-slot="club-person" className="rounded-lg border border-hairline bg-surface px-4 py-3">
              <p className="break-words text-sm text-ink-muted">{person.role}</p>
              <p className="break-words text-base font-semibold text-ink">{person.name}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
