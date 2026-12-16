// domain/contracts/resultReports.ts
// The contracts of result reports (WS07, resultReports): a player's own report of a game's result
// (POST and GET /api/tournaments/:id/games/:gameId/report), the director's queue of reported results
// (GET /api/admin/tournaments/:id/reports) and the director's confirm (POST
// /api/admin/tournaments/:id/games/:gameId/confirm).
//
// A report is a steer for the director and never a result: nothing here is public, and no schema carries a
// member's address.
import { z } from 'zod'
import { idSchema } from './common'

/** The three results a player can report, as tournament_games writes them. */
export const REPORTED_RESULTS = ['1-0', '0-1', '1/2-1/2'] as const
export const reportedResultSchema = z.enum(REPORTED_RESULTS)

/** A report's state: open until the director confirms or enters the result, replaced when its player changes it. */
export const REPORT_STATUSES = ['open', 'accepted', 'overridden', 'replaced'] as const
export const reportStatusSchema = z.enum(REPORT_STATUSES)

/** A timestamp as SQLite writes it, "2026-12-01 14:05:00", or as the code writes it in ISO form. */
const whenSchema = z.string().min(1)

/** One report as the two players of the game see it. */
export const gameReportSchema = z.strictObject({
  result: reportedResultSchema,
  status: reportStatusSchema,
  reportedAt: whenSchema,
  /** True for the caller's own report, false for the opponent's. */
  mine: z.boolean(),
})

/** POST body: the result the caller reports. */
export const reportRequestSchema = z.object({ result: reportedResultSchema })

/** GET and POST answer: the caller's view of the game's reports, and whether a director has confirmed the game. */
export const gameReportResponseSchema = z.strictObject({
  gameId: idSchema,
  side: z.enum(['white', 'black']),
  confirmed: z.boolean(),
  /** The game's confirmed result once a director has set it, otherwise null. */
  result: z.string().nullable(),
  reports: z.array(gameReportSchema),
})

/** One open report in the director's queue. */
export const queuedReportSchema = z.strictObject({
  id: z.number().int(),
  gameId: idSchema,
  round: z.number().int().min(1),
  board: z.number().int().min(1),
  section: z.string(),
  whiteName: z.string(),
  blackName: z.string(),
  reporterName: z.string(),
  reporterSide: z.enum(['white', 'black']),
  result: reportedResultSchema,
  reportedAt: whenSchema,
  /** True when the board's other player has reported something different. */
  disagrees: z.boolean(),
})

/** GET /api/admin/tournaments/:id/reports: open reports, oldest first. */
export const reportQueueResponseSchema = z.strictObject({
  reports: z.array(queuedReportSchema),
  total: z.number().int().min(0),
})

/** POST body of the confirm: the result the director confirms. */
export const confirmRequestSchema = z.object({ result: reportedResultSchema })

export const confirmResponseSchema = z.strictObject({
  gameId: idSchema,
  result: reportedResultSchema,
  accepted: z.number().int().min(0),
  overridden: z.number().int().min(0),
})

export type GameReportResponse = z.infer<typeof gameReportResponseSchema>
export type QueuedReport = z.infer<typeof queuedReportSchema>
export type ReportQueueResponse = z.infer<typeof reportQueueResponseSchema>
export type ConfirmResponse = z.infer<typeof confirmResponseSchema>
export type ReportedResult = z.infer<typeof reportedResultSchema>
