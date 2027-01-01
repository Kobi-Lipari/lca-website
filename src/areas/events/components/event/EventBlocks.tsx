// src/areas/events/components/event/EventBlocks.tsx
//
// The main column's blocks of the unified event page (WS05): the sections with
// their fee and fullness, the schedules (one, or several that merge), and the
// venue and travel block. Each reads what the event answer already carries.

import { Clock, ExternalLink, MapPin } from 'lucide-react'

import type { ApiTournamentDetail } from '@/areas/events/api'
import { describeRules, effectiveRules } from '@/lib/sectionRules'
import { formatEventDate, formatTime, spellTimeControl } from '@/lib/format'
import { directionsUrl } from '@domain/events/eventPage'
import { knownPlace } from '@domain/events/publicName'

type Section = ApiTournamentDetail['sections'][number]
type Schedule = NonNullable<ApiTournamentDetail['schedules']>[number]

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`

/** The block's heading, with the id the sub navigation points at. */
function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-32">
      <h2 id={`${id}-title`} className="text-xl font-bold text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** How full a section is, in words, and whether to draw the bar. */
function fullness(entered: number, cap: number | null): { words: string; pct: number | null } {
  if (cap === null) return { words: `${entered} entered`, pct: null }
  return { words: `${entered} of ${cap}`, pct: Math.min(100, Math.round((entered / cap) * 100)) }
}

/**
 * Sections as cards: the rating band or grade in plain words, the fee now, the
 * prize fund and, where the section has its own cap, a fullness bar. With no
 * section cap the card says how many have entered and draws no bar.
 */
export function SectionsGrid({ sections, entered, feeNow, prizeLabel }: {
  sections: readonly Section[]
  entered: Readonly<Record<string, number>>
  feeNow: (section: Section) => number
  prizeLabel: (section: Section) => string | null
}) {
  if (sections.length === 0) return null
  return (
    <Block id="sections" title="Sections and prizes">
      <ul className="grid gap-4 sm:grid-cols-2">
        {sections.map((s) => {
          const f = fullness(entered[s.name] ?? 0, s.cap)
          const fee = feeNow(s)
          const prize = s.prizeFund || prizeLabel(s)
          return (
            <li key={s.name} className="rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-semibold text-ink">{s.name}</h3>
                <p className="shrink-0 font-semibold text-ink">{fee > 0 ? money(fee) : 'Free'}</p>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{describeRules(effectiveRules(s))}</p>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Prizes</dt>
                  <dd className="text-right text-ink">{prize || 'None listed'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Entries</dt>
                  <dd className="text-right text-ink">{f.words}</dd>
                </div>
              </dl>
              {f.pct !== null && (
                <div
                  role="progressbar" aria-label={`${s.name} entries`} aria-valuemin={0} aria-valuemax={s.cap ?? 0}
                  aria-valuenow={entered[s.name] ?? 0} aria-valuetext={f.words}
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div className="h-full rounded-full bg-lca-gold" style={{ width: `${f.pct}%` }} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Block>
  )
}

/** One schedule's rounds as a table, each with its weekday and time. */
function RoundsTable({ schedule, mergeRound }: { schedule: Schedule; mergeRound: number | null }) {
  return (
    <div className="overflow-x-auto rounded-xl border" tabIndex={0} role="region" aria-label={`${schedule.label} rounds`}>
      <table className="w-full min-w-[320px] text-left text-sm">
        <thead>
          <tr className="border-b bg-muted/50">
            <th scope="col" className="px-4 py-3 font-semibold text-ink">Round</th>
            <th scope="col" className="px-4 py-3 font-semibold text-ink">Day</th>
            <th scope="col" className="px-4 py-3 font-semibold text-ink">Time</th>
          </tr>
        </thead>
        <tbody>
          {schedule.rounds.map((r) => (
            <tr key={r.round} className="border-b last:border-0">
              <td className="px-4 py-3 font-medium text-ink">
                Round {r.round}
                {mergeRound === r.round && <span className="ml-2 text-xs font-normal text-muted-foreground">Schedules merge</span>}
              </td>
              <td className="px-4 py-3 text-muted-foreground">{r.date ? formatEventDate(r.date) : 'Not set'}</td>
              <td className="px-4 py-3 text-muted-foreground">{r.time ? formatTime(r.time) : 'Not set'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The rounds. One schedule is a plain table. Several that merge each get a
 * titled table with its time control, and the merge round is named in each.
 */
export function ScheduleList({ schedules, timeControl }: { schedules: readonly Schedule[]; timeControl: string | null }) {
  const withRounds = schedules.filter((s) => s.rounds.length > 0)
  if (withRounds.length === 0) return null
  const many = withRounds.length > 1
  return (
    <Block id="schedule" title="Schedule">
      <div className="space-y-6">
        {withRounds.map((s) => (
          <div key={s.id}>
            {many && (
              <h3 className="mb-2 flex flex-wrap items-center gap-x-3 text-base font-semibold text-ink">
                {s.label}
                {(s.timeControl ?? timeControl) && (
                  <span className="inline-flex items-center gap-1 text-sm font-normal text-muted-foreground">
                    <Clock className="size-3.5" aria-hidden /> {spellTimeControl(s.timeControl ?? timeControl)}
                  </span>
                )}
              </h3>
            )}
            <RoundsTable schedule={s} mergeRound={s.mergeRound} />
          </div>
        ))}
      </div>
    </Block>
  )
}

/** Venue and travel: the place, its address and a directions link, nothing fetched. */
export function VenueTravel({ venue, location }: { venue: string | null; location: string }) {
  // A place still to be decided has nowhere to give directions to.
  const placed = !(venue?.trim() && !knownPlace(venue)) && knownPlace(location.split(',')[0]) !== null
  return (
    <Block id="venue" title="Venue and travel">
      <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
        <MapPin className="mt-0.5 size-5 shrink-0 text-gold-ink" aria-hidden />
        <div className="min-w-0 text-sm">
          {venue && <p className="font-medium text-ink">{venue}</p>}
          <p className="text-muted-foreground">{location}</p>
          {placed && (
            <a
              href={directionsUrl(venue, location)} target="_blank" rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-medium text-ink underline underline-offset-4"
            >
              Get directions <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </Block>
  )
}
