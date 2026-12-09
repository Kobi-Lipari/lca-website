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
import { LOUISIANA_REGION_KEYS } from '@domain/events/discovery'
import { eventKey, toUnified, unifiedKey } from './eventsView'

const TournamentMap = lazy(() => import('@/areas/events/components/TournamentMap'))

/** The states a Region choice frames; null for the default, which frames the pins. */
const FRAMED: Record<string, string> = { louisiana: 'LA', mississippi: 'MS', texas: 'TX', alabama: 'AL' }

interface MapViewProps {
  rows: readonly EventRow[]
  region: string
  /** Changes whenever the filters do, so the map frames the events again. */
  fitKey: string
  selectedKey: string | null
  onSelect: (row: EventRow) => void
  details: React.ReactNode
  onClearFilters: () => void
}

export function MapView({ rows, region, fitKey, selectedKey, onSelect, details, onClearFilters }: MapViewProps) {
  const unified = useMemo(() => rows.map(toUnified), [rows])
  const byKey = useMemo(() => new Map(rows.map((r) => [unifiedKey(r), r])), [rows])
  const selected = rows.find((r) => eventKey(r) === selectedKey)
  const frameState = FRAMED[region] ?? (LOUISIANA_REGION_KEYS.includes(region) ? 'LA' : null)
  return (
    <Suspense fallback={<p role="status" className="py-12 text-center text-sm text-ink-muted">Loading the map…</p>}>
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
