// domain/contracts/mailArchive.ts
// The contracts of the mail archive: GET /api/admin/mail-archive (the list, filtered, 25 to a page),
// GET /api/admin/mail-archive/[id] (one message's headers, plain text and attachments) and DELETE /api/admin/mail-archive/[id]
// (remove one with a reason). All answer 404 while the mailArchive switch is unset, and let in only an LCA admin, the President
// seat's holder and the Secretary-Treasurer seat's holder, the seats with the second sign-in step only while the authenticator switch is on; the remove lets in an LCA admin alone. Every
// answer is written to the Admin activity log. The downloads of the original file (GET /api/admin/mail-archive/[id]/download)
// and of one attachment (GET /api/admin/mail-archive/[id]/attachment/[index]) answer with the file itself, so they have no
// contract here.
//
// Response schemas are strict, like the other contracts.
import { z } from 'zod'
import { ARCHIVE_ID, ARCHIVE_PAGE_SIZE, REMOVE_REASON_MAX, REMOVE_REASON_MIN, ROUTE_MAX_PEOPLE, routeAddressProblem, routeAddressOf, routeDestinationProblem } from '../mail/archive'
import { storedTimestampSchema } from './common'

const forwardStatusSchema = z.enum(['pending', 'forwarded', 'partial', 'failed'])

/** One message in the list: who it came from and went to, its subject, its first words, and where it stands. */
export const mailArchiveItemSchema = z.strictObject({
  id: z.string().regex(ARCHIVE_ID),
  receivedAt: storedTimestampSchema,
  /** The From header as the sender wrote it, or the envelope sender when the message had none. */
  from: z.string(),
  /** The address it arrived at (the envelope recipient). */
  to: z.string(),
  subject: z.string().nullable(),
  snippet: z.string().max(300),
  size: z.number().int().min(0),
  hasAttachments: z.boolean(),
  forward: forwardStatusSchema,
  /** Whether the original file was stored, so the download works. */
  hasFile: z.boolean(),
  /** Whether the Worker flagged it as likely junk when it filed it (a failed sender check, or no subject, words or attachment). */
  likelyJunk: z.boolean(),
})

/** One address's route: where mail to it is passed on to, besides the shared inbox. */
export const mailArchiveRouteSchema = z.strictObject({
  address: z.string().min(1),
  destinations: z.array(z.string()),
})

/**
 * GET /api/admin/mail-archive: one page of messages, newest first, with the number of messages the filters match, the
 * addresses mail has arrived at (for the address filter), and where each address is passed on to. `page` starts at 1.
 */
export const mailArchiveListResponseSchema = z.strictObject({
  page: z.number().int().min(1),
  pageSize: z.literal(ARCHIVE_PAGE_SIZE),
  total: z.number().int().min(0),
  pages: z.number().int().min(1),
  messages: z.array(mailArchiveItemSchema),
  addresses: z.array(z.string()),
  routes: z.array(mailArchiveRouteSchema),
  /** Whether the reader may change the forwarding addresses: an LCA admin and the President seat's holder may, the Secretary-Treasurer may only see them. */
  canEdit: z.boolean(),
})

/**
 * PUT /api/admin/mail-archive/routes: where an LCA address passes its mail on to, besides the shared inbox. `address` is the
 * part before the @ of an @louisianachess.org address, or the whole address; `destinations` are the people's own email addresses,
 * one to five, none twice, none at an LCA address (mail passed on to one would come straight back to the archive).
 * Saves the one row, adding it or replacing what it had, and answers the whole list.
 */
export const mailArchiveRouteSaveRequestSchema = z.looseObject({
  address: z.string({ error: 'Name the address.' }).trim().min(1, 'Name the address.').max(120, 'That address is too long.').superRefine((value, ctx) => {
    const problem = routeAddressProblem(value)
    if (problem) ctx.addIssue({ code: 'custom', message: problem })
  }),
  destinations: z.array(z.string({ error: 'Write the email address of a person.' }), { error: 'Name the people it is passed on to.' })
    .min(1, 'Name at least one person, or remove the address instead.')
    .max(ROUTE_MAX_PEOPLE, `Name at most ${ROUTE_MAX_PEOPLE} people for one address.`)
    .superRefine((list, ctx) => {
      const seen = new Set<string>()
      list.forEach((value, index) => {
        const problem = routeDestinationProblem(value)
        if (problem) ctx.addIssue({ code: 'custom', message: problem, path: [index] })
        const key = value.trim().toLowerCase()
        if (!problem && seen.has(key)) ctx.addIssue({ code: 'custom', message: `${value.trim()} is written twice.`, path: [index] })
        seen.add(key)
      })
    }),
})

/** DELETE /api/admin/mail-archive/routes: takes one address's row away, so its mail goes to the shared inbox alone. */
export const mailArchiveRouteRemoveRequestSchema = z.looseObject({
  address: z.string({ error: 'Name the address.' }).trim().min(1, 'Name the address.').max(120, 'That address is too long.').refine((v) => routeAddressOf(v) !== null, 'That is not an LCA address.'),
})

/** The answer to a save or a remove: every address that has a route now, in order. */
export const mailArchiveRoutesResponseSchema = z.strictObject({
  routes: z.array(mailArchiveRouteSchema),
})

/** One attachment named on the page; its content is only sent by the attachment download, one file at a time. */
export const mailArchiveAttachmentSchema = z.strictObject({
  /** Its place among the message's attachments, from 0: the download route asks for it by this number. */
  index: z.number().int().min(0),
  name: z.string(),
  type: z.string(),
  size: z.number().int().min(0),
})

/** GET /api/admin/mail-archive/[id]: the message's headers, its plain text and its attachments' names. */
export const mailArchiveMessageResponseSchema = z.strictObject({
  message: mailArchiveItemSchema.extend({
    envelopeFrom: z.string(),
    headerTo: z.string().nullable(),
    headerCc: z.string().nullable(),
    replyTo: z.string().nullable(),
    date: z.string().nullable(),
    messageId: z.string().nullable(),
    text: z.string(),
    textCut: z.boolean(),
    fromHtml: z.boolean(),
    attachments: z.array(mailArchiveAttachmentSchema),
    attachmentsMore: z.number().int().min(0),
    /** False when the original file is missing or could not be read; the headers then come from the database row. */
    fileRead: z.boolean(),
    /** Whether the reader may remove this message: an LCA admin may, the President and the Secretary-Treasurer may not. */
    canRemove: z.boolean(),
  }),
})

/**
 * DELETE /api/admin/mail-archive/[id]: removes the message's file and its row for good, for an LCA admin alone. `reason` is why, in
 * the admin's own words, REMOVE_REASON_MIN to REMOVE_REASON_MAX characters; it is written to Admin activity with the message's id
 * and who removed it, and nothing of the message is.
 */
export const mailArchiveRemoveRequestSchema = z.looseObject({
  reason: z.string({ error: 'Write why the message is being removed.' }).trim()
    .min(REMOVE_REASON_MIN, `Write why the message is being removed, at least ${REMOVE_REASON_MIN} characters.`)
    .max(REMOVE_REASON_MAX, `Keep the reason to ${REMOVE_REASON_MAX} characters or fewer.`),
})

/** The answer to a remove that was done. */
export const mailArchiveRemoveResponseSchema = z.strictObject({
  removed: z.literal(true),
})

export type MailArchiveRoute = z.infer<typeof mailArchiveRouteSchema>
export type MailArchiveItem = z.infer<typeof mailArchiveItemSchema>
export type MailArchiveListResponse = z.infer<typeof mailArchiveListResponseSchema>
export type MailArchiveMessageResponse = z.infer<typeof mailArchiveMessageResponseSchema>
