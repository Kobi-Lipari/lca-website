// domain/meeting/details.ts
//
// The annual meeting's join details: what they are, what may be saved, and how each is cleaned. Pure and shared by the
// functions that save and serve them and by the admin form, so a value the form accepts is one the server accepts.
// Every field is optional and empty means "not posted yet": nothing about a meeting is held in the code.
import { lcaTimeToMs } from '../format/centralTime'

/** Everything an editor sets for the meeting page, each a short string; a field that is not filled in is absent from what the public sees. */
export interface MeetingDetails {
  /** The https link that joins the meeting, on zoom.us or zoomgov.com. */
  joinUrl: string
  /** The meeting's number, for joining from the app by hand. */
  meetingId: string
  /** The code the app asks for when joining by number. */
  passcode: string
  /** The phone number to call in on. */
  dialIn: string
  /** The page's title; blank gives DEFAULT_MEETING_TITLE. */
  title: string
  /** One short line under the title; blank gives DEFAULT_MEETING_INTRO. */
  intro: string
  /** When it starts, Central time, as "YYYY-MM-DD HH:MM". */
  startsAt: string
  /** How long it runs, in minutes; blank gives DEFAULT_MEETING_MINUTES once there is a start. */
  lengthMinutes: string
  /** A note on the agenda, plain words, lines kept. */
  agenda: string
  /** How many hours before the start the site-wide banner appears; blank gives DEFAULT_BANNER_LEAD_HOURS. */
  bannerLeadHours: string
  /** "off" keeps the banner from showing at all; blank shows it. */
  banner: string
}

export const MEETING_FIELDS = ['title', 'intro', 'startsAt', 'lengthMinutes', 'agenda', 'joinUrl', 'meetingId', 'passcode', 'dialIn', 'bannerLeadHours', 'banner'] as const
export type MeetingField = (typeof MEETING_FIELDS)[number]

/** The most characters each field may hold. */
export const MEETING_LIMITS: Record<MeetingField, number> = {
  title: 80, intro: 200, startsAt: 16, lengthMinutes: 3, agenda: 1500, joinUrl: 300, meetingId: 30, passcode: 30, dialIn: 30, bannerLeadHours: 3, banner: 3,
}

/** What each field is called in a refusal. */
export const MEETING_LABELS: Record<MeetingField, string> = {
  title: 'Page title',
  intro: 'Intro line',
  startsAt: 'Start',
  lengthMinutes: 'Length',
  agenda: 'Agenda note',
  joinUrl: 'Join link',
  meetingId: 'Meeting ID',
  passcode: 'Passcode',
  dialIn: 'Dial-in number',
  bannerLeadHours: 'Banner lead time',
  banner: 'Banner',
}

export const EMPTY_MEETING: MeetingDetails = {
  title: '', intro: '', startsAt: '', lengthMinutes: '', agenda: '', joinUrl: '', meetingId: '', passcode: '', dialIn: '', bannerLeadHours: '', banner: '',
}

/** What the page says while a field is blank. */
export const DEFAULT_MEETING_TITLE = 'Annual business meeting'
export const DEFAULT_MEETING_INTRO = 'Open to all members and anyone interested in chess in Louisiana. Join online from anywhere in the state.'
export const DEFAULT_MEETING_MINUTES = 120
export const DEFAULT_BANNER_LEAD_HOURS = 24
/** How long after the meeting ends the banner stays up. */
export const BANNER_AFTER_END_MINUTES = 120

/** The hosts a join link may be on, each with its subdomains. */
const JOIN_HOSTS = ['zoom.us', 'zoomgov.com']

// Control characters (including line breaks and tabs) and the characters that open or shape markup.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
// eslint-disable-next-line no-control-regex
const CONTROL_BUT_LINES = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/
const MARKUP = /[<>]/
const PHONE = /^\+?[0-9][0-9 ().-]{5,}$/

/** The join link, or a message: https only, no sign-in details, no spaces or markup, within the limit. */
function checkUrl(value: string): string | null {
  const label = MEETING_LABELS.joinUrl
  if (value.length > MEETING_LIMITS.joinUrl) return `${label} must be ${MEETING_LIMITS.joinUrl} characters or fewer.`
  if (CONTROL.test(value) || /\s/.test(value) || MARKUP.test(value) || /["'`\\]/.test(value)) {
    return `${label} must be a plain web address with no spaces or markup.`
  }
  let url: URL
  try { url = new URL(value) } catch { return `${label} must be a full web address starting with https://.` }
  if (url.protocol !== 'https:' || !/^https:\/\//i.test(value)) return `${label} must start with https://.`
  if (url.username || url.password) return `${label} must not contain a user name or password.`
  const host = url.hostname.toLowerCase()
  if (!JOIN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return `${label} must be a zoom.us or zoomgov.com address.`
  return null
}

/** One field cleaned: the trimmed text and no message, or a message. Empty is allowed, and clears the field. */
export function cleanMeetingField(field: MeetingField, raw: unknown): { value: string; error: null } | { value: null; error: string } {
  if (raw === null || raw === undefined) return { value: '', error: null }
  if (typeof raw !== 'string') return { value: null, error: `${MEETING_LABELS[field]} must be text.` }
  const value = raw.trim()
  if (!value) return { value: '', error: null }
  const label = MEETING_LABELS[field]
  if (field === 'joinUrl') {
    const error = checkUrl(value)
    return error ? { value: null, error } : { value, error: null }
  }
  if (field === 'startsAt') {
    const at = cleanStart(value)
    return at ? { value: at, error: null } : { value: null, error: `${label} must be a real date and time.` }
  }
  if (field === 'lengthMinutes') {
    return /^\d{1,3}$/.test(value) && Number(value) >= 15 && Number(value) <= 720
      ? { value: String(Number(value)), error: null }
      : { value: null, error: `${label} must be from 15 to 720 minutes.` }
  }
  if (field === 'bannerLeadHours') {
    return /^\d{1,3}$/.test(value) && Number(value) >= 1 && Number(value) <= 168
      ? { value: String(Number(value)), error: null }
      : { value: null, error: `${label} must be from 1 to 168 hours.` }
  }
  if (field === 'banner') return value === 'off' ? { value, error: null } : { value: null, error: `${label} must be left blank or set to off.` }
  // The agenda keeps its line breaks; every other text field is one line.
  const text = field === 'agenda' ? value.replace(/\r\n?/g, '\n') : value
  if (text.length > MEETING_LIMITS[field]) return { value: null, error: `${label} must be ${MEETING_LIMITS[field]} characters or fewer.` }
  if ((field === 'agenda' ? CONTROL_BUT_LINES : CONTROL).test(text) || MARKUP.test(text)) return { value: null, error: `${label} must be plain text with no markup.` }
  if (field === 'agenda') return { value: text, error: null }
  if (field === 'dialIn' && !PHONE.test(value)) return { value: null, error: `${label} must be a phone number, such as +1 555 010 0000.` }
  return { value, error: null }
}

/**
 * A whole body cleaned. Every field is read (an absent one is cleared, since the form always sends all four);
 * anything else in the body is ignored. Returns the details, or the first message.
 */
export function cleanMeetingDetails(body: unknown): { details: MeetingDetails; error: null } | { details: null; error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { details: null, error: 'Send the meeting details as an object.' }
  const out: MeetingDetails = { ...EMPTY_MEETING }
  for (const field of MEETING_FIELDS) {
    const r = cleanMeetingField(field, (body as Record<string, unknown>)[field])
    if (r.error !== null) return { details: null, error: r.error }
    out[field] = r.value
  }
  return { details: out, error: null }
}

/** The details that are filled in, and only those, which is all the public page ever receives. */
export function filledMeetingDetails(details: Partial<MeetingDetails>): Partial<MeetingDetails> {
  const out: Partial<MeetingDetails> = {}
  for (const field of MEETING_FIELDS) {
    const v = details[field]
    if (typeof v === 'string' && v.trim()) out[field] = v
  }
  return out
}

/** The digits of a phone number or meeting ID, for a tel: link. */
export const digitsOf = (value: string): string => value.replace(/\D/g, '')

/** A start as typed ("2026-09-06T16:30" or with a space) in the stored form "2026-09-06 16:30", or null when it is not a real date and time. */
function cleanStart(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(value)
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || t.getUTCHours() !== h || t.getUTCMinutes() !== mi) return null
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`
}

/** The meeting's times as instants, or null for a meeting with no start: when it starts, when it ends, and when the banner shows and goes. */
export function meetingWindow(d: Partial<MeetingDetails>): { startMs: number; endMs: number; bannerFromMs: number; bannerUntilMs: number } | null {
  if (!d.startsAt) return null
  const startMs = lcaTimeToMs(`${d.startsAt}:00`)
  if (!Number.isFinite(startMs)) return null
  const minutes = d.lengthMinutes ? Number(d.lengthMinutes) : DEFAULT_MEETING_MINUTES
  const lead = d.bannerLeadHours ? Number(d.bannerLeadHours) : DEFAULT_BANNER_LEAD_HOURS
  const endMs = startMs + minutes * 60_000
  return { startMs, endMs, bannerFromMs: startMs - lead * 3_600_000, bannerUntilMs: endMs + BANNER_AFTER_END_MINUTES * 60_000 }
}

/** Whether the site-wide banner shows at the instant: a start, a join link, the banner not turned off, and now inside its window. */
export function meetingBannerShows(d: Partial<MeetingDetails>, nowMs: number): boolean {
  const w = meetingWindow(d)
  return !!w && !!d.joinUrl && d.banner !== 'off' && nowMs >= w.bannerFromMs && nowMs < w.bannerUntilMs
}
