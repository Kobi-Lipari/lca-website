// domain/meeting/email.ts
//
// The letter that asks everyone to join the annual meeting: its subject, its inbox line and its words, made from the
// meeting's saved details, and the Central day and time it is offered for sending (24 hours before the start for the
// invitation, 1 hour before for the reminder). Pure. The letter goes through the newsletter's own machinery (start,
// save, test, schedule), so its words are held to that letter's rules; every value is escaped here, and only the tags
// the letter keeps are written.
import { LCA_TIME_ZONE, lcaTimeToMs } from '../format/centralTime'
import { centralDayTime, toSendAt } from '../mail/sendLater'
import { DEFAULT_MEETING_TITLE, type MeetingDetails } from './details'

export type MeetingEmailKind = 'invite' | 'reminder'

/** How long before the start each kind is offered for sending, in hours. */
export const SEND_LEAD_HOURS: Record<MeetingEmailKind, number> = { invite: 24, reminder: 1 }

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The weekday, date and time of the start in Central time: "Sunday, September 5, 2027 at 4:30 PM Central". */
export function startWords(startsAt: string): string | null {
  const ms = lcaTimeToMs(`${startsAt}:00`)
  if (!Number.isFinite(ms)) return null
  const at = new Date(ms)
  const date = at.toLocaleDateString('en-US', { timeZone: LCA_TIME_ZONE, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const time = at.toLocaleTimeString('en-US', { timeZone: LCA_TIME_ZONE, hour: 'numeric', minute: '2-digit' })
  return `${date} at ${time} Central`
}

export interface MeetingEmail {
  subject: string
  preheader: string
  monthLabel: string
  bodyHtml: string
  /** The Central day ("2027-09-04") and time ("16:30") the send is offered for, or null with no start. */
  suggested: { day: string; time: string } | null
}

/** Whether the saved details can make the letter: a start and a join link are needed. */
export function canEmailMeeting(d: Partial<MeetingDetails>): boolean {
  return !!d.startsAt && !!d.joinUrl && startWords(d.startsAt) !== null
}

/** The letter for the details, or null when they cannot make it. */
export function meetingEmail(d: Partial<MeetingDetails>, kind: MeetingEmailKind): MeetingEmail | null {
  if (!canEmailMeeting(d)) return null
  const when = startWords(d.startsAt!)!
  const title = d.title || DEFAULT_MEETING_TITLE
  const lead = kind === 'invite' ? 'You are invited to' : 'Reminder:'
  const subject = (kind === 'invite' ? `${title}: ${when}` : `Reminder, ${title}: ${when}`).slice(0, 200)
  const startMs = lcaTimeToMs(`${d.startsAt}:00`)
  const sendAt = toSendAt(startMs - SEND_LEAD_HOURS[kind] * 3_600_000)
  const suggested = sendAt ? centralDayTime(sendAt) : null

  const details: string[] = []
  if (d.meetingId) details.push(`<li>Meeting ID: ${escapeHtml(d.meetingId)}</li>`)
  if (d.passcode) details.push(`<li>Passcode: ${escapeHtml(d.passcode)}</li>`)
  if (d.dialIn) details.push(`<li>Join by phone: ${escapeHtml(d.dialIn)}</li>`)
  const agenda = d.agenda
    ? d.agenda.split('\n').filter((line) => line.trim()).map((line) => `<p>${escapeHtml(line.trim())}</p>`).join('')
    : ''
  const bodyHtml = [
    `<h2>${escapeHtml(title)}</h2>`,
    `<p>${lead} the ${escapeHtml(title)} on <strong>${escapeHtml(when)}</strong>. It is open to all members and anyone interested in chess in Louisiana, and you can join online from anywhere.</p>`,
    `<p><a href="${escapeHtml(d.joinUrl!)}">Join the meeting</a></p>`,
    details.length ? `<p>If the link does not open, join from the meeting app with:</p><ul>${details.join('')}</ul>` : '',
    agenda ? `<h2>Agenda</h2>${agenda}` : '',
  ].join('')
  const monthLabel = new Date(startMs).toLocaleDateString('en-US', { timeZone: LCA_TIME_ZONE, month: 'long', year: 'numeric' })
  return { subject, preheader: `${when}. Join online.`.slice(0, 120), monthLabel, bodyHtml, suggested }
}
