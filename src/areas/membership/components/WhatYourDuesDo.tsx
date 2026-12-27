// src/areas/membership/components/WhatYourDuesDo.tsx
//
// Where the money goes, told as the work it pays for (WS12). No amounts, no
// bars. One link to the newest treasurer's report, or one plain line when none
// is published.
import { Link } from 'react-router-dom'
import { GraduationCap, Globe, Landmark, Swords } from 'lucide-react'
import type { ApiGovernanceDocument } from '@/areas/governance/api'

const STORIES = [
  { icon: Swords, title: 'The tournaments LCA runs', body: 'Venues, directors, equipment and the rating fees behind every event.' },
  { icon: GraduationCap, title: 'The scholastic program', body: 'Events and support for young players across Louisiana.' },
  { icon: Landmark, title: 'The State Championship', body: 'Our yearly championship and its trophies.' },
  { icon: Globe, title: 'This website', body: 'Registration, results, club pages and the tools volunteers use.' },
] as const

/** The same four things in one sentence, for the Membership page's "How membership works". */
export const DUES_FUND_LINE =
  'Dues and entry fees pay for the tournaments LCA runs, the scholastic program, the State Championship and this website.'

export function WhatYourDuesDo({ report }: { report: ApiGovernanceDocument | null }) {
  return (
    <section aria-labelledby="dues-do" className="bg-muted/30">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Where the money goes</p>
        <h2 id="dues-do" className="mt-1 text-2xl font-bold text-ink">What your dues do</h2>
        <p className="mt-2 max-w-3xl text-muted-foreground">
          LCA is a volunteer board and 300+ members. Dues and entry fees pay for nearly everything below, which is why
          most people support LCA simply by joining and playing.
        </p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STORIES.map((story) => (
            <li key={story.title} className="rounded-xl border bg-card p-5">
              <div className="flex size-12 items-center justify-center rounded-lg bg-muted">
                <story.icon className="size-6 text-ink" aria-hidden />
              </div>
              <h3 className="mt-3 font-semibold text-ink">{story.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{story.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 min-h-11 text-sm text-ink">
          {report ? (
            <Link to="/about/minutes#treasurer" className="inline-flex min-h-11 items-center font-medium underline underline-offset-2">
              The figures are in the treasurer&rsquo;s report{report.year ? `, ${report.year}` : ''} &rarr;
            </Link>
          ) : (
            <>The treasurer publishes a report after each fiscal year; the latest is on the <Link to="/about/minutes" className="font-medium underline underline-offset-2">Minutes page</Link>.</>
          )}
        </p>
      </div>
    </section>
  )
}
