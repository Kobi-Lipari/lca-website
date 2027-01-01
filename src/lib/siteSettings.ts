// src/lib/siteSettings.ts
//
// What Admin's Site settings say the pages should draw (GET /api/site-settings), for the settings the browser draws.
// While the siteSettings switch is off nothing is fetched and every answer is the build switch's, exactly as before.
// With it on, the settings are read once when a page first asks, and each answer is the build switch and the setting
// together: a setting can take away what its build switch allows, never add what it does not. Until the answer comes,
// and if it never does, the build switch's value stands. The server enforces each setting on its own; this only keeps
// the pages in step with it.
import { useSyncExternalStore } from 'react'
import { FEATURES } from '@/lib/features'
import type { NextMeeting } from '@domain/settings/nextMeeting'
import type { PublicSiteSettingsResponse } from '@domain/contracts/siteSettings'
import type { PublicSponsors } from '@domain/settings/sponsors'
import type { PageNoteName } from '@domain/settings/pageNotes'

export type DrawnSwitch = 'repEvents' | 'memberImport' | 'feedStaleNote' | 'instagram'
export type DrawnPerEvent = 'eventDayCard' | 'live'

let settings: PublicSiteSettingsResponse | null = null
let asked = false
/** Whether the first read has finished, by an answer or by failing. */
let settled = false
const listeners = new Set<() => void>()

const perEvent = (part: unknown): boolean => {
  if (typeof part !== 'object' || part === null) return false
  const { value, events } = part as { value?: unknown; events?: unknown }
  return typeof value === 'string' && Array.isArray(events) && events.every((id) => typeof id === 'string')
}

/**
 * Whether an answer has the settings' shape. Anything else (a page in its place, another endpoint's answer) counts as
 * no answer, so each build switch stands rather than a missing setting reading as off.
 */
export function isSiteSettingsAnswer(answer: unknown): answer is PublicSiteSettingsResponse {
  if (typeof answer !== 'object' || answer === null) return false
  const read = answer as Record<string, unknown>
  const switches: DrawnSwitch[] = ['repEvents', 'memberImport', 'feedStaleNote', 'instagram']
  return switches.every((name) => typeof read[name] === 'boolean') && perEvent(read.eventDayCard) && perEvent(read.live)
}

function ask(): void {
  if (asked || !(FEATURES.siteSettings || FEATURES.governanceTidy || FEATURES.sponsors) || typeof fetch !== 'function') return
  asked = true
  const done = () => {
    settled = true
    for (const listener of listeners) listener()
  }
  fetch('/api/site-settings')
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
    .then((answer) => {
      if (isSiteSettingsAnswer(answer)) settings = answer
      done()
    })
    .catch(done)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  ask()
  return () => listeners.delete(listener)
}

const snapshot = () => settings

/** Each drawn switch's build switch. For repEvents the page draws a rep's way in, which selfServeAdmin shows. */
const BUILD: Record<DrawnSwitch, () => boolean> = {
  repEvents: () => FEATURES.selfServeAdmin,
  memberImport: () => FEATURES.memberImport,
  feedStaleNote: () => FEATURES.feedStaleNote,
  instagram: () => FEATURES.instagram,
}

const PER_EVENT_BUILD: Record<DrawnPerEvent, () => boolean> = {
  eventDayCard: () => FEATURES.eventDayCard,
  live: () => FEATURES.newLive,
}

/** A drawn switch as it works now. */
export function siteSwitchOn(name: DrawnSwitch, read: PublicSiteSettingsResponse | null): boolean {
  if (!BUILD[name]()) return false
  if (!FEATURES.siteSettings || !read) return true
  return read[name]
}

/**
 * Whether Admin's Site settings leave a drawn switch on, its build switch aside: for a part a caller draws only when
 * the build switch is on, so the part itself never asks the build switch again.
 */
export function siteAllows(name: DrawnSwitch, read: PublicSiteSettingsResponse | null): boolean {
  if (!FEATURES.siteSettings || !read) return true
  return read[name]
}

/** A setting chosen per event as it works now for one event, or for the site as a whole with no event named. */
export function siteEventOn(name: DrawnPerEvent, tournamentId: string | null, read: PublicSiteSettingsResponse | null): boolean {
  if (!PER_EVENT_BUILD[name]()) return false
  if (!FEATURES.siteSettings || !read) return true
  const { value, events } = read[name]
  if (value === 'all') return true
  if (value !== 'chosen') return false
  return tournamentId === null ? events.length > 0 : events.includes(tournamentId)
}

/**
 * Whether the Results button on the new Tournaments page is shown. Unlike the other switches it starts off: until
 * the settings are read, and when they cannot be, the button stays hidden (a saved answer from before the setting
 * existed has no word for it, which also reads as off).
 */
export function resultsButtonOn(read: PublicSiteSettingsResponse | null): boolean {
  return FEATURES.siteSettings && read?.tournamentResults === true
}

/** The Results button's setting, kept in step with Admin's Site settings. */
export function useResultsButton(): boolean {
  return resultsButtonOn(useSiteSettingsRead())
}

/** The settings as last read, re-drawing the component when they arrive. */
export function useSiteSettingsRead(): PublicSiteSettingsResponse | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

/** Whether Admin's Site settings leave a drawn switch on, its build switch aside (siteAllows). */
export function useSiteAllows(name: DrawnSwitch): boolean {
  return siteAllows(name, useSiteSettingsRead())
}

/** A drawn switch, kept in step with Admin's Site settings. */
export function useSiteSwitch(name: DrawnSwitch): boolean {
  return siteSwitchOn(name, useSiteSettingsRead())
}

/** A setting chosen per event, for one event (or any event, with null). */
export function useSiteEventSetting(name: DrawnPerEvent, tournamentId: string | null): boolean {
  return siteEventOn(name, tournamentId, useSiteSettingsRead())
}

const settledSnapshot = () => settled

/**
 * Whether Admin's Site settings require an LCA membership at entry and sell it with the entry (joinAndEnter): null
 * until the first read ends. Off when the settings cannot be read; the server decides either way.
 */
export function useJoinAndEnter(): boolean | null {
  const read = useSiteSettingsRead()
  const done = useSyncExternalStore(subscribe, settledSnapshot, settledSnapshot)
  if (!FEATURES.siteSettings) return false
  return read ? read.joinAndEnter === true : done ? false : null
}

/**
 * The next annual meeting (governanceTidy): 'loading' until the first read ends, then 'ready' with the meeting, or null
 * when none is set, the answer has none, or it could not be read. Past meetings are the page's to ignore.
 */
export function useNextMeeting(): { state: 'loading' | 'ready'; meeting: NextMeeting | null } {
  const read = useSiteSettingsRead()
  const done = useSyncExternalStore(subscribe, settledSnapshot, settledSnapshot)
  if (!FEATURES.governanceTidy) return { state: 'ready', meeting: null }
  return { state: done ? 'ready' : 'loading', meeting: read?.nextMeeting ?? null }
}

/**
 * The active sponsors and the panel's timings (sponsors), or null: while the switch is off, until the first read ends,
 * when the answer has none (no sponsor is active) and when it could not be read. Then the panel is the event card alone.
 */
export function useSponsors(): PublicSponsors | null {
  const read = useSiteSettingsRead()
  if (!FEATURES.sponsors) return null
  return read?.sponsors ?? null
}

/**
 * A page note Admin's Site settings holds for a page (domain/settings/pageNotes.ts), trimmed, or '' while it is not
 * filled, while the answer has not come, and while the settings are off. A page draws a note only when this is not empty.
 */
export function useSiteNote(name: PageNoteName): string {
  const read = useSiteSettingsRead()
  const value = read?.pageNotes?.[name]
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * The association's contact email when the owner has filled it in on Admin's Site settings (the Organization details
 * group), else null, so a page keeps the address it has always shown. Read from the public answer's organization
 * block as that setting writes it: { organization: { contactEmail } }.
 */
export function organizationContactEmail(read: PublicSiteSettingsResponse | null): string | null {
  const org = (read as { organization?: { contactEmail?: unknown } } | null)?.organization
  const email = typeof org?.contactEmail === 'string' ? org.contactEmail.trim() : ''
  return email !== '' && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null
}

/** The contact email to show: the filled Organization details address, else the one the page has always used. */
export function useContactEmail(fallback: string): string {
  return organizationContactEmail(useSiteSettingsRead()) ?? fallback
}

/** What the sign-up pages say while new sign-ups are paused on Admin (sitePauses), or null while they are open or not yet read. */
export function useSignupsPaused(): string | null {
  const read = useSyncExternalStore(subscribe, snapshot, () => null)
  return FEATURES.sitePauses && typeof read?.signupsPaused === 'string' && read.signupsPaused ? read.signupsPaused : null
}

/** The sponsorship package PDF's https address for the Become a sponsor page, or null when none is set or it could not be read. */
export function useSponsorPackage(): string | null {
  const read = useSiteSettingsRead()
  return read?.sponsorPackage ?? null
}

/** For tests: forget what was read. */
export function resetSiteSettingsForTests(): void {
  settings = null
  asked = false
  settled = false
}
