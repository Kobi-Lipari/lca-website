// domain/settings/orgDetails.ts
//
// The "Organization details" setting on Admin's Site settings page: the association's legal name, its status line, its
// mailing address, a contact email and an optional phone, kept as one row of site_settings under "setting.orgDetails".
// Pure and shared by the function that saves and serves it and by the admin form and the pages that draw it, so a value
// the form accepts is one the server accepts.
//
// Every field is optional and an empty field is simply not drawn: the public site shows no placeholder for a detail
// nobody has entered. Nothing here invents a value. The status line is whatever the board enters (for example how the
// association is organized for tax purposes); the site never fills it in for them.

export interface OrgDetails {
  /** The name the copyright line uses; empty means the name the site already uses. */
  legalName: string
  /** One plain line on the association's status, entered by the board, or empty. */
  statusLine: string
  /** The mailing address, up to four lines, or empty. */
  mailingAddress: string
  /** A contact email address, or empty. */
  contactEmail: string
  /** A phone number, or empty. */
  phone: string
}

export const ORG_DETAILS_FIELDS = ['legalName', 'statusLine', 'mailingAddress', 'contactEmail', 'phone'] as const
export type OrgDetailsField = (typeof ORG_DETAILS_FIELDS)[number]

export const ORG_DETAILS_LIMITS: Record<OrgDetailsField, number> = {
  legalName: 120,
  statusLine: 200,
  mailingAddress: 240,
  contactEmail: 120,
  phone: 30,
}

/** The most lines a mailing address may have. */
export const MAX_ADDRESS_LINES = 4

export const ORG_DETAILS_LABEL = 'Organization details'

/** The name the copyright line has always used. */
export const DEFAULT_ORG_NAME = 'Louisiana Chess Association'

export const EMPTY_ORG_DETAILS: OrgDetails = { legalName: '', statusLine: '', mailingAddress: '', contactEmail: '', phone: '' }

export const ORG_DETAILS_FIELD_LABELS: Record<OrgDetailsField, string> = {
  legalName: 'Legal name',
  statusLine: 'Status line',
  mailingAddress: 'Mailing address',
  contactEmail: 'Contact email',
  phone: 'Phone',
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/
const MARKUP = /[<>]/
const EMAIL = /^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]+$/
const PHONE = /^[0-9+().\-\s]+(?:\s*(?:x|ext\.?)\s*\d+)?$/i

/** One value cleaned: the saved value, or the first message to show. Every field may be empty. */
export function cleanOrgDetails(raw: unknown): { value: OrgDetails; error: null } | { value: null; error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { value: null, error: 'The organization details must be an object.' }
  const input = raw as Record<string, unknown>
  const out: OrgDetails = { ...EMPTY_ORG_DETAILS }
  for (const field of ORG_DETAILS_FIELDS) {
    const given = input[field]
    if (given === undefined || given === null) continue
    if (typeof given !== 'string') return { value: null, error: `${ORG_DETAILS_FIELD_LABELS[field]} must be text.` }
    // A mailing address keeps its line breaks, one per line, with blank lines dropped; every other field is one line.
    out[field] = field === 'mailingAddress'
      ? given.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim()).filter(Boolean).join('\n')
      : given.trim()
  }
  for (const field of ORG_DETAILS_FIELDS) {
    const label = ORG_DETAILS_FIELD_LABELS[field]
    const value = out[field]
    if (value.length > ORG_DETAILS_LIMITS[field]) return { value: null, error: `${label} must be ${ORG_DETAILS_LIMITS[field]} characters or fewer.` }
    if (CONTROL.test(value) || MARKUP.test(value)) return { value: null, error: `${label} must be plain words, with no markup.` }
    if (field !== 'mailingAddress' && value.includes('\n')) return { value: null, error: `${label} must be one line.` }
  }
  if (out.mailingAddress.split('\n').filter(Boolean).length > MAX_ADDRESS_LINES) {
    return { value: null, error: `Mailing address may have at most ${MAX_ADDRESS_LINES} lines.` }
  }
  if (out.contactEmail && !EMAIL.test(out.contactEmail)) return { value: null, error: 'Contact email must be an email address, such as name@example.org.' }
  if (out.phone && (!PHONE.test(out.phone) || !/\d{7}/.test(out.phone.replace(/\D/g, '')))) {
    return { value: null, error: 'Phone must be a phone number, with at least seven digits.' }
  }
  return { value: out, error: null }
}

/** A stored value read back, or null when it is not one this setting can hold. */
export function parseOrgDetails(raw: string): OrgDetails | null {
  try {
    return cleanOrgDetails(JSON.parse(raw)).value
  } catch {
    return null
  }
}

/** Whether nothing is filled in. */
export function orgDetailsEmpty(details: OrgDetails | null | undefined): boolean {
  return !details || ORG_DETAILS_FIELDS.every((field) => !details[field])
}

/** The name the copyright line draws: the legal name when given, otherwise the name the site already uses. */
export function orgName(details: OrgDetails | null | undefined): string {
  return details?.legalName ? details.legalName : DEFAULT_ORG_NAME
}

/** The value in one line, for the admin log: the fields that are filled, by name; values stay out of the log. */
export function orgDetailsWords(details: OrgDetails | null): string {
  if (!details || orgDetailsEmpty(details)) return 'Not set'
  return ORG_DETAILS_FIELDS.filter((field) => details[field]).map((field) => ORG_DETAILS_FIELD_LABELS[field].toLowerCase()).join(', ')
}
