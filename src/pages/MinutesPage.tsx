// src/pages/MinutesPage.tsx
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
import { GovernanceSearch } from '@/areas/governance/components/GovernanceSearch'
import { updatedLine, useLastStamp } from '@/areas/governance/useLastUpdated'
import { FEATURES } from '@/lib/features'
import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useAuth } from '@/contexts/auth-context'
import { useHeritageOrnaments } from '@/contexts/heritage-layout'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { canEditGovernance } from '@/areas/admin/roles'

// With governanceTidy on, the Minutes list says in its own place, between the two years it falls between, which years
// have no minutes posted (read from the documents themselves).
const minutesSections = (): readonly GovernanceSection[] => [
  { category: 'minutes', title: 'Meeting minutes', gaps: FEATURES.governanceTidy },
  { category: 'treasurer', title: "Treasurer's reports" },
]

/** With recordsPage on, the minutes are on the Records page: their old address leads there, on the kind it named. */
export function MinutesPage() {
  const { search, hash } = useLocation()
  return FEATURES.recordsPage && FEATURES.newAbout ? <Navigate to={`${PAGES.records.path}${search}${hash}`} replace /> : <MinutesAndReports />
}

function MinutesAndReports() {
  usePageMeta('minutes')
  const { role, seats } = useAuth()
  // Admins, the President and the Secretary - Treasurer manage these documents.
  const canEdit = canEditGovernance(role, seats)
  // In the heritage layout, under the new look, a thick-thin rule parts the minutes from the treasurer's reports.
  const ornaments = useHeritageOrnaments()
  const stamp = useLastStamp(FEATURES.newAbout ? ['minutes', 'treasurer'] : null)
  // With a search or a year on, the search's rows stand in for the lists.
  const [searching, setSearching] = useState(false)
  // Read on every draw, so a switch set late is the one seen.
  const sections = minutesSections()
  return (
    <GovLayout page="minutes" title={PAGES.minutes.name} subtitle="Board meeting records and treasurer's reports" updated={updatedLine(FEATURES.newAbout, stamp)}>
      {FEATURES.newAbout && <GovernanceSearch onActive={setSearching} />}
      <div className="space-y-8" hidden={searching}>
        {/* An empty list never opens the page above a filled one (decision 119). */}
        <GovernanceSections sections={sections} isAdmin={canEdit} between={ornaments ? <ThickThinRule /> : null} idOf={window.location.hash ? (category) => category : undefined} />
      </div>
    </GovLayout>
  )
}