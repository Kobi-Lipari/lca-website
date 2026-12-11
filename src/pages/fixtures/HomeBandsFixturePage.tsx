// src/pages/fixtures/HomeBandsFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), at
// /__fixtures/home-bands, in the accessibility test build only (src/App.tsx
// registers the route behind import.meta.env.MODE, and ScopeFixturePage hands
// the name here). It draws the homepage's Clubs, Champions and Membership
// bands (spec 5.7 to 5.9) from made-up lists, so the spec reads the bands
// alone, without the rest of the page or any data request. "?as=member"
// draws the Membership band for a signed-in member whose membership is
// active, which hides it.
import { useSearchParams } from 'react-router-dom'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiClubListItem } from '@/areas/clubs/api'
import type { ApiChampion } from '@/areas/events/api'
import { ClubsMapBand } from '@/components/home/ClubsMapBand'
import { ChampionsBand } from '@/components/home/ChampionsBand'
import { MembershipBandGate } from '@/components/home/MembershipBand'
import { usePageTitle } from '@/hooks/usePageTitle'

const TOWNS: readonly [string, string][] = [
  ['Shreveport', 'North Louisiana'], ['Ruston', 'North Louisiana'], ['Monroe', 'North Louisiana'], ['Monroe', 'North Louisiana'],
  ['Baton Rouge', 'Baton Rouge / East Central'], ['Gonzales', 'Baton Rouge / East Central'], ['Baton Rouge', 'Baton Rouge / East Central'],
  ['New Orleans', 'New Orleans Metro'], ['Kenner', 'New Orleans Metro'], ['Gretna', 'New Orleans Metro'], ['Slidell', 'New Orleans Metro'], ['Mandeville', 'New Orleans Metro'], ['New Orleans', 'New Orleans Metro'],
  ['Lafayette', 'Lafayette / South Central'], ['Houma', 'Lafayette / South Central'], ['Morgan City', 'Lafayette / South Central'], ['Opelousas', 'Lafayette / South Central'], ['Lafayette', 'Lafayette / South Central'],
  ['Lake Charles', 'Lake Charles / Southwestern'], ['DeRidder', 'Lake Charles / Southwestern'],
]
const CLUBS: ApiClubListItem[] = [...TOWNS, ...TOWNS.slice(0, 7)].map(([city, region], i) => ({
  id: `sample-club-${i}`, name: `Sample club ${i + 1}`, city, meeting_schedule: '', color: null, image_url: null, region,
}))

const champion = (year: number, name: string, photo: string | null, notes: string | null = null): ApiChampion => ({
  id: `sample-${year}`, year, title: 'Louisiana State Champion', champion: name, notes, tournament_id: null, tournament_name: null, kind: 'state', photo_url: photo,
})
const CHAMPIONS: ApiChampion[] = [
  champion(2026, 'Dr. Robert Forney', '/champions/photos/state-2026-dr-robert-forney.jpg'),
  champion(2025, 'Nicholas Matta', '/champions/photos/state-2025-nicholas-matta.jpg', 'FIDE Master'),
  champion(1967, 'Jude Acers', '/champions/photos/state-1967-jude-acers.jpg'),
  champion(1923, 'Carlos Torre Repetto', '/champions/photos/state-1923-carlos-torre-repetto.jpg'),
  champion(2014, 'Sample Champion A', null), champion(2003, 'Sample Champion B', null), champion(1994, 'Sample Champion C', null),
  champion(1985, 'Sample Champion D', null), champion(1976, 'Sample Champion E', null), champion(1958, 'Sample Champion F', null), champion(1941, 'Sample Champion G', null),
]

const ACTIVE_MEMBER = { user: { id: 'sample-member' }, member: { membership_status: 'active' }, memberLoading: false } as unknown as AuthContextValue
const SIGNED_OUT = { user: null, member: null, memberLoading: false } as unknown as AuthContextValue

export function HomeBandsFixturePage() {
  usePageTitle('Fixture: home-bands')
  const [params] = useSearchParams()
  const auth = params.get('as') === 'member' ? ACTIVE_MEMBER : SIGNED_OUT
  return (
    <div data-fixture="home-bands">
      <h1 className="sr-only">Fixture: home-bands</h1>
      <ClubsMapBand clubs={CLUBS} />
      <ChampionsBand rows={CHAMPIONS} />
      <AuthContext.Provider value={auth}>
        <MembershipBandGate />
      </AuthContext.Provider>
    </div>
  )
}
