// src/areas/events/components/SeasonSchedule.tsx
//
// This season's scholastic schedule. Until the season list and its
// notification form exist (the season schedule's own switch), the block says
// the schedule is being set and points to the Tournaments page for open
// events. It collects nothing.
import { Link } from 'react-router-dom'

export function SeasonSchedule({ season }: { season: string }) {
  return (
    <div className="rounded-2xl border border-hairline bg-surface p-5">
      <p className="text-base text-ink">The {season} scholastic schedule is being set.</p>
      <p className="mt-2 text-base text-ink-muted">
        Events that are open for registration now are on <Link to="/tournaments" className="font-semibold text-ink underline underline-offset-2">the Tournaments page</Link>.
      </p>
    </div>
  )
}
