// domain/contracts/live.ts
// The contracts of the public live endpoints (WS07):
//
//   GET /api/tournaments/:id/live   the pairings, standings and progress of one
//                                   event, with a version the pages poll on
//   GET /api/live/now               every listed LCA event being played now
//
// Both are public. Results appear here only once a director has entered them
// (a game's result stays 'pending' until then), and a player's report never
// reaches either answer. A round shows to the public only after a
// round_publications row exists for its section; an event with no row at all
// is an event from before rounds were published, and shows every game it has.
import { z } from 'zod'
import { isoDateSchema } from './common'

/** One game as the live pages draw it. */
export const liveGameSchema = z.strictObject({
  id: z.string().min(1),
  round: z.number().int(),
  board: z.number().int(),
  /** The section's name, as the section row holds it now. */
  section: z.string(),
  sectionId: z.string().nullable(),
  whiteId: z.string().nullable(),
  blackId: z.string().nullable(),
  whiteName: z.string().nullable(),
  blackName: z.string().nullable(),
  whiteRating: z.number().nullable(),
  blackRating: z.number().nullable(),
  /** 'pending' until a director has entered it; a bye is 'bye' or 'bye-half'. */
  result: z.string(),
})

export const liveStandingSchema = z.strictObject({
  member_id: z.string(),
  full_name: z.string(),
  section: z.string(),
  rating: z.number().nullable(),
  score: z.number(),
  wins: z.number().int(),
  draws: z.number().int(),
  losses: z.number().int(),
  place: z.number().int(),
  placeLabel: z.string(),
  tiebreaks: z.strictObject({
    modifiedMedian: z.number(),
    solkoff: z.number(),
    cumulative: z.number(),
    oppCumulative: z.number(),
    blacks: z.number(),
  }),
  /** There only when a playoff decided this player's order. */
  playoff: z.literal(true).optional(),
})

export const liveSectionSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  /** Where the section plays ("Boards 1 to 20, main hall"); null when not set. */
  roomNote: z.string().nullable(),
  /** Players with a game in the shown rounds, or entered and not withdrawn. */
  players: z.number().int(),
})

export const livePublicationSchema = z.strictObject({
  round: z.number().int(),
  sectionId: z.string(),
  publishedAt: z.string(),
  version: z.number().int(),
})

export const liveRoundTimeSchema = z.strictObject({
  round: z.number().int(),
  /** YYYY-MM-DD, or '' when not set. */
  date: z.string(),
  /** HH:MM, or '' when not set. */
  time: z.string(),
})

export const liveResponseSchema = z.strictObject({
  /** Changes whenever a publication, a game or a result a visitor can see changes. */
  version: z.string(),
  /** When this answer was built, an ISO timestamp. */
  updatedAt: z.string(),
  tournament: z.strictObject({
    id: z.string(),
    name: z.string(),
    location: z.string(),
    venue: z.string().nullable(),
    date: isoDateSchema,
    endDate: z.string().nullable(),
    timeControl: z.string().nullable(),
    /** The scheduled number of rounds. */
    rounds: z.number().int(),
    status: z.string(),
    liveState: z.enum(['idle', 'live', 'finished']),
    /** The round last published; null before the first. */
    currentRound: z.number().int().nullable(),
    tvLayout: z.enum(['cycle', 'all']),
    tvShowStandings: z.boolean(),
  }),
  schedule: z.array(liveRoundTimeSchema),
  sections: z.array(liveSectionSchema),
  publications: z.array(livePublicationSchema),
  /** Only the games of a published round and section. */
  games: z.array(liveGameSchema),
  /** Standings from confirmed results only, per section. */
  standings: z.array(liveStandingSchema),
  progress: z.strictObject({
    round: z.number().int().nullable(),
    /** Games of the current round with a result. */
    confirmed: z.number().int(),
    /** Games of the current round that are played (byes left out). */
    total: z.number().int(),
  }),
})

export const liveNowEventSchema = z.strictObject({
  tournamentId: z.string(),
  name: z.string(),
  href: z.string(),
  round: z.number().int(),
  roundsTotal: z.number().int(),
  publishedAt: z.string(),
})

/** The answer when at least one event is live; none live answers 204 with no body. */
export const liveNowResponseSchema = z.strictObject({
  events: z.array(liveNowEventSchema).min(1),
})

export type LiveGame = z.infer<typeof liveGameSchema>
export type LiveStanding = z.infer<typeof liveStandingSchema>
export type LiveSection = z.infer<typeof liveSectionSchema>
export type LivePublication = z.infer<typeof livePublicationSchema>
export type LiveResponse = z.infer<typeof liveResponseSchema>
export type LiveNowEvent = z.infer<typeof liveNowEventSchema>
export type LiveNowResponse = z.infer<typeof liveNowResponseSchema>

/** One round as a director sees its publication: each section with pairings in it, and whether players can see it. */
export const roundPublicationResponseSchema = z.strictObject({
  round: z.number().int(),
  /** False when the request changed nothing (a repeat). */
  changed: z.boolean(),
  /** Results entered in the round (byes and pending left out); taking the round back needs force when it is above 0. */
  resultsEntered: z.number().int(),
  sections: z.array(z.strictObject({ id: z.string(), name: z.string(), published: z.boolean() })),
  liveState: z.enum(['idle', 'live', 'finished']),
  currentRound: z.number().int().nullable(),
  /** GET only: about how many emails Publish with the emails on would queue now (one per address); null when emails are off. */
  emailCount: z.number().int().nullable().optional(),
})

/** POST body: every field is optional; no sections named means every section with pairings in the round. */
export const publishRoundRequestSchema = z.strictObject({
  sectionIds: z.array(z.string()).optional(),
  /** Only a true asks for round emails; the console's Notify players sends it. */
  notify: z.boolean().optional(),
  /** DELETE only: take the round back although it has results entered. */
  force: z.boolean().optional(),
})

export type RoundPublicationResponse = z.infer<typeof roundPublicationResponseSchema>
