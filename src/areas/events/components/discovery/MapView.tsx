// src/areas/events/components/discovery/MapView.tsx
//
// The Map view (WS04, Tourn-Map-Final): the map across the width with filled
// pins for LCA events and hollow ones for partners, clusters, and the list
// beside or below it kept in step with the pins. It is today's TournamentMap,
// fed the new rows through one adapter, so its pins, clusters and keyboard
// list are the map decision 116 and 120 settled; the picked event's preview
// is drawn where the map draws its details. The map's own code is fetched
// only when this view is first opened (decision 116).
import { Suspense, lazy, useMemo } from 'react'
import type { EventRow } from '@domain/contracts'
import { eventKey, toUnified, unifiedKey } from './eventsView'
import { LoadingList } from '@/components/layout/LoadingRows'

const TournamentMap = lazy(() => import('@/areas/events/components/TournamentMap'))

interface MapViewProps {
  rows: readonly EventRow[]
  /** The state the map frames (the State choice), or null to frame the pins. */
  frameState: string | null
  /** Changes whenever the filters do, so the map frames the events again. */
  fitKey: string
  selectedKey: string | null
  onSelect: (row: EventRow) => void
  details: React.ReactNode
  onClearFilters: () => void
}

export function MapView({ rows, frameState, fitKey, selectedKey, onSelect, details, onClearFilters }: MapViewProps) {
  const unified = useMemo(() => rows.map(toUnified), [rows])
  const byKey = useMemo(() => new Map(rows.map((r) => [unifiedKey(r), r])), [rows])
  const selected = rows.find((r) => eventKey(r) === selectedKey)
  return (
    <Suspense fallback={<LoadingList words="Loading the map…" count={5}><p role="status" className="py-12 text-center text-base text-ink-muted">Loading the map…</p></LoadingList>}>
      <TournamentMap
        tournaments={unified}
        frameState={frameState}
        fitKey={fitKey}
        selectedKey={selected ? unifiedKey(selected) : null}
        onSelect={(t) => { const row = byKey.get(`${t.source}-${t.id}`); if (row) onSelect(row) }}
        details={details}
        onClearFilters={onClearFilters}
      />
    </Suspense>
  )
}
