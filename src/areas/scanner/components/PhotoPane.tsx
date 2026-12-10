// src/areas/scanner/components/PhotoPane.tsx
//
// Your photo, in the review (WS15 part 3, Scan-H): the scoresheet with the
// move under review outlined on the sheet itself, Zoom in and Zoom out
// (buttons, so no pinch or drag is needed), and "Show what we read", which
// writes the reading as it was transcribed over each cell or, for a reading
// that gave no places, as a list.
//
// The outline comes from the optional place the reading gives each cell; a
// game read without places reviews with the outline off and says so. A
// game whose photo was not kept still shows what was read, and the moves
// and the board work as ever.
//
// Over each placed cell sits a button that selects its move, for a pointer.
// They are as small as the cells on the photo, so they are left out of the
// tab order until "Show what we read" draws their words: every move has a
// full-size button in the move list, which is what WCAG 2.5.8 asks of a
// target smaller than 24 pixels.
import { useEffect, useRef, useState } from 'react'
import { ImageOff, ZoomIn, ZoomOut } from 'lucide-react'

import { ScrollPanel } from '@/components/ScrollPanel'
import { cn } from '@/lib/utils'
import { moveNumber, outlineBox, placeOf, sideOf } from '../reviewModel'
import type { ReadingCell, ReviewPhoto } from '../reviewTypes'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface PhotoPaneProps {
  /** The pages' photos; null when the photo was not kept. */
  photos: ReviewPhoto[] | null
  /** Every cell of the reading, with the move each became. */
  reading: readonly ReadingCell[]
  selectedPly: number
  /** A cell on the photo was chosen. */
  onSelect: (ply: number) => void
  className?: string
}

const ZOOMS = [1, 1.5, 2, 3] as const

export function PhotoPane({ photos, reading, selectedPly, onSelect, className }: PhotoPaneProps) {
  const [zoomIndex, setZoomIndex] = useState(0)
  const [showReading, setShowReading] = useState(false)
  const [pageChoice, setPageChoice] = useState<{ page: number; forPly: number } | null>(null)
  const outline = useRef<HTMLDivElement>(null)

  const selected = reading.find((r) => r.ply === selectedPly) ?? null
  const selectedPlace = placeOf(selected?.ref.cell)
  const hasPlaces = reading.some((r) => placeOf(r.ref.cell))
  const pages = photos ?? []
  const pageOf = (n: number | undefined) => (n && pages.some((p) => p.page === n) ? n : pages[0]?.page ?? 1)
  const page = pageChoice && pageChoice.forPly === selectedPly ? pageChoice.page : pageOf(selectedPlace?.page ?? pageChoice?.page)
  const photo = pages.find((p) => p.page === page) ?? null
  const outlined = selectedPlace && pageOf(selectedPlace.page) === page ? selectedPlace : null
  const zoom = ZOOMS[zoomIndex]!

  // Keeps the outlined cell in view when the selection moves, as the other
  // panes move it. A browser without scrollIntoView simply leaves it.
  useEffect(() => {
    outline.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [selectedPly, page, zoom])

  const words = selected ? `move ${moveNumber(selectedPly)}, ${sideOf(selectedPly)}` : null
  const written = selected?.ref.cell?.raw ? `, written “${selected.ref.cell.raw}”` : selected ? ', blank on the sheet' : ''

  return (
    <div data-slot="photo-pane" className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={showReading}
          onClick={() => setShowReading((on) => !on)}
          className={cn(TARGET, FOCUS_RING, 'rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2')}
        >
          Show what we read
        </button>
        {photo && (
          <>
            <button
              type="button"
              aria-disabled={zoomIndex === ZOOMS.length - 1 || undefined}
              onClick={() => setZoomIndex((i) => Math.min(ZOOMS.length - 1, i + 1))}
              className={cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 aria-disabled:opacity-50')}
            >
              <ZoomIn className="size-4" aria-hidden="true" /> Zoom in
            </button>
            <button
              type="button"
              aria-disabled={zoomIndex === 0 || undefined}
              onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}
              className={cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 aria-disabled:opacity-50')}
            >
              <ZoomOut className="size-4" aria-hidden="true" /> Zoom out
            </button>
            <span className="text-xs text-ink-muted tabular-nums">Zoom {Math.round(zoom * 100)}%</span>
          </>
        )}
      </div>

      {pages.length > 1 && (
        <div role="group" aria-label="Pages" className="flex flex-wrap gap-2">
          {pages.map((p) => (
            <button
              key={p.page}
              type="button"
              aria-pressed={p.page === page}
              onClick={() => setPageChoice({ page: p.page, forPly: selectedPly })}
              className={cn(
                TARGET,
                FOCUS_RING,
                'rounded-md border px-3 text-sm font-medium',
                p.page === page ? 'border-ink bg-surface-2 text-ink' : 'border-hairline bg-surface text-ink',
              )}
            >
              Page {p.page}
            </button>
          ))}
        </div>
      )}

      {photo ? (
        <ScrollPanel label="Scoresheet photo" className="max-h-[70vh]">
          <div className="relative" style={{ width: `${zoom * 100}%` }}>
            <img src={photo.url} alt={`Page ${photo.page} of your scoresheet`} className="block h-auto w-full" />
            {outlined && (
              <div
                ref={outline}
                data-slot="cell-outline"
                data-ply={selectedPly}
                aria-hidden="true"
                className="pointer-events-none absolute rounded-sm border-[3px] border-brand-navy shadow-[0_0_0_2px_white]"
                style={outlineBox(outlined)}
              />
            )}
            {reading.map(({ ref, ply }) => {
              const place = placeOf(ref.cell)
              if (!place || ply === null || pageOf(place.page) !== page) return null
              const raw = ref.cell?.raw ?? ''
              return (
                <button
                  key={ref.slot}
                  type="button"
                  data-slot="photo-cell"
                  data-ply={ply}
                  tabIndex={showReading ? 0 : -1}
                  aria-label={`Move ${moveNumber(ply)}, ${sideOf(ply)}: written “${raw}”`}
                  onClick={() => onSelect(ply)}
                  className={cn(FOCUS_RING, 'absolute flex items-end justify-start overflow-visible rounded-sm')}
                  style={outlineBox(place, 0)}
                >
                  {showReading && (
                    <span className="translate-y-full rounded-sm bg-surface px-1 text-[11px] leading-tight font-medium text-ink shadow">
                      {raw}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </ScrollPanel>
      ) : (
        <div className="flex gap-3 rounded-md border border-hairline bg-surface-2 p-4">
          <ImageOff className="mt-0.5 size-5 flex-none text-ink-muted" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-ink">Photo not kept</p>
            <p className="mt-1 text-sm text-ink-muted">The moves we read are kept, and the moves and the board still work.</p>
          </div>
        </div>
      )}

      {photo && (
        <p data-slot="photo-caption" className="text-sm text-ink-muted">
          {!hasPlaces
            ? "This reading doesn't say where each move sits on the photo, so nothing is outlined. The moves and the board still work."
            : outlined && words
              ? `Outlined on page ${page}: ${words}${written}.`
              : words
                ? selectedPlace
                  ? `This move is on page ${pageOf(selectedPlace.page)}.`
                  : "This move isn't marked on the photo."
                : 'Choose a move to outline it on the photo.'}
        </p>
      )}

      {showReading && (!photo || !hasPlaces) && <ReadingList reading={reading} selectedPly={selectedPly} />}
    </div>
  )
}

/** What we read, cell by cell, for a reading with no places or no photo. */
function ReadingList({ reading, selectedPly }: { reading: readonly ReadingCell[]; selectedPly: number }) {
  const rows = new Map<number, { white?: ReadingCell; black?: ReadingCell }>()
  for (const cell of reading) {
    const row = rows.get(cell.ref.row) ?? {}
    row[cell.ref.column] = cell
    rows.set(cell.ref.row, row)
  }
  const shown = [...rows.entries()].filter(([, r]) => r.white?.ref.cell || r.black?.ref.cell)
  const text = (c?: ReadingCell) => (c?.ref.cell ? c.ref.cell.raw || 'blank' : 'blank')
  return (
    <table className="w-full text-sm" data-slot="reading-list">
      <caption className="mb-1 text-left text-xs font-semibold text-ink-muted">What we read, as written</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Move</th>
          <th scope="col">White, as written</th>
          <th scope="col">Black, as written</th>
        </tr>
      </thead>
      <tbody>
        {shown.map(([n, r]) => (
          <tr key={n} className="border-b border-hairline last:border-0">
            <th scope="row" className="w-10 py-1 text-left font-normal text-ink-muted tabular-nums">
              {n}.
            </th>
            {[r.white, r.black].map((c, i) => (
              <td key={i} className={cn('py-1 font-mono', c?.ply === selectedPly && c.ply !== null && 'font-semibold text-ink underline')}>
                {text(c)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
