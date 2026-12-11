// domain/contracts/series.ts
// The contract of the Grand Prix series standings (Phase 5, behind gpSeries):
//
//   GET /api/series/:id/standings   one series, the finished events that count and the table
//
// Public and read-only. Only finished events count, a player is ranked in each
// event by their place in their section, and a player shows by the name the live
// standings already show. Nothing here is private beyond what those pages carry.
import { z } from 'zod'

export const seriesEventScoreSchema = z.strictObject({
  eventId: z.string().min(1),
  place: z.number().int(),
  points: z.number(),
  /** False when the series counts only a best few events and this was not among them. */
  counted: z.boolean(),
})

export const seriesRowSchema = z.strictObject({
  playerId: z.string().min(1),
  name: z.string(),
  place: z.number().int(),
  /** "3", or "T-3" when others share the place. */
  placeLabel: z.string(),
  total: z.number(),
  events: z.array(seriesEventScoreSchema),
})

export const seriesStandingsResponseSchema = z.strictObject({
  series: z.strictObject({ id: z.number().int(), name: z.string(), season: z.string() }),
  /** The finished events that count, oldest first. */
  events: z.array(z.strictObject({ id: z.string().min(1), name: z.string(), date: z.string() })),
  rows: z.array(seriesRowSchema),
})

export type SeriesStandingsResponse = z.infer<typeof seriesStandingsResponseSchema>
