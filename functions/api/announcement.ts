import type { Env } from '../types'
import { jsonResponse, handleOptions } from '../utils/response'
import { hasPassed } from '../utils/time'
import { DEFAULT_MEETING_TITLE, meetingBannerShows, meetingWindow } from '../../domain/meeting/details'
import { readMeetingDetails } from '../utils/admin/meetingDetails'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export interface AnnouncementRow {
  id: string
  message: string
  link_url: string | null
  link_label: string | null
  tone: string
  size: string
  starts_at: string | null
  ends_at: string | null
}

/**
 * Every banner that should be on screen right now.
 *
 * Returns a list because two things can need saying at once — the case that
 * retired the old singleton. The date window is applied here rather than in
 * the browser so a banner cannot outlive its event just because someone left
 * a tab open.
 *
 * A banner with neither message nor link label would render as an empty bar,
 * so those are filtered out. The legacy row stores a single space as its
 * message and carries all its text in the link label, which is why the check
 * is "either", not "message".
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { results } = await context.env.DB.prepare(
    `SELECT id, message, link_url, link_label, tone, size, starts_at, ends_at
       FROM site_announcements
      WHERE enabled = 1
      ORDER BY sort_order ASC, updated_at DESC`,
  ).all<AnnouncementRow>()

  // A banner's start and end are typed as Louisiana wall-clock time and kept
  // with no zone (utils/time reads them, with a space or a "T"). Comparing
  // them in SQL with datetime('now'), which is UTC, put every banner up and
  // took it down five or six hours early. They are compared here as instants
  // rather than as text, so a banner timed inside the hour that repeats when
  // the clocks go back does not come down and go up again.
  const now = Date.now()
  const announcements = (results ?? [])
    .filter((r) => (!r.starts_at || hasPassed(r.starts_at, now)) && !hasPassed(r.ends_at, now))
    .filter((r) => r.message.trim() || r.link_label?.trim())
    .map((r) => ({
      id: r.id,
      message: r.message,
      linkUrl: r.link_url,
      linkLabel: r.link_label,
      tone: r.tone,
      size: r.size,
    }))

  // The annual meeting's own banner (the meeting page's Admin form): from the chosen time before the start, 24 hours
  // by default, to two hours after the end, a gold banner with a Join link. Judged here, from the saved details and
  // the server's clock, so it comes down by itself and never waits on a browser; nothing is stored as a banner row.
  const meeting = await readMeetingDetails(context.env.DB)
  if (meetingBannerShows(meeting, now)) {
    const when = new Date(meetingWindow(meeting)!.startMs).toLocaleString('en-US', {
      timeZone: 'America/Chicago', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
    })
    announcements.push({
      id: 'meeting-banner',
      message: `${meeting.title || DEFAULT_MEETING_TITLE}: ${when} Central.`,
      linkUrl: meeting.joinUrl,
      linkLabel: 'Join the meeting',
      tone: 'gold',
      size: 'default',
    })
  }

  return jsonResponse({ announcements })
}
