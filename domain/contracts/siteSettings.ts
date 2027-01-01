// domain/contracts/siteSettings.ts
// Admin's Site settings page (siteSettings): GET and PATCH /api/admin/site-settings, an LCA admin with the second
// sign-in step only, and GET /api/site-settings, what the site's pages need to know, for anyone. The names, the words
// and the rule for whether a setting is on are in domain/settings/siteSettings.ts.
import { z } from 'zod'
import { publicSponsorsSchema } from './sponsors'
import { PAGE_NOTE_GROUPS, PAGE_NOTE_NAMES } from '../settings/pageNotes'
import { MAX_CHOSEN_EVENTS, MAX_REASON, PER_EVENT_VALUES, SETTING_NAMES, SWITCH_VALUES } from '../settings/siteSettings'

const settingName = z.enum(SETTING_NAMES)
const anyValue = z.enum([...new Set([...SWITCH_VALUES, ...PER_EVENT_VALUES])] as [string, ...string[]])

/** One setting as the page draws it. */
export const siteSettingSchema = z.strictObject({
  name: settingName,
  group: z.enum(['Email', 'Privacy', 'Events', 'Members', 'News', 'Pauses', 'Sign-in']),
  label: z.string(),
  help: z.string(),
  kind: z.enum(['switch', 'perEvent']),
  /** The stored value, or the build switch's when nobody has changed it. */
  value: anyValue,
  /** For a setting chosen per event: the chosen events' ids. */
  events: z.array(z.string()),
  /** Whether it works now: for a plain switch, on; for a setting chosen per event, on for at least one event. */
  on: z.boolean(),
  /** Why it cannot be turned on yet, or null. */
  locked: z.string().nullable(),
  /** When and by whom it was last changed, or null while it runs as its build switch says. */
  changedAt: z.string().nullable(),
  changedBy: z.string().nullable(),
})

/** One line of the change log, newest first. */
export const siteSettingChangeSchema = z.strictObject({
  at: z.string(),
  by: z.string(),
  name: z.string(),
  label: z.string(),
  from: z.string(),
  to: z.string(),
  reason: z.string().nullable(),
})

/** An event a setting chosen per event can be turned on for: today's and those to come. */
export const siteSettingEventSchema = z.strictObject({ id: z.string(), name: z.string(), date: z.string() })

/** The next annual meeting as saved: the date, the time, the place and the link, each empty when not given. */
export const nextMeetingSchema = z.strictObject({
  date: z.string().max(10),
  time: z.string().max(5),
  place: z.string().max(120),
  link: z.string().max(300),
})

/** The setting on the admin page: its value (null when none is set) and who last changed it. */
export const adminNextMeetingSchema = z.strictObject({
  value: nextMeetingSchema.nullable(),
  changedAt: z.string().nullable(),
  changedBy: z.string().nullable(),
})

/** One change of the next meeting: a value, or null to clear it. */
export const adminNextMeetingRequestSchema = z.strictObject({ value: nextMeetingSchema.nullable() })

/** One page note as the admin page draws it: its words, its text ('' when not set) and who last changed it. */
export const adminPageNoteSchema = z.strictObject({
  name: z.enum(PAGE_NOTE_NAMES),
  group: z.enum(PAGE_NOTE_GROUPS),
  label: z.string(),
  help: z.string(),
  limit: z.number(),
  lines: z.boolean(),
  value: z.string(),
  changedAt: z.string().nullable(),
  changedBy: z.string().nullable(),
})

/** One change of a page note: its name and its text, empty to clear it. */
export const adminPageNoteRequestSchema = z.strictObject({ name: z.string().min(1).max(60), value: z.string().max(1000) })

export const publicPageNotesSchema = z.strictObject({
  contactResponseTime: z.string(),
  contactAddress: z.string(),
  membershipRefundNote: z.string(),
})

export const adminSiteSettingsResponseSchema = z.strictObject({
  settings: z.array(siteSettingSchema),
  log: z.array(siteSettingChangeSchema),
  events: z.array(siteSettingEventSchema),
  /** The next annual meeting; left out while governanceTidy is off. */
  nextMeeting: adminNextMeetingSchema.optional(),
  /** The page notes for the Contact and Membership pages. */
  pageNotes: z.array(adminPageNoteSchema).optional(),
})

/** One change: the setting, its new value, the chosen events for 'chosen', and the reason (required to pause email). */
export const adminSiteSettingRequestSchema = z.strictObject({
  name: settingName,
  value: anyValue,
  events: z.array(z.string().min(1).max(100)).max(MAX_CHOSEN_EVENTS).optional(),
  reason: z.string().max(MAX_REASON).optional(),
  /** To make the change later instead of now (scheduledChanges): the Central day "YYYY-MM-DD" and time "HH:MM". Both or neither. */
  day: z.string().max(10).optional(),
  time: z.string().max(5).optional(),
})

/** DELETE /api/admin/site-settings: cancel the change set to happen later for one setting. */
export const adminScheduleCancelRequestSchema = z.strictObject({ name: settingName })

const perEvent = z.strictObject({ value: z.enum(PER_EVENT_VALUES as [string, ...string[]]), events: z.array(z.string()) })

/** What the site's pages need: each setting as it works now, with its build switch applied. */
export const publicSiteSettingsResponseSchema = z.strictObject({
  repEvents: z.boolean(),
  memberImport: z.boolean(),
  feedStaleNote: z.boolean(),
  instagram: z.boolean(),
  /** The Results button on the new Tournaments page. */
  tournamentResults: z.boolean(),
  eventDayCard: perEvent,
  live: perEvent,
  /** The next annual meeting, or null when none is set; left out while governanceTidy is off. */
  nextMeeting: nextMeetingSchema.nullable().optional(),
  /** The active sponsors and the panel's timings; left out while sponsors is off and when no sponsor is active. */
  sponsors: publicSponsorsSchema.optional(),
  /** The sponsorship package PDF's https address for the Become a sponsor page; left out while sponsors is off and when none is set. */
  sponsorPackage: z.string().optional(),
  /** Set while board seats and read-only accounts are asked for an authenticator code; left out while they are not. */
  seatSecondStep: z.literal(true).optional(),
  /** Set while an LCA membership is required at entry and can be bought with it; left out while it is not. */
  joinAndEnter: z.literal(true).optional(),
  /** What the sign-up pages say while new sign-ups are paused (sitePauses); left out while they are open. */
  signupsPaused: z.string().min(1).optional(),
  /** The page notes, each empty when not set. */
  pageNotes: publicPageNotesSchema.optional(),
})

export type SiteSettingView = z.infer<typeof siteSettingSchema>
export type SiteSettingChange = z.infer<typeof siteSettingChangeSchema>
export type AdminSiteSettingsResponse = z.infer<typeof adminSiteSettingsResponseSchema>
export type AdminSiteSettingRequest = z.infer<typeof adminSiteSettingRequestSchema>
export type PublicSiteSettingsResponse = z.infer<typeof publicSiteSettingsResponseSchema>
export type AdminPageNote = z.infer<typeof adminPageNoteSchema>
export type NextMeetingValue = z.infer<typeof nextMeetingSchema>
export type AdminNextMeeting = z.infer<typeof adminNextMeetingSchema>
