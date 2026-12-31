// src/pages/HistoryPage.tsx
//
// Our history, at /history: the association's own story by date, each date
// with its source (src/areas/governance/historyEntries.ts).
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { HistoryTimeline } from '@/areas/governance/components/HistoryTimeline'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'

export function HistoryPage() {
  usePageMeta('history')
  return (
    <GovLayout page="history" title={PAGES.history.name} subtitle="Founded 1909. Organized again in 1947.">
      <HistoryTimeline />
    </GovLayout>
  )
}
