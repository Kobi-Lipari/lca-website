// src/areas/governance/components/NextMeetingCard.tsx
//
// The top of the Annual meeting page (governanceTidy): the next meeting's date and time, and its place or link, from
// Admin's Site settings ("Next annual meeting", read through GET /api/site-settings). With none set, or with a date
// that has passed, the page says when the meeting is usually held and how the date is announced.
import { Calendar, Clock, ExternalLink, MapPin } from 'lucide-react'
import {
  NO_MEETING_WORDS,
  nextMeetingDateWords,
  nextMeetingPassed,
  nextMeetingTimeWords,
} from '@domain/settings/nextMeeting'
import { useHeritageHook } from '@/contexts/heritage-layout'
import { useNextMeeting } from '@/lib/siteSettings'

export function NextMeetingCard() {
  const hook = useHeritageHook()
  const { state, meeting } = useNextMeeting()
  const upcoming = meeting && !nextMeetingPassed(meeting) ? meeting : null
  return (
    <div data-heritage={hook('card')} data-slot="next-meeting" className="mb-5 rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">Next meeting</h2>
      {state === 'loading' ? (
        <p role="status" className="mt-2 min-h-6 text-sm text-muted-foreground">Loading the meeting date…</p>
      ) : upcoming ? (
        <ul className="mt-3 space-y-2 text-base text-ink">
          <li className="flex items-start gap-2">
            <Calendar className="mt-0.5 size-5 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
            <span><span className="sr-only">Date: </span>{nextMeetingDateWords(upcoming.date)}</span>
          </li>
          {upcoming.time && (
            <li className="flex items-start gap-2">
              <Clock className="mt-0.5 size-5 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
              <span><span className="sr-only">Time: </span>{nextMeetingTimeWords(upcoming.time)}</span>
            </li>
          )}
          {upcoming.place && (
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-5 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
              <span><span className="sr-only">Place: </span>{upcoming.place}</span>
            </li>
          )}
          {upcoming.link && (
            <li>
              <a
                href={upcoming.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 font-medium text-ink underline underline-offset-2"
              >
                Meeting link
                <ExternalLink className="size-4" aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          )}
        </ul>
      ) : (
        <p className="mt-2 text-base text-ink">{NO_MEETING_WORDS}</p>
      )}
    </div>
  )
}
