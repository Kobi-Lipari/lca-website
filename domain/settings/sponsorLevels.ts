// domain/settings/sponsorLevels.ts
//
// The sponsorship levels (Admin, Site settings, Sponsors, and the Become a sponsor page) and the one rule that says
// which sponsors the home page's panel shows. Pure and shared by the server (the public answer), the admin form and the
// page, so they say the same thing.
//
// The logo is promised on the website for 12 months to Champion and above and to the High School Chess Package; the
// lower levels get no website logo. A sponsor whose level is "Other", or not set, is the admin's own arrangement and is
// shown as before, so entries saved before levels existed keep working exactly as they did.

export const SPONSOR_LEVEL_IDS = ['grandmaster', 'champion', 'statewide', 'highSchool', 'regional', 'event', 'community', 'other'] as const
export type SponsorLevelId = (typeof SPONSOR_LEVEL_IDS)[number]

/** A level as kept: one of the ids, or empty for "not set". */
export type SponsorLevel = SponsorLevelId | ''

export interface LevelWords {
  id: SponsorLevelId
  /** The name, as the page and the admin list say it. */
  name: string
  /** The price in dollars, or null for "Other". */
  price: number | null
  /** Whether a sponsor of this level shows in the home page's panel. */
  panel: boolean
}

export const SPONSOR_LEVELS: readonly LevelWords[] = [
  { id: 'grandmaster', name: 'Grandmaster Partner', price: 10000, panel: true },
  { id: 'champion', name: 'Champion Partner', price: 5000, panel: true },
  { id: 'statewide', name: 'Statewide Partner', price: 2500, panel: false },
  { id: 'highSchool', name: 'High School Chess Package', price: 1500, panel: true },
  { id: 'regional', name: 'Regional Partner', price: 1000, panel: false },
  { id: 'event', name: 'Event Partner', price: 500, panel: false },
  { id: 'community', name: 'Community Partner', price: 250, panel: false },
  { id: 'other', name: 'Other', price: null, panel: true },
]

export const isLevel = (value: string): value is SponsorLevelId => (SPONSOR_LEVEL_IDS as readonly string[]).includes(value)

/** "$10,000", for a price. */
export const dollars = (price: number): string => `$${price.toLocaleString('en-US')}`

/** The level as the admin's list says it: "Champion Partner, $5,000", "Other", or "Not set". */
export function levelWords(level: SponsorLevel): string {
  const found = SPONSOR_LEVELS.find((l) => l.id === level)
  if (!found) return 'Not set'
  return found.price === null ? found.name : `${found.name}, ${dollars(found.price)}`
}

/** Whether a level may show in the panel: Grandmaster, Champion, the High School Package, Other, or not set. */
export function levelShowsInPanel(level: SponsorLevel): boolean {
  return level === '' || (SPONSOR_LEVELS.find((l) => l.id === level)?.panel ?? false)
}

/** Whether the show-until day has not passed: empty means no end, and the day itself counts through its end (Central time). */
export function showUntilHolds(showUntil: string, today: string): boolean {
  return showUntil === '' || today <= showUntil
}

/** The panel's rule: the show-until day has not passed, and the level is one that shows. */
export function showsInPanel(sponsor: { level: SponsorLevel; showUntil: string }, today: string): boolean {
  return showUntilHolds(sponsor.showUntil, today) && levelShowsInPanel(sponsor.level)
}
