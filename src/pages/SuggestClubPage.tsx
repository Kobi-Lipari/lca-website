// src/pages/SuggestClubPage.tsx
//
// Suggest a club and Start a club (WS09 step 30), at /clubs/suggest while
// newClubs is on, in place of the way to today's contact page that stood
// there since WS09 step 21. One form with a switch
// (src/areas/clubs/components/SuggestClubForm.tsx): /clubs/suggest opens
// Suggest a club and /clubs/suggest?kind=start opens Start a club, so a link
// can open either, and a press of the switch moves the address in place. The
// page's heading, in the standard page header, and the document's title follow the switch. The page is
// fetched the first time it is opened, and the server alone knows where a
// suggestion goes: the page names no region, no seat and no person.
import { useSearchParams } from 'react-router-dom'

import { PageHero } from '@/components/PageHero'
import { usePageTitle } from '@/hooks/usePageTitle'
import { SuggestClubForm } from '@/areas/clubs/components/SuggestClubForm'
import { START_QUERY, kindOfQuery } from '@/areas/clubs/suggestClub'
import { CLUB_REQUEST_TITLES, type ClubRequestKind } from '@domain/clubs/newClub'

export function SuggestClubPage() {
  const [params, setParams] = useSearchParams()
  const kind = kindOfQuery(params.get('kind'))
  const title = CLUB_REQUEST_TITLES[kind]
  usePageTitle(title)

  function choose(next: ClubRequestKind) {
    setParams(next === 'start_club' ? { kind: START_QUERY } : {}, { replace: true })
  }

  return (
    <div>
      {/* The standard page header, with the page's name as its one h1, as the other public pages have. */}
      <PageHero title={title} trail={[{ label: 'Home', to: '/' }, { label: 'Clubs', to: '/clubs' }, { label: title }]} />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="max-w-lg">
          <SuggestClubForm kind={kind} onKind={choose} />
        </div>
      </div>
    </div>
  )
}
