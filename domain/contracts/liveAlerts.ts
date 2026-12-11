// domain/contracts/liveAlerts.ts
// The contracts of the round-email endpoints of live mode (WS07), each for the signed-in member alone except the
// unsubscribe link, which is signed:
// - GET and PUT /api/me/round-alerts: the person's round email switches, one for each entry they get the emails for (their
//   own, and each child's they act for), and one entry's switch changed;
// - GET, POST and DELETE /api/me/follows: the players, clubs and events the person follows;
// - GET and POST /api/round-alerts/unsubscribe/:token: the link in a round email, which stops the emails for one event.
// Response schemas are strict; request schemas are loose, as every request schema is.
import { z } from 'zod'
import { idSchema, storedTimestampSchema } from './common'

export const roundAlertSwitchSchema = z.strictObject({
  registrationId: idSchema,
  tournamentId: idSchema,
  tournamentName: z.string(),
  playerName: z.string(),
  /** True for the person's own entry, false for a child's the person acts for. */
  forSelf: z.boolean(),
  on: z.boolean(),
})

/** GET /api/me/round-alerts, and PUT's answer: every switch the person holds, in events that are not over. */
export const roundAlertsResponseSchema = z.strictObject({ alerts: z.array(roundAlertSwitchSchema) })

/** PUT /api/me/round-alerts' body: one entry and whether its round emails are on. */
export const roundAlertsRequestSchema = z.looseObject({ registrationId: idSchema, on: z.boolean() })

export const followKindSchema = z.enum(['player', 'club', 'event'])

export const followSchema = z.strictObject({ kind: followKindSchema, key: z.string().min(1), createdAt: storedTimestampSchema })

/** GET, POST and DELETE /api/me/follows answer the person's whole list. */
export const followsResponseSchema = z.strictObject({ follows: z.array(followSchema) })

/** POST and DELETE /api/me/follows' body: what is followed. A player is named by US Chess ID, a club or an event by its id. */
export const followRequestSchema = z.looseObject({ kind: followKindSchema, key: z.string().trim().min(1).max(80) })

/** GET /api/round-alerts/unsubscribe/:token: the event the link stops the emails for. Changes nothing. */
export const roundAlertsLinkResponseSchema = z.strictObject({ event: z.string() })

/** POST /api/round-alerts/unsubscribe/:token: the same event, now off. A second press answers the same. */
export const roundAlertsUnsubscribedResponseSchema = z.strictObject({ unsubscribed: z.literal(true), event: z.string() })

export type RoundAlertsResponse = z.infer<typeof roundAlertsResponseSchema>
export type FollowsResponse = z.infer<typeof followsResponseSchema>
export type RoundAlertsLinkResponse = z.infer<typeof roundAlertsLinkResponseSchema>
export type RoundAlertsUnsubscribedResponse = z.infer<typeof roundAlertsUnsubscribedResponseSchema>
