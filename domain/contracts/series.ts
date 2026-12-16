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

// ── The admin's series list (gpSeries): GET and PUT /api/admin/series ──

export const seriesScoringSchema = z.strictObject({
  placePoints: z.array(z.number()),
  participation: z.number(),
  bestOf: z.number().int().nullable(),
  tieRule: z.enum(['share', 'top']),
})

export const seriesEntrySchema = z.strictObject({
  id: z.number().int(),
  name: z.string(),
  season: z.string(),
  scoring: seriesScoringSchema,
  events: z.array(z.string()),
})

/** The events an admin can pick from, newest first. */
export const seriesPickerEventSchema = z.strictObject({ id: z.string().min(1), name: z.string(), date: z.string() })

export const adminSeriesResponseSchema = z.strictObject({
  series: z.array(seriesEntrySchema),
  tournaments: z.array(seriesPickerEventSchema),
})

/** The whole list, replacing what was saved. An entry with no id gets the next free one. Its fields are checked by domain/series/list.ts. */
export const adminSeriesSaveRequestSchema = z.strictObject({ series: z.array(z.record(z.string(), z.unknown())) })

export const adminSeriesSaveResponseSchema = z.strictObject({ series: z.array(seriesEntrySchema) })

export type AdminSeriesResponse = z.infer<typeof adminSeriesResponseSchema>
export type SeriesPickerEvent = z.infer<typeof seriesPickerEventSchema>
