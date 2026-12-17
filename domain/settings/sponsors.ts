// domain/settings/sponsors.ts
//
// The "Sponsors" group on Admin's Site settings page (sponsors in src/lib/features.ts): up to six sponsors and the
// two timings of the home page's "Next up" panel, kept as one row of site_settings under "setting.sponsors".
// Pure and shared by the function that saves and serves it, the admin form and the panel, so a value the form accepts
// is one the server accepts.
//
// Nothing here holds a sponsor: with no row, or no sponsor active today, the panel is exactly the event card.
// Dates are Louisiana days (Central), as everywhere else on the site; a sponsor shows from its first day through its
// last day.
import { LCA_TIME_ZONE } from '../format/centralTime'
import { OWN_LOGO_PATH } from './sponsorLogo'
import { isLevel, levelWords, showsInPanel, type SponsorLevel } from './sponsorLevels'

export const MAX_SPONSORS = 6

export const SPONSORS_LABEL = 'Sponsors'
export const SPONSORS_KEY = 'setting.sponsors'

/** The words on the card when an admin leaves the label empty. */
export const DEFAULT_SPONSOR_LABEL = 'Sponsor'

/** The seconds each card shows: the least, the most and what runs when nobody has set it. */
export const EVENT_SECONDS = { min: 8, max: 20, fallback: 10 } as const
export const SPONSOR_SECONDS = { min: 4, max: 12, fallback: 6 } as const

export const SPONSOR_LIMITS = { name: 80, link: 300, logo: 300, message: 90, label: 30 } as const

export const SPONSOR_FIELDS = ['name', 'link', 'logo', 'message', 'label', 'activeFrom', 'activeUntil', 'order'] as const

/** One sponsor as kept. Empty strings mean "not given". */
export interface Sponsor {
  name: string
  /** The sponsor's own web address, https only. */
  link: string
  /** An https address of the logo picture. */
  logo: string
  /** One short line, or empty. */
  message: string
  /** "Sponsor" or "Official sponsor", or any short word the admin chooses; empty means "Sponsor". */
  label: string
  /** First day it shows, "YYYY-MM-DD", or empty for no start. */
  activeFrom: string
  /** Last day it shows, "YYYY-MM-DD", or empty for no end. */
  activeUntil: string
  /** Lower numbers come first. */
  order: number
  /** The sponsorship level, or empty for not set (shown as before). Only some levels show in the home panel. */
  level: SponsorLevel
  /** The last day the sponsor shows in the panel, "YYYY-MM-DD", or empty for no end. */
  showUntil: string
}

/** The setting as kept. */
export interface SponsorSettings {
  eventSeconds: number
  sponsorSeconds: number
  /** On: each visitor sees the sponsors in a different order and the order numbers do not rank. Off (the default): by order number. */
  randomOrder: boolean
  /** The sponsorship package PDF's https address for the Become a sponsor page, or empty (no download shown). */
  packageUrl: string
  sponsors: Sponsor[]
}

/** What a visitor's browser needs of one active sponsor. */
export interface PublicSponsor {
  name: string
  link: string
  logo: string
  message: string
  label: string
}

/** What the public answer carries, only when at least one sponsor is active. */
export interface PublicSponsors {
  eventSeconds: number
  sponsorSeconds: number
  /** Whether the visitor's browser shuffles the sponsors once when the panel first draws. */
  randomOrder: boolean
  items: PublicSponsor[]
}

export const EMPTY_SPONSOR_SETTINGS: SponsorSettings = { eventSeconds: EVENT_SECONDS.fallback, sponsorSeconds: SPONSOR_SECONDS.fallback, randomOrder: false, packageUrl: '', sponsors: [] }

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
const MARKUP = /[<>]/

function realDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (y < 2000 || y > 2100) return false
  const at = new Date(Date.UTC(y, mo - 1, d))
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d
}

/** Why an address is not allowed, or null. Only https, no spaces, no markup, no user name or password. */
export function httpsProblem(value: string): string | null {
  if (CONTROL.test(value) || /\s/.test(value) || MARKUP.test(value) || /["'`\\]/.test(value)) return 'must be a plain web address with no spaces or markup'
  let url: URL
  try { url = new URL(value) } catch { return 'must be a full web address starting with https://' }
  if (url.protocol !== 'https:' || !/^https:\/\//i.test(value)) return 'must start with https://'
  if (url.username || url.password) return 'must not contain a user name or password'
  if (!url.hostname.includes('.')) return 'must be a full web address starting with https://'
  return null
}

/** Why a line of words is not allowed, or null. */
function wordsProblem(value: string): string | null {
  return CONTROL.test(value) || MARKUP.test(value) ? 'must be plain words, with no markup or line breaks' : null
}

function text(input: Record<string, unknown>, field: string): string | null {
  const given = input[field]
  if (given === undefined || given === null) return ''
  return typeof given === 'string' ? given.trim() : null
}

/** One sponsor cleaned: the sponsor, or the first message to show. `n` is its place on the page, counted from 1. */
export function cleanSponsor(raw: unknown, n: number): { value: Sponsor; error: null } | { value: null; error: string } {
  const who = `Sponsor ${n}`
  const fail = (error: string) => ({ value: null, error: `${who}: ${error}` }) as const
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail('this entry is not filled in.')
  const input = raw as Record<string, unknown>
  const out: Sponsor = { name: '', link: '', logo: '', message: '', label: '', activeFrom: '', activeUntil: '', order: n, level: '', showUntil: '' }
  for (const field of ['name', 'link', 'logo', 'message', 'label', 'activeFrom', 'activeUntil', 'showUntil'] as const) {
    const got = text(input, field)
    if (got === null) return fail(`${field} must be text.`)
    out[field] = got
  }
  const level = text(input, 'level')
  if (level === null || (level !== '' && !isLevel(level))) return fail('choose one of the levels in the list.')
  out.level = level as SponsorLevel
  if (input.order !== undefined && input.order !== null) {
    const o = input.order
    if (typeof o !== 'number' || !Number.isInteger(o) || o < 0 || o > 99) return fail('the order must be a whole number from 0 to 99.')
    out.order = o
  }
  if (!out.name) return fail('give the sponsor\'s name.')
  for (const field of ['name', 'link', 'logo', 'message', 'label'] as const) {
    if (out[field].length > SPONSOR_LIMITS[field]) return fail(`${field} must be ${SPONSOR_LIMITS[field]} characters or fewer.`)
  }
  const plain = wordsProblem(out.name) ?? null
  if (plain) return fail(`the name ${plain}.`)
  if (!out.link) return fail('give the sponsor\'s web address.')
  const linkProblem = httpsProblem(out.link)
  if (linkProblem) return fail(`the link ${linkProblem}.`)
  if (!out.logo) return fail('give the address of the logo picture.')
  // A picture uploaded here is kept at the site's own address; any other logo must be an https address.
  const logoProblem = OWN_LOGO_PATH.test(out.logo) ? null : httpsProblem(out.logo)
  if (logoProblem) return fail(`the logo address ${logoProblem}.`)
  const messageProblem = wordsProblem(out.message)
  if (messageProblem) return fail(`the message ${messageProblem}.`)
  const labelProblem = wordsProblem(out.label)
  if (labelProblem) return fail(`the label ${labelProblem}.`)
  for (const field of ['activeFrom', 'activeUntil'] as const) {
    if (out[field] && !realDate(out[field])) return fail(`${field === 'activeFrom' ? 'the first day' : 'the last day'} must be a real day.`)
  }
  if (out.showUntil && !realDate(out.showUntil)) return fail('the show until day must be a real day.')
  if (out.activeFrom && out.activeUntil && out.activeUntil < out.activeFrom) return fail('the last day comes before the first day.')
  return { value: out, error: null }
}

function seconds(raw: unknown, range: { min: number; max: number; fallback: number }, what: string): { value: number; error: null } | { value: null; error: string } {
  if (raw === undefined || raw === null) return { value: range.fallback, error: null }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < range.min || raw > range.max) {
    return { value: null, error: `${what} must be a whole number from ${range.min} to ${range.max}.` }
  }
  return { value: raw, error: null }
}

/** The whole setting cleaned: the value, or the first message to show. At most MAX_SPONSORS; the list is put in order. */
export function cleanSponsorSettings(raw: unknown): { value: SponsorSettings; error: null } | { value: null; error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { value: null, error: 'The sponsors are not filled in.' }
  const input = raw as Record<string, unknown>
  const event = seconds(input.eventSeconds, EVENT_SECONDS, 'Seconds for the event card')
  if (event.error !== null) return { value: null, error: event.error }
  const sponsor = seconds(input.sponsorSeconds, SPONSOR_SECONDS, 'Seconds for each sponsor')
  if (sponsor.error !== null) return { value: null, error: sponsor.error }
  if (input.randomOrder !== undefined && input.randomOrder !== null && typeof input.randomOrder !== 'boolean') return { value: null, error: 'Random order must be on or off.' }
  const randomOrder = input.randomOrder === true
  const given = input.packageUrl === undefined || input.packageUrl === null ? '' : input.packageUrl
  if (typeof given !== 'string') return { value: null, error: 'The package address must be text.' }
  const packageUrl = given.trim()
  if (packageUrl.length > SPONSOR_LIMITS.link) return { value: null, error: `The package address must be ${SPONSOR_LIMITS.link} characters or fewer.` }
  const packageProblem = packageUrl ? httpsProblem(packageUrl) : null
  if (packageProblem) return { value: null, error: `The package address ${packageProblem}.` }
  const list = input.sponsors ?? []
  if (!Array.isArray(list)) return { value: null, error: 'The sponsors must be a list.' }
  if (list.length > MAX_SPONSORS) return { value: null, error: `Add at most ${MAX_SPONSORS} sponsors.` }
  const sponsors: Sponsor[] = []
  for (let i = 0; i < list.length; i++) {
    const one = cleanSponsor(list[i], i + 1)
    if (one.value === null) return { value: null, error: one.error }
    sponsors.push(one.value)
  }
  // A stable sort: the same order number keeps the order the admin typed them in.
  sponsors.sort((a, b) => a.order - b.order)
  return { value: { eventSeconds: event.value, sponsorSeconds: sponsor.value, randomOrder, packageUrl, sponsors }, error: null }
}

/** A stored value read back, or null when it is not one this setting can hold. */
export function parseSponsorSettings(raw: string): SponsorSettings | null {
  try {
    return cleanSponsorSettings(JSON.parse(raw)).value
  } catch {
    return null
  }
}

/** Today's day in Louisiana, "YYYY-MM-DD". */
export function lcaToday(nowMs: number = Date.now()): string {
  return new Date(nowMs).toLocaleDateString('en-CA', { timeZone: LCA_TIME_ZONE })
}

/** Whether a sponsor shows on a day: from its first day through its last day, either end open when empty. */
export function sponsorActive(sponsor: Pick<Sponsor, 'activeFrom' | 'activeUntil'>, today: string): boolean {
  if (sponsor.activeFrom && today < sponsor.activeFrom) return false
  if (sponsor.activeUntil && today > sponsor.activeUntil) return false
  return true
}

/** What the public answer carries: the active sponsors in order and the timings, or null when none is active. */
export function publicSponsors(settings: SponsorSettings | null, nowMs: number = Date.now()): PublicSponsors | null {
  if (!settings) return null
  const today = lcaToday(nowMs)
  const items = settings.sponsors
    .filter((s) => sponsorActive(s, today) && showsInPanel(s, today))
    .map((s) => ({ name: s.name, link: s.link, logo: s.logo, message: s.message, label: s.label || DEFAULT_SPONSOR_LABEL }))
  return items.length === 0 ? null : { eventSeconds: settings.eventSeconds, sponsorSeconds: settings.sponsorSeconds, randomOrder: settings.randomOrder, items }
}

/** The setting in one line for the admin log. */
export function sponsorsWords(settings: SponsorSettings | null): string {
  if (!settings || settings.sponsors.length === 0) return 'No sponsors'
  const names = settings.sponsors.map((s) => (s.level ? `${s.name} (${levelWords(s.level)})` : s.name) + (s.showUntil ? ` until ${s.showUntil}` : '')).join(', ')
  return `${settings.sponsors.length === 1 ? '1 sponsor' : `${settings.sponsors.length} sponsors`}: ${names}; event ${settings.eventSeconds} seconds, each sponsor ${settings.sponsorSeconds} seconds${settings.randomOrder ? ', random order' : ''}${settings.packageUrl ? '; package PDF set' : ''}`
}
