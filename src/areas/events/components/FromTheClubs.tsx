// src/areas/events/components/FromTheClubs.tsx
//
// From the clubs: the newest posts clubs made from their own pages, each with
// the club's colour dot beside the club's name. The dot is decoration; the name
// always shows, and a club with no colour of its own, or still the database's
// default gold, gets navy. Club posts are not in Latest.
import { Link } from 'react-router-dom'
import type { ClubNewsRow } from '@domain/contracts'
import { dotColour } from '@domain/news/clubDot'
import { formatDate } from '@domain/format'

export function FromTheClubs({ clubs }: { clubs: readonly ClubNewsRow[] }) {
  if (clubs.length === 0) return null
  return (
    <section aria-labelledby="clubs-heading">
      <h2 id="clubs-heading" className="text-xl font-bold text-ink">From the clubs</h2>
      <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
        {clubs.map((c) => (
          <li key={c.id} className="py-4">
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
              <span aria-hidden="true" className="size-2.5 flex-none rounded-full" style={{ backgroundColor: dotColour(c.club_color) }} />
              <Link to={`/clubs/${c.club_id}`} className="font-medium text-ink hover:underline">{c.club_name}</Link>
              <span aria-hidden="true">·</span>
              <time dateTime={c.news_date}>{formatDate(c.news_date, { year: true })}</time>
            </p>
            <p className="mt-1 font-semibold leading-snug text-ink">{c.title}</p>
            {c.excerpt && <p className="mt-1 text-[15px] leading-relaxed text-ink-muted">{c.excerpt}</p>}
          </li>
        ))}
      </ul>
      <p className="mt-4">
        <Link to="/contact?subject=club" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">Post your club’s news</Link>
      </p>
    </section>
  )
}
