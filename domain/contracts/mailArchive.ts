// domain/contracts/mailArchive.ts
// The contracts of the mail archive: GET /api/admin/mail-archive (the list, filtered, 25 to a page) and
// GET /api/admin/mail-archive/[id] (one message's headers and plain text). Both answer 404 while the mailArchive switch
// is unset, and let in only an LCA admin, the President seat's holder and the Treasurer seat's holder, each with a
// second sign-in step. Every answer is written to the Admin activity log. The download of the original file
// (GET /api/admin/mail-archive/[id]/download) answers with the file itself, so it has no contract here.
//
// Response schemas are strict, like the other contracts.
import { z } from 'zod'
import { ARCHIVE_ID, ARCHIVE_PAGE_SIZE } from '../mail/archive'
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
})

/** One attachment named on the page; its content is only in the original file. */
export const mailArchiveAttachmentSchema = z.strictObject({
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
  }),
})

export type MailArchiveItem = z.infer<typeof mailArchiveItemSchema>
export type MailArchiveListResponse = z.infer<typeof mailArchiveListResponseSchema>
export type MailArchiveMessageResponse = z.infer<typeof mailArchiveMessageResponseSchema>
