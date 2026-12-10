// domain/meeting/details.ts
//
// The annual meeting's join details: what they are, what may be saved, and how each is cleaned. Pure and shared by the
// functions that save and serve them and by the admin form, so a value the form accepts is one the server accepts.
// Every field is optional and empty means "not posted yet": nothing about a meeting is held in the code.

/** The four details, each a short string; a field that is not filled in is absent from what the public sees. */
export interface MeetingDetails {
  /** The https link that joins the meeting. */
  joinUrl: string
  /** The meeting's number, for joining from the app by hand. */
  meetingId: string
  /** The code the app asks for when joining by number. */
  passcode: string
  /** The phone number to call in on. */
  dialIn: string
}

export const MEETING_FIELDS = ['joinUrl', 'meetingId', 'passcode', 'dialIn'] as const
export type MeetingField = (typeof MEETING_FIELDS)[number]

/** The most characters each field may hold. */
export const MEETING_LIMITS: Record<MeetingField, number> = { joinUrl: 300, meetingId: 30, passcode: 30, dialIn: 30 }

/** What each field is called in a refusal. */
export const MEETING_LABELS: Record<MeetingField, string> = {
  joinUrl: 'Join link',
  meetingId: 'Meeting ID',
  passcode: 'Passcode',
  dialIn: 'Dial-in number',
}

export const EMPTY_MEETING: MeetingDetails = { joinUrl: '', meetingId: '', passcode: '', dialIn: '' }

// Control characters (including line breaks and tabs) and the characters that open or shape markup.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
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
  if (!url.hostname.includes('.')) return `${label} must be a full web address starting with https://.`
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
  if (value.length > MEETING_LIMITS[field]) return { value: null, error: `${label} must be ${MEETING_LIMITS[field]} characters or fewer.` }
  if (CONTROL.test(value) || MARKUP.test(value)) return { value: null, error: `${label} must be plain text with no markup.` }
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
