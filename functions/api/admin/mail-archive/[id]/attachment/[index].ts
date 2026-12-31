// functions/api/admin/mail-archive/[id]/attachment/[index].ts
//
// GET /api/admin/mail-archive/:id/attachment/:index
//   one attachment of an archived message, taken out of its stored .eml file, as a download.
//
// The same readers (requireMailArchiveReader), the same 404 while MAIL_ARCHIVE_ON is unset and the same Admin activity row
// ('mail_archive_download', naming the message by its id and the attachment's place, never its name) as the original file's
// download (../download.ts), written before the first byte goes. `index` is the place the message's own answer gives each
// attachment (0 to 24, as the page lists them); anything else is 404. The bucket is asked only for a key of the archive's own
// shape. The answer can never be shown by a browser or run: whatever the message says its kind is, it is sent as
// application/octet-stream with Content-Disposition: attachment, X-Content-Type-Options: nosniff and a policy that lets nothing
// in it run. The file's name is the message's own only after it is cleaned (attachmentFilename): no folders, no quotes, no
// control or non-ASCII characters in the plain name, never longer than 100 characters, and a plain name when nothing is left.
// 404 for a malformed id or place, a row or file that is not there, or a place with no attachment; 413 for a message too large
// to open here (the original can still be downloaded); 503 with no bucket bound.
import { ATTACHMENTS_SHOWN_MAX, isArchiveId, isArchiveKey } from '../../../../../../domain/mail/archive'
import type { Env } from '../../../../../types'
import { isResponse, requireMailArchiveReader } from '../../../../../utils/auth'
import { attachmentFilename, linkInFile, noBucket, notRecorded, recordRead, switchedOff } from '../../../../../utils/mail/archiveReads'
import { readAttachment } from '../../../../../utils/mail/archiveParse'
import { errorResponse, handleOptions } from '../../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env, 'id' | 'index'> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveReader(context.request, context.env)
  if (isResponse(authed)) return authed

  const id = String(context.params.id ?? '')
  const place = String(context.params.index ?? '')
  if (!isArchiveId(id) || !/^\d{1,2}$/.test(place)) return errorResponse('Not found', 404)
  const index = Number(place)
  if (index >= ATTACHMENTS_SHOWN_MAX) return errorResponse('Not found', 404)
  const row = await context.env.DB.prepare('SELECT r2_key FROM mail_archive WHERE id = ?').bind(id).first<{ r2_key: string | null }>()
  if (!row || !isArchiveKey(row.r2_key)) return errorResponse('Not found', 404)
  const bucket = noBucket(context.env)
  if (bucket) return bucket

  // Nothing is sent, and no read is recorded, for a file that is gone or has no attachment at that place.
  let read: Awaited<ReturnType<typeof readAttachment>>
  try {
    const object = await context.env.MAIL_ARCHIVE!.get(row.r2_key)
    if (!object) return errorResponse('Not found', 404)
    read = await readAttachment(await object.arrayBuffer(), index)
  } catch {
    return errorResponse('The attachment could not be read. Try again.', 503)
  }
  if (read.status === 'too_large') return errorResponse('This message is too large to open one file from here. Download the original instead.', 413)
  if (read.status === 'unreadable') return errorResponse('The attachment could not be read. Download the original instead.', 422)
  if (read.status === 'withheld') return linkInFile()
  if (read.status !== 'ok') return errorResponse('Not found', 404)

  if (!(await recordRead(context.env, authed.member, 'mail_archive_download', { id, attachment: index }))) return notRecorded()

  const name = attachmentFilename(read.name, `attachment-${index + 1}`)
  const body = read.bytes.buffer.slice(read.bytes.byteOffset, read.bytes.byteOffset + read.bytes.byteLength) as ArrayBuffer
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Content-Length': String(read.bytes.byteLength),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    },
  })
}
