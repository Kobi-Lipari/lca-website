// src/components/home/ChampionCard.tsx
//
// NEWEST STATE CHAMPION (build spec 5.4): a 56px round photo with a 2px gold ring, the name in Fraunces 17px,
// "2026 Louisiana State Champion" and "Champions since 1915". A champion with no photo gets a ring with the
// initials, never someone else's picture.
import { Link } from 'react-router-dom'
import { ChampionPhoto } from '@/components/ChampionPhoto'
import { navEntry } from '@/lib/nav'
import { HOME_HEADING, SideCard } from '@/components/home/SideCard'
import type { ApiChampion } from '@/areas/events/api'

const initialsOf = (name: string): string => name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase()

export function ChampionCard({ champion }: { champion: ApiChampion }) {
  return (
    <SideCard label="Newest state champion" labelId="side-champion">
      <div className="mt-3 flex items-center gap-3.5">
        {champion.photo_url ? (
          <ChampionPhoto url={champion.photo_url} alt="" size="thumb" width={56} height={56} className="size-14 flex-none rounded-full object-cover ring-2 ring-gold" />
        ) : (
          <span aria-hidden="true" className="flex size-14 flex-none items-center justify-center rounded-full bg-surface-2 text-base font-semibold text-ink ring-2 ring-gold">{initialsOf(champion.champion)}</span>
        )}
        <div className="min-w-0">
          <h3 id="side-champion" className={`${HOME_HEADING} text-[17px] text-ink`}>{champion.champion}</h3>
          <p className="mt-0.5 text-sm text-ink-muted tabular-nums">{champion.year} Louisiana State Champion</p>
        </div>
      </div>
      <Link to={navEntry('stateChampions').href ?? ''} className="mt-2.5 inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">Champions since 1915 →</Link>
    </SideCard>
  )
}
