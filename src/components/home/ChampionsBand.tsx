// src/components/home/ChampionsBand.tsx
//
// The current champions: the newest state title and the newest scholastic
// title, each with its year, in the Heritage accent (a gold rule and the
// seal, in the base look: no heritage fonts load on this page). Names are
// plain text. Hidden when the newest title is more than 13 months old, and
// when there is nothing to show, so the band never draws an empty frame.
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Seal } from '@/components/Seal'
import { ThickThinRule } from '@/components/ThickThinRule'
import { championsFresh, currentChampions } from '@/components/home/homeRows'
import type { ApiChampion } from '@/areas/events/api'

export function ChampionsBand({ rows, now }: { rows: readonly ApiChampion[]; now?: Date }) {
  const current = currentChampions(rows)
  if (current.length === 0 || !championsFresh(current, now)) return null
  return (
    <section aria-labelledby="champions-heading" className="border-b border-border px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <ThickThinRule />
        <div className="mt-6 flex items-end justify-between gap-4">
          <h2 id="champions-heading" className="text-xl font-bold text-ink sm:text-2xl">Current champions</h2>
          <Link to="/champions" className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:underline">All champions <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
        </div>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {current.map((c) => (
            <li key={c.id} className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-5">
              <Seal className="size-14 flex-none" />
              <div className="min-w-0">
                <p className="text-sm text-ink-muted">{c.year} {c.title}</p>
                <p className="text-lg font-semibold text-ink">{c.champion}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
