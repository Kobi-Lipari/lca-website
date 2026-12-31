// functions/api/admin/mail-archive/[id].ts
//
// GET    /api/admin/mail-archive/:id                    one archived message: its headers and its plain text, read from the stored
//                                                        .eml file, and its attachments (name, kind, size and place)
// DELETE /api/admin/mail-archive/:id  { reason }        remove it for good: an LCA admin alone
//
// Admin's Mail archive page (mailArchive); the same readers and the same 404 while MAIL_ARCHIVE_ON is unset as the list
// (./../mail-archive.ts). Text only, never HTML: a message's HTML part is turned into plain text, and nothing the message
// holds is made into markup. The one-time links of an email about signing in are taken out of the text (domain/mail/signInLinks.ts). An attachment's content is never in this answer; it is sent one file at a time by
// ./[id]/attachment/[index].ts, and the whole original by ./[id]/download.ts. An id that is not 32 hex digits, or that no row has, answers 404, and the bucket is asked only for a
// key of the archive's own shape (mail/YYYY/MM/<id>.eml), never for whatever a row happens to hold. A row whose file is
// missing or cannot be read is still answered, from the row, with fileRead false. Each read is written to the Admin activity
// log first, naming the message by its id; if that row cannot be written nothing is shown.
//
// The remove (requireMailArchiveRemover: an LCA admin by role, never the President seat or the Secretary-Treasurer seat, with the second
// sign-in step) needs a reason of 10 to 500 characters. It deletes the message's file from the bucket and its row from the
// database, and writes one 'mail_archive_removed' row to Admin activity with the message's id, the reason and who, never the
// message's addresses, subject, text or attachments. The order is made so nothing is deleted without a record: the activity
// row first (nothing is deleted if it cannot be written, 503), then the file, then the row. If the file or the row then
// cannot be deleted the answer is 503 and the same call can be made again: the file's delete does nothing for a file that is
// already gone, and each try is recorded. A row with no key of the archive's own shape has no file to delete (the bucket is
// never asked for any other key); a row that has one needs the bucket bound, or the answer is 503 and nothing is touched.
import { isArchiveId, isArchiveKey } from '../../../../domain/mail/archive'
import { mailArchiveRemoveRequestSchema } from '../../../../domain/contracts/mailArchive'
import type { Env } from '../../../types'
import { isResponse, requireMailArchiveReader, requireMailArchiveRemover } from '../../../utils/auth'
import { ARCHIVE_COLUMNS, itemOf, noBucket, notRecorded, recordRead, switchedOff, type ArchiveRow } from '../../../utils/mail/archiveReads'
import { readForPage } from '../../../utils/mail/archiveParse'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env, 'id'> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveReader(context.request, context.env)
  if (isResponse(authed)) return authed

  const id = String(context.params.id ?? '')
  if (!isArchiveId(id)) return errorResponse('Not found', 404)
  const row = await context.env.DB.prepare(`SELECT ${ARCHIVE_COLUMNS} FROM mail_archive WHERE id = ?`).bind(id).first<ArchiveRow>()
  if (!row) return errorResponse('Not found', 404)

  // The file, only for a key of the archive's own shape and only when the bucket is bound.
  let read: Awaited<ReturnType<typeof readForPage>> | null = null
  if (context.env.MAIL_ARCHIVE && isArchiveKey(row.r2_key)) {
    try {
      const object = await context.env.MAIL_ARCHIVE.get(row.r2_key)
      if (object) read = await readForPage(await object.arrayBuffer())
    } catch {
      read = null
    }
  }

  if (!(await recordRead(context.env, authed.member, 'mail_archive_view', { id }))) return notRecorded()

  const file = read && read.parsed ? read : null
  return jsonResponse(
    {
      message: {
        ...itemOf(row),
        envelopeFrom: row.envelope_from,
        headerTo: row.header_to,
        headerCc: row.header_cc,
        replyTo: file?.replyTo ?? null,
        date: file?.date ?? null,
        messageId: file?.messageId ?? null,
        text: file?.text ?? '',
        textCut: file?.textCut ?? false,
        fromHtml: file?.fromHtml ?? false,
        attachments: file?.attachments ?? [],
        attachmentsMore: file?.attachmentsMore ?? 0,
        fileRead: file !== null,
        canRemove: authed.member.role === 'lca_admin',
      },
    },
    200,
    { 'Cache-Control': 'no-store' },
  )
}

export const onRequestDelete: PagesFunction<Env, 'id'> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveRemover(context.request, context.env)
  if (isResponse(authed)) return authed

  const id = String(context.params.id ?? '')
  if (!isArchiveId(id)) return errorResponse('Not found', 404)
  const body = await parseBody(context.request, mailArchiveRemoveRequestSchema)
  if (body instanceof Response) return body

  const db = context.env.DB
  const row = await db.prepare('SELECT r2_key FROM mail_archive WHERE id = ?').bind(id).first<{ r2_key: string | null }>()
  if (!row) return errorResponse('Not found', 404)
  const key = isArchiveKey(row.r2_key) ? row.r2_key : null
  if (key) {
    const bucket = noBucket(context.env)
    if (bucket) return bucket
  }

  // The record first: id, reason and who (the actor), nothing of the message.
  if (!(await recordRead(context.env, authed.member, 'mail_archive_removed', { id, reason: body.reason }))) {
    return errorResponse('This removal could not be recorded, so nothing was removed. Try again.', 503)
  }

  try {
    if (key) await context.env.MAIL_ARCHIVE!.delete(key)
    await db.prepare('DELETE FROM mail_archive WHERE id = ?').bind(id).run()
  } catch (err) {
    console.warn('mail archive: message not fully removed:', err instanceof Error ? err.name : typeof err)
    return errorResponse('The message could not be fully removed. Try again.', 503)
  }
  return jsonResponse({ removed: true }, 200, { 'Cache-Control': 'no-store' })
}
