// src/pages/MinutesPage.tsx
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
import { GovernanceSearch } from '@/areas/governance/components/GovernanceSearch'
import { updatedLine, useLastStamp } from '@/areas/governance/useLastUpdated'
import { FEATURES } from '@/lib/features'
import { useState } from 'react'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useAuth } from '@/contexts/auth-context'
import { useHeritageOrnaments } from '@/contexts/heritage-layout'
import { usePageTitle } from '@/hooks/usePageTitle'
import { canEditGovernance } from '@/areas/admin/roles'

const MINUTES_SECTIONS: readonly GovernanceSection[] = [
  { category: 'minutes', title: 'Meeting minutes' },
  { category: 'treasurer', title: "Treasurer's reports" },
]

export function MinutesPage() {
  usePageTitle('Meeting Minutes')
  const { role } = useAuth()
  // Admins, the LCA Observer and LCA Officers manage these documents.
  const canEdit = canEditGovernance(role)
  // In the heritage layout, under the new look, a thick-thin rule parts the minutes from the treasurer's reports.
  const ornaments = useHeritageOrnaments()
  const stamp = useLastStamp(FEATURES.newAbout ? ['minutes', 'treasurer'] : null)
  // With a search or a year on, the search's rows stand in for the lists.
  const [searching, setSearching] = useState(false)
  return (
    <GovLayout title="Meeting minutes" subtitle="Board meeting records and treasurer's reports" updated={updatedLine(FEATURES.newAbout, stamp)}>
      {FEATURES.newAbout && <GovernanceSearch onActive={setSearching} />}
      <div className="space-y-8" hidden={searching}>
        {/* An empty list never opens the page above a filled one (decision 119). */}
        <GovernanceSections sections={MINUTES_SECTIONS} isAdmin={canEdit} between={ornaments ? <ThickThinRule /> : null} />
      </div>
    </GovLayout>
  )
}