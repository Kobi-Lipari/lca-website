// domain/events/manual.ts
//
// The fields of an external tournament added by hand, and the one rule that
// checks them. Pure code, read by the form and by the endpoint, so both say
// the same thing.

import { EMAIL_ADDRESS } from '../format/emailAddress'

export interface ManualEventInput {
  name: string
  start_date: string
  end_date: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
  rating_system: string | null
  eligibility: string | null
  contact: string | null
  link: string | null
}

export type ManualEventField = keyof ManualEventInput
export type ManualEventErrors = Partial<Record<ManualEventField, string>>

/** What a person may add: any state, or one state's events only. */
export type ManualScope = { kind: 'all' } | { kind: 'state'; state: string }

export const MANUAL_LIMITS: Record<ManualEventField, number> = {
  name: 120, start_date: 10, end_date: 10, organizer: 120, city: 80, state: 2,
  venue: 160, rating_system: 80, eligibility: 160, contact: 160, link: 300,
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

export function isRealDate(value: string): boolean {
  if (!DATE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** http or https only, so a link can never be a script address. */
export function isWebLink(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function text(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
}

export function validateManualEvent(
  raw: Record<string, unknown> | null,
  scope: ManualScope,
): { ok: true; value: ManualEventInput } | { ok: false; errors: ManualEventErrors } {
  const r = raw ?? {}
  const errors: ManualEventErrors = {}
  const opt = (k: ManualEventField): string | null => text(r[k]) || null
  const name = text(r.name)
  const start = text(r.start_date)
  const end = opt('end_date')
  const state = (opt('state') ?? '').toUpperCase() || null
  const link = opt('link')
  const contact = opt('contact')

  if (!name) errors.name = 'Enter the tournament title.'
  if (!start) errors.start_date = 'Enter the start date.'
  else if (!isRealDate(start)) errors.start_date = 'Enter the start date as a real date.'
  if (end) {
    if (!isRealDate(end)) errors.end_date = 'Enter the end date as a real date.'
    else if (!errors.start_date && end < start) errors.end_date = 'The end date cannot be before the start date.'
  }
  if (!opt('city')) errors.city = 'Enter the city.'
  if (!state) errors.state = 'Enter the two-letter state.'
  else if (!/^[A-Z]{2}$/.test(state)) errors.state = 'Enter the state as two letters, such as LA.'
  else if (scope.kind === 'state' && state !== scope.state) errors.state = `You can add events in ${scope.state} only.`
  if (!opt('organizer')) errors.organizer = 'Enter the organizer.'
  if (!link) errors.link = 'Enter the link to the event page.'
  else if (!isWebLink(link)) errors.link = 'Enter a link that starts with http:// or https://.'
  if (contact && contact.includes('@') && !EMAIL_ADDRESS.test(contact)) errors.contact = 'Enter a valid email address, or a phone number or name.'
  for (const k of Object.keys(MANUAL_LIMITS) as ManualEventField[]) {
    const v = k === 'name' ? name : k === 'state' ? state : text(r[k])
    if (v && v.length > MANUAL_LIMITS[k] && !errors[k]) errors[k] = `Use at most ${MANUAL_LIMITS[k]} characters.`
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      name, start_date: start, end_date: end, organizer: opt('organizer'), city: opt('city'), state,
      venue: opt('venue'), rating_system: opt('rating_system'), eligibility: opt('eligibility'), contact, link,
    },
  }
}
