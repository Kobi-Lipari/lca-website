// src/areas/events/components/event/EventPageLoading.tsx
//
// The event page while its event loads (eventRegister): the page's header at
// once, then quiet blocks where the sections and the register card will be.
// The site's one wait pattern (src/components/layout/LoadingRows.tsx); one
// status line says it in words. The line is marked as the loading line, so
// the focus waits for the event's own heading (src/lib/routeFocus.ts).
import { LoadingBar, LoadingRows } from '@/components/layout/LoadingRows'
import { PageHero } from '@/components/PageHero'

export function EventPageLoading() {
  return (
    <div aria-busy="true" data-slot="event-page-loading">
      <PageHero title="Tournament" trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: 'Tournament' }]} />
      <p role="status" data-loading-line="" className="sr-only">Loading tournament…</p>
      <div aria-hidden="true" className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 py-10 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <LoadingBar />
          <LoadingRows count={4} rowClass="h-28" />
        </div>
        <LoadingRows count={1} rowClass="h-96" />
      </div>
    </div>
  )
}
