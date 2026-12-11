// src/components/home/OrganizersCard.tsx
//
// ORGANIZERS (build spec 5.4), on the soft background: Running an event? and a link to the Run a tournament
// page, taken from the navigation model by its id.
import { navEntry } from '@/lib/nav'
import { Link } from 'react-router-dom'
import { SideCard, SideCardTitle } from '@/components/home/SideCard'

export function OrganizersCard() {
  return (
    <SideCard label="Organizers" labelId="side-organizers" soft>
      <SideCardTitle id="side-organizers">Running an event?</SideCardTitle>
      <p className="mt-1 text-sm text-ink-muted">List it here so players can find it.</p>
      <Link to={navEntry('runTournament').href ?? ''} className="mt-2.5 inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">Add your tournament →</Link>
    </SideCard>
  )
}
