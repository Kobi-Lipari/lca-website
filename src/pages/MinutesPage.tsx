// src/pages/MinutesPage.tsx
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
import { GovernanceSearch } from '@/areas/governance/components/GovernanceSearch'
import { updatedLine, useLastStamp } from '@/areas/governance/useLastUpdated'
import { FEATURES } from '@/lib/features'
import { useEffect, useState } from 'react'
import { getGovernanceDocuments } from '@/lib/api'
import { missingYears, yearsWords } from '@/areas/governance/governanceYears'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useAuth } from '@/contexts/auth-context'
import { useHeritageOrnaments } from '@/contexts/heritage-layout'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { canEditGovernance } from '@/areas/admin/roles'

const MINUTES_SECTIONS: readonly GovernanceSection[] = [
  { category: 'minutes', title: 'Meeting minutes' },
  { category: 'treasurer', title: "Treasurer's reports" },
]

/**
 * With governanceTidy on: a plain line naming the years between the oldest and the newest minutes that have none, from
 * the documents themselves. Nothing is said while the list loads or when no year is missing.
 */
function MissingYears() {
  const [years, setYears] = useState<number[]>([])
  useEffect(() => {
    let live = true
    getGovernanceDocuments('minutes').then((docs) => { if (live) setYears(missingYears(docs)) }, () => {})
    return () => { live = false }
  }, [])
  if (years.length === 0) return null
  return <p data-slot="missing-years" className="rounded-md border border-border bg-card p-3 text-sm text-ink">Minutes for these years are not posted here: {yearsWords(years)}.</p>
}

export function MinutesPage() {
  usePageMeta('minutes')
  const { role } = useAuth()
  // Admins, the LCA Observer and LCA Officers manage these documents.
  const canEdit = canEditGovernance(role)
  // In the heritage layout, under the new look, a thick-thin rule parts the minutes from the treasurer's reports.
  const ornaments = useHeritageOrnaments()
  const stamp = useLastStamp(FEATURES.newAbout ? ['minutes', 'treasurer'] : null)
  // With a search or a year on, the search's rows stand in for the lists.
  const [searching, setSearching] = useState(false)
  return (
    <GovLayout page="minutes" title={PAGES.minutes.name} subtitle="Board meeting records and treasurer's reports" updated={updatedLine(FEATURES.newAbout, stamp)}>
      {FEATURES.newAbout && <GovernanceSearch onActive={setSearching} />}
      <div className="space-y-8" hidden={searching}>
        {FEATURES.governanceTidy && <MissingYears />}
        {/* An empty list never opens the page above a filled one (decision 119). */}
        <GovernanceSections sections={MINUTES_SECTIONS} isAdmin={canEdit} between={ornaments ? <ThickThinRule /> : null} />
      </div>
    </GovLayout>
  )
}