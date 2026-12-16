// functions/api/admin/mail-archive/[id].ts
//
// GET /api/admin/mail-archive/:id
//   one archived message: its headers and its plain text, read from the stored .eml file, and the names of its attachments.
//
// Admin's Mail archive page (mailArchive); the same readers and the same 404 while MAIL_ARCHIVE_ON is unset as the list
// (./../mail-archive.ts). Text only, never HTML: a message's HTML part is turned into plain text, and nothing the message
// holds is made into markup. Attachments are named and never served; their content is only in the original file, which the
// download route gives. An id that is not 32 hex digits, or that no row has, answers 404, and the bucket is asked only for a
// key of the archive's own shape (mail/YYYY/MM/<id>.eml), never for whatever a row happens to hold. A row whose file is
// missing or cannot be read is still answered, from the row, with fileRead false. Each read is written to the Admin activity
// log first, naming the message by its id; if that row cannot be written nothing is shown.
import { isArchiveId, isArchiveKey } from '../../../../domain/mail/archive'
import type { Env } from '../../../types'
import { isResponse, requireMailArchiveReader } from '../../../utils/auth'
import { ARCHIVE_COLUMNS, itemOf, notRecorded, recordRead, switchedOff, type ArchiveRow } from '../../../utils/mail/archiveReads'
import { readForPage } from '../../../utils/mail/archiveParse'
import { errorResponse, handleOptions, jsonResponse } from '../../../utils/response'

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
      },
    },
    200,
    { 'Cache-Control': 'no-store' },
  )
}
