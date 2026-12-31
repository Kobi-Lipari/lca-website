// src/pages/LongerHistoryPage.tsx
//
// The longer history, at /history/longer: every date found of chess in
// Louisiana, linked from Our history.
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { LongerHistoryTimeline } from '@/areas/governance/components/HistoryTimeline'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'

export function LongerHistoryPage() {
  usePageMeta('longerHistory')
  return (
    <GovLayout page="longerHistory" title={PAGES.longerHistory.name} subtitle="Chess in Louisiana since 1838.">
      <LongerHistoryTimeline />
    </GovLayout>
  )
}
