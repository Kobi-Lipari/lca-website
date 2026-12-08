// src/pages/MinutesPage.tsx
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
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
  return (
    <GovLayout title="Meeting minutes" subtitle="Board meeting records and treasurer's reports">
      <div className="space-y-8">
        {/* An empty list never opens the page above a filled one (decision 119). */}
        <GovernanceSections sections={MINUTES_SECTIONS} isAdmin={canEdit} between={ornaments ? <ThickThinRule /> : null} />
      </div>
    </GovLayout>
  )
}