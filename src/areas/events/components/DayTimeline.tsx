// src/areas/events/components/DayTimeline.tsx
//
// A scholastic Saturday, check-in to awards, as an ordered list that reads the
// same on a phone (a stacked list) and a wide screen. The times are a sample,
// marked Sample; "~" marks a round that starts when the one before it ends.
import { SAMPLE_DAY } from '@/areas/events/scholasticGuide'

export function DayTimeline() {
  return (
    <div>
      <p className="mb-3 text-sm text-ink-muted">
        <span className="mr-2 rounded-sm bg-(--gold-tile) px-2 py-0.5 text-xs font-bold text-ink">Sample</span>
        Times are a sample day. An LCA event's page lists round times once they are set. A "~" means the round starts when the one before it ends.
      </p>
      <ol className="space-y-3">
        {SAMPLE_DAY.map((s) => (
          <li key={s.title} className="grid grid-cols-[6.5rem_1fr] gap-3 rounded-2xl border border-hairline bg-surface p-4">
            <span className="font-mono text-sm font-semibold text-ink">{s.time}</span>
            <span>
              <span className="block font-heading text-lg font-bold text-ink">{s.title}</span>
              <span className="block text-base text-ink-muted">{s.note}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
