// src/areas/governance/components/BoardPageChecklist.tsx
//
// Admin, Board seats, while boardBios is on: which entries on the Board page
// still have no photo or no short bio, each with a link to that seat's card
// on the Board page, where an LCA admin adds both. Read from the Board page's
// own seat list, so it names exactly the people the page shows; an open seat
// needs nothing. When every entry is complete it says so in one line. A
// view-only seat sees the same list, with a link to the public page instead.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ImageOff } from 'lucide-react'

import { useViewOnly } from '@/hooks/useViewOnly'
import { getBoardSeats } from '@/lib/api'
import { boardEntryGaps, missingWords, seatCardId, type BoardEntryGap } from '../boardEntries'

export function BoardPageChecklist() {
  // Only an LCA admin adds photos and bios; a view-only seat sees the list and a link to the public page.
  const viewOnly = useViewOnly()
  const [gaps, setGaps] = useState<BoardEntryGap[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    getBoardSeats()
      .then((seats) => {
        if (!cancelled) setGaps(boardEntryGaps(seats))
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section aria-labelledby="board-page-checklist-heading" className="mb-6 rounded-xl border bg-card p-5 shadow-sm">
      <h3 id="board-page-checklist-heading" className="text-base font-bold text-ink">Board page photos and bios</h3>
      {failed ? (
        <p className="mt-2 text-sm text-muted-foreground">The Board page list could not be read. Try again in a moment.</p>
      ) : gaps === null ? (
        <p className="mt-2 text-sm text-muted-foreground">Checking the Board page…</p>
      ) : gaps.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-ink">
          <CheckCircle2 aria-hidden className="size-4" /> Every person on the Board page has a photo and a short bio.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            {gaps.length === 1 ? 'One entry needs' : `${gaps.length} entries need`} something before the Board page looks complete.
          </p>
          <ul className="mt-3 divide-y divide-border">
            {gaps.map((g) => (
              <li key={`${g.seatId}:${g.memberId ?? 'seat'}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-bold uppercase tracking-wide text-ink">{g.role}</p>
                  <p className="text-sm text-ink">
                    {g.name}: <span className="inline-flex items-center gap-1"><ImageOff aria-hidden className="size-3.5" /> needs {missingWords(g)}</span>
                  </p>
                </div>
                <Link to={viewOnly ? '/governance/board' : `/governance/board#${seatCardId(g.seatId)}`}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4">
                  {viewOnly ? 'See the Board page' : 'Add on the Board page'}<span className="sr-only">, for {g.name}, {g.role}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
