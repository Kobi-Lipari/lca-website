// domain/contracts/announceRequests.ts
// The contracts of asking LCA to announce an event (WS16 part 3, change F,
// decision 96 (5)): functions/api/admin/mail/announce-requests.ts, whose
// every method answers 404 { error: 'Not found' } while MAIL_ASK_ON,
// MAIL_TOURNAMENTS_ON or MAIL_PAGE_ON is unset.
// - GET with ?eventKind=tournament&eventId=..., for whoever may manage the
//   event: its request's state, the request or the version that was sent,
//   whether a request may be opened and why not, and a draft made from the
//   event's facts when one may (mode 'event');
// - GET with no event, for LCA's senders: the open requests, oldest first,
//   at most 100 (mode 'open'); with ?id=, one request with its words (mode
//   'one');
// - POST with the event, a new request with its subject and words;
// - PUT with the event, a save of the request's draft at the version read;
// - DELETE { id } withdraws a request (a manager of its event), and
//   DELETE { id, reason } declines one (LCA's senders), the reason one of
//   DECLINE_REASONS.
// The subject is read through the letter's own plainField and the words are
// cleaned on the server on every save, as a letter's are.
//
// Response schemas are strict, like the other contracts. The requests are
// loose, as every request schema is.
import { z } from 'zod'
import { REQUEST_STATES } from '../mail/announceRequests'
import { LETTER_INPUT_MAX_BYTES, SUBJECT_MAX } from '../mail/letter'
import { idSchema, storedTimestampSchema } from './common'
import { plainField, REQUEST_ID_MAX } from './newsletter'

const SUBJECT_EMPTY_WORDS = 'Write a subject.'
const WORDS_WORDS = 'Add the announcement as HTML.'
const WORDS_TOO_LONG = 'This announcement is too long for one email. Make it shorter, then save again.'

/** A request's subject: the letter's plain field, and never empty. */
const subjectSchema = plainField('subject', SUBJECT_MAX).refine((text) => text !== '', SUBJECT_EMPTY_WORDS)
/** A request's words as sent to be saved, bounded in UTF-8 bytes by the letter's own input bound before the server cleans them. */
const wordsSchema = z.string({ error: WORDS_WORDS }).refine((text) => new TextEncoder().encode(text).byteLength <= LETTER_INPUT_MAX_BYTES, WORDS_TOO_LONG)
const requestIdSchema = idSchema.max(REQUEST_ID_MAX)
const versionSchema = z.number({ error: 'Give the version of the request you read.' }).int().positive()

/** POST's body: the draft's subject and words. */
export const announceRequestAskSchema = z.looseObject({
  subject: subjectSchema,
  bodyHtml: wordsSchema,
})

/** PUT's body: the request, the version read, and the draft's subject and words. */
export const announceRequestSaveSchema = z.looseObject({
  id: requestIdSchema,
  version: versionSchema,
  subject: subjectSchema,
  bodyHtml: wordsSchema,
})

/** DELETE's body: the request, and for a decline by LCA's senders, one of DECLINE_REASONS. */
export const announceRequestCloseSchema = z.looseObject({
  id: requestIdSchema,
  reason: z.string({ error: 'Choose one of the reasons offered.' }).optional(),
})

/** The request as its event's managers read it while it is open. */
const openRequestSchema = z.strictObject({
  id: idSchema,
  version: z.number().int().positive(),
  subject: z.string(),
  bodyHtml: z.string(),
  askedAt: storedTimestampSchema,
})

/** The version that was sent: the campaign's own subject and words, never the request's draft. */
const sentVersionSchema = z.strictObject({
  subject: z.string(),
  bodyHtml: z.string(),
})

/** GET with an event: that event's request, for whoever may manage it. */
export const announceRequestEventSchema = z.strictObject({
  mode: z.literal('event'),
  eventKind: z.literal('tournament'),
  eventId: idSchema,
  state: z.enum(REQUEST_STATES),
  /** The open request (asked, or being written), or null. */
  request: openRequestSchema.nullable(),
  /** Once marked for sending: how many it reached (null until the send closes) and when it was marked. */
  sentCount: z.number().int().nonnegative().nullable(),
  sentAt: storedTimestampSchema.nullable(),
  sent: sentVersionSchema.nullable(),
  /** Why the last request closed, in plain words, when it was withdrawn or declined. */
  closedReason: z.string().nullable(),
  canAsk: z.boolean(),
  whyNot: z.string().nullable(),
  /** With state none and canAsk: a draft made from the event's facts. */
  draft: z.strictObject({ subject: z.string(), bodyHtml: z.string() }).nullable(),
  /** The event's facts as its row stands now, for the asker's preview of the email; null once the event is gone. */
  event: z.record(z.string(), z.unknown()).nullable(),
})

/** One open request, as LCA's senders' list reads it. */
const listedRequestSchema = z.strictObject({
  id: idSchema,
  version: z.number().int().positive(),
  eventKind: z.literal('tournament'),
  eventId: idSchema,
  /** Null once the event is gone. */
  eventName: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  clubName: z.string().nullable(),
  /** Who asked, by name, as senders are named elsewhere; null for a representative who is no longer a member. */
  askedBy: z.string().nullable(),
  askedAt: storedTimestampSchema,
  subject: z.string(),
  status: z.enum(['asked', 'being_written']),
  startedBy: z.string().nullable(),
  /** Why a Start from it would be refused now, in plain words, or null. */
  startFault: z.string().nullable(),
})

/** GET with no event: the open requests, oldest first, at most 100. */
export const announceRequestOpenSchema = z.strictObject({
  mode: z.literal('open'),
  requests: z.array(listedRequestSchema).max(100),
})

/** GET with ?id=: one open request with its words, for LCA's senders. */
export const announceRequestOneSchema = z.strictObject({
  mode: z.literal('one'),
  request: listedRequestSchema.extend({ bodyHtml: z.string() }),
})

/** The most events GET ?mine=1 answers. */
export const MINE_MAX = 10

/** One event the caller runs, with its request's state, as Your tools on My LCA lists it (part D of the one Email page). */
const mineEventSchema = z.strictObject({
  eventId: idSchema,
  eventName: z.string(),
  /** The first day, "YYYY-MM-DD". */
  startDate: z.string(),
  state: z.enum(REQUEST_STATES),
  askedAt: storedTimestampSchema.nullable(),
  sentCount: z.number().int().nonnegative().nullable(),
  sentAt: storedTimestampSchema.nullable(),
  canAsk: z.boolean(),
  /** The event is marked completed. It does not change canAsk. */
  finished: z.boolean(),
})

/**
 * GET ?mine=1: the events not yet over that the caller runs as their club's representative or as a director, soonest
 * first, at most MINE_MAX, each one they may manage and that may be announced or already has a request.
 */
export const announceRequestMineSchema = z.strictObject({
  mode: z.literal('mine'),
  events: z.array(mineEventSchema).max(MINE_MAX),
})

/** GET's answer, keyed by mode. */
export const announceRequestReadSchema = z.discriminatedUnion('mode', [announceRequestEventSchema, announceRequestOpenSchema, announceRequestOneSchema, announceRequestMineSchema])

/** DELETE's answer: the request is closed, withdrawn or declined. */
export const announceRequestClosedSchema = z.strictObject({
  id: idSchema,
  status: z.enum(['withdrawn', 'declined']),
  closedReason: z.string(),
})

export type AnnounceRequestAsk = z.infer<typeof announceRequestAskSchema>
export type AnnounceRequestSave = z.infer<typeof announceRequestSaveSchema>
export type AnnounceRequestClose = z.infer<typeof announceRequestCloseSchema>
export type AnnounceRequestEvent = z.infer<typeof announceRequestEventSchema>
export type AnnounceRequestOpen = z.infer<typeof announceRequestOpenSchema>
export type AnnounceRequestOne = z.infer<typeof announceRequestOneSchema>
export type AnnounceRequestMine = z.infer<typeof announceRequestMineSchema>
export type AnnounceRequestRead = z.infer<typeof announceRequestReadSchema>
export type AnnounceRequestClosed = z.infer<typeof announceRequestClosedSchema>
export type ListedAnnounceRequest = z.infer<typeof listedRequestSchema>
