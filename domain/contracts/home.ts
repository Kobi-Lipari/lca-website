// domain/contracts/home.ts
// The contract of GET /api/home: what the homepage draws, chosen on the
// server by the calendar. Public and the same for every visitor, so no field
// is personal; a line such as "You're entered" is added on the client.
//
// The schema covers every rung of the hero ladder, built or not, so a rung
// that arrives later adds no field. A rung whose data does not exist yet is
// never chosen, and a block whose source does not exist yet is null.
import { z } from 'zod'

const hrefSchema = z.string().min(1)

export const heroEventSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  href: hrefSchema,
  city: z.string(),
  /** First day, YYYY-MM-DD. */
  date: z.string(),
  endDate: z.string().optional(),
  /** Both dates with their weekdays, from formatDate. */
  dates: z.string(),
  organizer: z.string().optional(),
  format: z.string().optional(),
  sections: z.array(z.string()).optional(),
  tag: z.enum(['lca', 'partner']),
  /** A partner row: the organizer's site, in a new tab. */
  external: z.boolean().optional(),
})

const roundStateSchema = z.enum(['final', 'live', 'scheduled'])

export const liveHeroSchema = z.strictObject({
  mode: z.literal('live'),
  event: heroEventSchema,
  round: z.number().int(),
  roundsTotal: z.number().int(),
  publishedAt: z.string(),
  nextRoundStart: z.string().optional(),
  rounds: z.array(z.strictObject({ round: z.number().int(), state: roundStateSchema, startsAt: z.string().optional() })),
})

export const eventDayHeroSchema = z.strictObject({
  mode: z.literal('eventDay'),
  event: heroEventSchema,
  nextRound: z.strictObject({ round: z.number().int(), startsAt: z.string() }).optional(),
})

export const registerHeroSchema = z.strictObject({
  mode: z.enum(['register', 'lastCall']),
  event: heroEventSchema,
  registration: z.enum(['open', 'full', 'closedOnline']),
  /** The lowest entry price across the sections (D11: there is no member price). */
  priceFrom: z.number().min(0).optional(),
  registered: z.number().int().min(0).optional(),
  maxPlayers: z.number().int().positive().optional(),
  earlyDeadline: z.string().optional(),
  checkIn: z.string().optional(),
  round1: z.string().optional(),
  startsIn: z.string().optional(),
  alsoThisWeekend: heroEventSchema.optional(),
})

export const resultsHeroSchema = z.strictObject({
  mode: z.literal('results'),
  event: heroEventSchema,
  isStateChampionship: z.boolean(),
  winners: z.array(z.strictObject({ section: z.string(), names: z.array(z.string()), score: z.string() })),
  moreSections: z.number().int().min(0),
  facebookHref: hrefSchema,
  recapHref: hrefSchema.optional(),
  photosHref: hrefSchema.optional(),
})

export const announcedHeroSchema = z.strictObject({
  mode: z.literal('announced'),
  event: heroEventSchema,
  registrationOpensAt: z.string().optional(),
  alsoThisWeekend: heroEventSchema.optional(),
})

export const weekHeroSchema = z.strictObject({
  mode: z.literal('week'),
  range: z.string(),
  meetings: z.number().int().min(0),
  clubs: z.number().int().min(0),
  tonight: z.array(z.strictObject({ time: z.string(), club: z.string(), place: z.string(), href: hrefSchema })),
  weekend: z.array(heroEventSchema),
})

export const nearbyHeroSchema = z.strictObject({
  mode: z.literal('nearby'),
  heading: z.enum(['This weekend in Louisiana', 'Coming up in Louisiana']),
  events: z.array(heroEventSchema).min(1),
})

const regionChipSchema = z.strictObject({ slug: z.string().min(1), name: z.string().min(1) })

export const quietHeroSchema = z.strictObject({ mode: z.literal('quiet'), regions: z.array(regionChipSchema) })
export const clubsHeroSchema = z.strictObject({ mode: z.literal('clubs'), regions: z.array(regionChipSchema) })

export const featuredFestivalSchema = z.strictObject({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  href: hrefSchema,
  city: z.string().optional(),
  dates: z.string(),
  tagline: z.string().optional(),
  heroPhotoUrl: z.string().optional(),
  events: z.array(heroEventSchema),
})

export const featuredHeroSchema = z.strictObject({
  mode: z.literal('featured'),
  festival: featuredFestivalSchema,
  live: z.strictObject({
    event: heroEventSchema,
    round: z.number().int(),
    roundsTotal: z.number().int(),
    publishedAt: z.string(),
  }).optional(),
})

/** The soonest announced LCA event, for the line under every hero that is not about an LCA event. */
export const nextLcaSchema = z.strictObject({
  event: heroEventSchema,
  status: z.enum(['open', 'opensAt', 'details']),
  opensAt: z.string().optional(),
})

const heroBodySchema = z.discriminatedUnion('mode', [
  liveHeroSchema,
  eventDayHeroSchema,
  featuredHeroSchema,
  registerHeroSchema,
  resultsHeroSchema,
  announcedHeroSchema,
  weekHeroSchema,
  nearbyHeroSchema,
  quietHeroSchema,
  clubsHeroSchema,
])

/** The hero: one rung's body, why it was chosen, and the Next LCA event line when the rung is not about an LCA event. */
export const homeHeroSchema = heroBodySchema.and(z.object({ reason: z.string(), nextLca: nextLcaSchema.optional() }))

export const homeResponseSchema = z.strictObject({
  hero: homeHeroSchema,
  /** Null while the this-week strip waits for club meeting days (P2.14). */
  week: weekHeroSchema.nullable(),
  /** The next six listed Louisiana events, the hero's own left out. */
  upcoming: z.array(heroEventSchema),
  /** Null until WS10's recap exists. */
  recap: z.strictObject({ title: z.string(), href: hrefSchema, date: z.string() }).nullable(),
  /** The newest state titles; null when there are none or the newest is more than 13 months old. */
  champions: z.array(z.strictObject({ year: z.number().int(), title: z.string(), name: z.string() })).nullable(),
  news: z.array(z.strictObject({ id: z.string(), title: z.string(), date: z.string(), href: hrefSchema })),
  /** Null until an admin pins a festival (WS05). */
  featured_festival: featuredFestivalSchema.nullable(),
})

export type HeroEvent = z.infer<typeof heroEventSchema>
export type HomeResponse = z.infer<typeof homeResponseSchema>
export type HomeHero = z.infer<typeof homeHeroSchema>
export type NextLca = z.infer<typeof nextLcaSchema>
