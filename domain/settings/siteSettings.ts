// domain/settings/siteSettings.ts
//
// The settings on Admin's Site settings page (siteSettings in src/lib/features.ts): their names, their words, and the
// one rule both the server and the page use to say whether a setting is on.
//
// A setting is one of two kinds:
// - a plain switch, stored 'on' or 'off';
// - a setting chosen per event, stored 'off', 'all' or 'chosen', with the chosen events' ids.
//
// Each setting sits under a switch the site is built with (its "build switch"). The build switch has the last word:
// a setting works only where its build switch allows it. A setting nobody has changed has no stored value and runs as
// its build switch says, so the site runs exactly as it did before the page existed until someone changes one. The
// one setting with no build switch is the pause of all newsletter and group email, which is off until someone pauses.

export const SETTING_NAMES = [
  'emailPaused',
  'rosterShortNames',
  'repEvents',
  'tournamentResults',
  'eventDayCard',
  'live',
  'memberImport',
  'feedStaleNote',
  'instagram',
  'paymentsPaused',
  'scanPaused',
  'formsPaused',
  'signupsPaused',
  'seatSecondStep',
  'joinAndEnter',
] as const

export type SettingName = (typeof SETTING_NAMES)[number]

/** The settings chosen per event. */
export const PER_EVENT_SETTINGS = ['eventDayCard', 'live'] as const satisfies readonly SettingName[]
export type PerEventSetting = (typeof PER_EVENT_SETTINGS)[number]

export const isPerEvent = (name: SettingName): name is PerEventSetting => (PER_EVENT_SETTINGS as readonly string[]).includes(name)

/**
 * The pauses of the control room (sitePauses): each stops one part of the site, for everyone, until it is turned back
 * on. Like the pause of email they are off until someone pauses, and a reason is needed to pause. Their build switch
 * is PAUSES_ON in functions/utils/admin/controlRoomSwitch.ts: while it is unset no pause can be turned on and none applies.
 */
export const PAUSE_SETTINGS = ['paymentsPaused', 'scanPaused', 'formsPaused', 'signupsPaused'] as const satisfies readonly SettingName[]
export type PauseSetting = (typeof PAUSE_SETTINGS)[number]

export const isPause = (name: SettingName): name is PauseSetting => (PAUSE_SETTINGS as readonly string[]).includes(name)

/** What a visitor is told while a part is paused. */
export const PAUSE_VISITOR_WORDS: Record<PauseSetting, string> = {
  paymentsPaused: 'Online payment is paused for a short while. Nothing has been charged. Please try again later.',
  scanPaused: 'The scoresheet scanner is paused for a short while. Your saved games are safe. Please try again later.',
  formsPaused: 'This form is closed for a short while. Please try again later, or email the association.',
  signupsPaused: 'New accounts are paused for a short while. If you already have an account you can still sign in. Please try again later.',
}

/**
 * A pause's own words for visitors, written on Admin in place of the standard ones above. Each is one row of
 * site_settings under "setting.pauseWords.<name>", its value the plain text; with no row the standard words are used.
 */
export const pauseWordsKey = (name: PauseSetting): string => `setting.pauseWords.${name}`

/** The name a save of a pause's words is sent under: "pauseWords.paymentsPaused". */
export const PAUSE_WORDS_PREFIX = 'pauseWords.'

/** The most characters a pause's own words may have. */
export const PAUSE_WORDS_LIMIT = 240

// eslint-disable-next-line no-control-regex
const NOT_PLAIN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/

/** A pause's own words cleaned: the text to keep (empty goes back to the standard words), or the message to show. */
export function cleanPauseWords(raw: unknown): { value: string; error: null } | { value: null; error: string } {
  if (typeof raw !== 'string') return { value: null, error: 'The message must be text.' }
  const text = raw.replace(/\s+/g, ' ').trim()
  if (NOT_PLAIN.test(text)) return { value: null, error: 'The message must be plain text.' }
  if (/[<>]/.test(text)) return { value: null, error: 'The message must be plain text, with no < or >.' }
  if (text.length > PAUSE_WORDS_LIMIT) return { value: null, error: `The message must be ${PAUSE_WORDS_LIMIT} characters or fewer.` }
  return { value: text, error: null }
}

export type SwitchValue = 'on' | 'off'
export type PerEventValue = 'off' | 'all' | 'chosen'
export type SettingValue = SwitchValue | PerEventValue

export const SWITCH_VALUES: readonly SwitchValue[] = ['on', 'off']
export const PER_EVENT_VALUES: readonly PerEventValue[] = ['off', 'all', 'chosen']

/** The most events a setting chosen per event may name. */
export const MAX_CHOSEN_EVENTS = 50

/** The most characters a reason may have. */
export const MAX_REASON = 300

/** A stored setting: its value and, for a setting chosen per event, the events it is on for. */
export interface StoredSetting {
  value: SettingValue
  events: string[]
}

export type SettingGroup = 'Email' | 'Privacy' | 'Events' | 'Members' | 'News' | 'Pauses' | 'Sign-in'

export interface SettingWords {
  group: SettingGroup
  label: string
  /** One line on what the setting does when it is on. */
  help: string
}

export const SETTING_WORDS: Record<SettingName, SettingWords> = {
  emailPaused: {
    group: 'Email',
    label: 'Pause all newsletter and group email',
    help: 'While paused, no newsletter or group email goes out, including sends already under way and letters scheduled for later. They wait and go out once sends are turned back on.',
  },
  rosterShortNames: {
    group: 'Privacy',
    label: 'Children on rosters as first name and last initial',
    help: 'Public entry lists show each player as a first name and last initial. Directors and admins still see full names.',
  },
  repEvents: {
    group: 'Events',
    label: 'Club and regional reps can post events',
    help: 'Club reps and regional representatives can add tournaments the US Chess feed does not carry, and added events show on Tournaments, the home page and the calendar.',
  },
  tournamentResults: {
    group: 'Events',
    label: 'Results button on Tournaments',
    help: 'The new Tournaments page shows a Results button for past tournaments. Leave it off until results are listed.',
  },
  eventDayCard: {
    group: 'Events',
    label: 'Event-day card',
    help: "Members entered in an event see its day card on My card: their section, round times and pairings.",
  },
  live: {
    group: 'Events',
    label: 'Live tournament pages',
    help: 'Pairings, standings and the hall screen update live, and only rounds a director has published are public.',
  },
  memberImport: {
    group: 'Members',
    label: 'Past member import',
    help: 'Admins can add past members from a list. Accounts already added can still finish their profile while this is off.',
  },
  feedStaleNote: {
    group: 'News',
    label: 'Note when the Facebook feed is out of date',
    help: 'When the home page feed can only show saved posts, it says so and lets a visitor tell the webmaster.',
  },
  instagram: {
    group: 'News',
    label: 'Instagram posts in the news feed',
    help: 'The home page and News show LCA Instagram posts beside Facebook.',
  },
  paymentsPaused: {
    group: 'Pauses',
    label: 'Pause online payments',
    help: 'While paused, no new card checkout can be started for a membership, an entry or a donation. Nothing already paid is touched, and free entries still work.',
  },
  scanPaused: {
    group: 'Pauses',
    label: 'Pause scoresheet scanning',
    help: 'While paused, the scanner takes no new pictures. Saved games stay as they are.',
  },
  formsPaused: {
    group: 'Pauses',
    label: 'Pause public forms',
    help: 'While paused, the Contact form, club reports, new support messages and the feed report take no new messages.',
  },
  signupsPaused: {
    group: 'Pauses',
    label: 'Pause new sign-ups',
    help: 'While paused, nobody can make a new account on the site. People who already have an account sign in as usual, and an admin can still add a member.',
  },
  joinAndEnter: {
    group: 'Events',
    label: 'Membership with the entry',
    help: 'On, an event that requires an LCA membership cannot be entered online without one. A player without one, or a parent entering children, adds it and pays once with the entry. Directors can still add players by hand, and joining a waitlist stays free.',
  },
  seatSecondStep: {
    group: 'Sign-in',
    label: 'Authenticator code for board seats and read-only accounts',
    help: 'Off, board seats and read-only accounts need only their password. On, they also need a six-digit code from an authenticator app: the President for other seats’ messages, the general inbox, board documents, money, the mail archive and its forwarding addresses, sponsors and site photos; the Secretary - Treasurer for the general inbox, the member list and its download, money, board documents and the mail archive; the Media manager for sponsors and site photos; LCA Observers and Officers for the read-only Admin pages. Anyone without the app sets it up on their phone at Account security, where the site shows each step. A seat’s own messages and sending email need no code. LCA admins always need a code, on or off.',
  },
}

/** The value a setting nobody has changed runs with: its build switch's (the pause of email and short names on rosters start off). */
export function defaultValue(name: SettingName, build: boolean): SettingValue {
  if (name === 'emailPaused' || name === 'seatSecondStep' || isPause(name)) return 'off'
  // Children's short names on rosters stay off until an admin turns them on, whatever the build switch says.
  if (name === 'rosterShortNames') return 'off'
  // Requiring a membership at entry stays off until an admin turns it on.
  if (name === 'joinAndEnter') return 'off'
  // The Results button on Tournaments stays off until an admin turns it on: there are no results to show yet.
  if (name === 'tournamentResults') return 'off'
  if (isPerEvent(name)) return build ? 'all' : 'off'
  return build ? 'on' : 'off'
}

/** Whether a value is one this setting can hold. */
export function validValue(name: SettingName, value: string): value is SettingValue {
  return isPerEvent(name) ? (PER_EVENT_VALUES as readonly string[]).includes(value) : (SWITCH_VALUES as readonly string[]).includes(value)
}

/** The stored value, or the build switch's when nobody has changed the setting. */
export function valueOf(name: SettingName, build: boolean, stored: StoredSetting | undefined): StoredSetting {
  return stored ?? { value: defaultValue(name, build), events: [] }
}

/**
 * Whether a plain switch is on: its build switch must allow it, and then its stored value decides. The pause of email
 * has no build switch, so only its stored value decides.
 */
export function switchOn(name: Exclude<SettingName, PerEventSetting>, build: boolean, stored: StoredSetting | undefined): boolean {
  if (name !== 'emailPaused' && !build) return false
  return valueOf(name, build, stored).value === 'on'
}

/** Whether a setting chosen per event is on for one event: its build switch must allow it, then its value decides. */
export function eventOn(name: PerEventSetting, build: boolean, stored: StoredSetting | undefined, tournamentId: string): boolean {
  if (!build) return false
  const { value, events } = valueOf(name, build, stored)
  return value === 'all' || (value === 'chosen' && events.includes(tournamentId))
}

/** A value in words for the page and the log: "On", "Off", "All events" or "3 chosen events". */
export function valueWords(value: string, events: readonly string[] = []): string {
  if (value === 'on') return 'On'
  if (value === 'off') return 'Off'
  if (value === 'all') return 'All events'
  if (value === 'chosen') return events.length === 1 ? '1 chosen event' : `${events.length} chosen events`
  return value
}
