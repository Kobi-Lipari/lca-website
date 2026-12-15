// src/areas/events/components/ChampionsLoading.tsx
//
// The honor roll while the champions load: the places of the tabs and the name
// search, then quiet rows of the height the entries have, under the page's own
// header (drawn at once by its layout). The same pattern as the Tournaments
// and Clubs pages (src/components/layout/LoadingRows.tsx); one status line
// says it in words.
import { LoadingBar, LoadingRows } from '@/components/layout/LoadingRows'

export function ChampionsLoading() {
  return (
    <div aria-busy="true" data-slot="champions-loading">
      <p role="status" className="sr-only">Loading champions…</p>
      <div aria-hidden="true" className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <LoadingBar className="w-full sm:w-72" />
        <LoadingBar className="w-full rounded-full sm:w-64" />
      </div>
      <LoadingRows count={8} rowClass="h-16" className="mt-4" />
    </div>
  )
}
