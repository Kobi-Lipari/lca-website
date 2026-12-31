// functions/api/admin/mail-archive/[id]/download.ts
//
// GET /api/admin/mail-archive/:id/download
//   the original message, the stored .eml file from the archive's bucket, as a download.
//
// The same readers and the same 404 while MAIL_ARCHIVE_ON is unset as the rest of the archive's routes. The answer is the
// file as it arrived, less the one-time links of an email about signing in (utils/mail/archiveLinks.ts), with Content-Disposition: attachment (its name made from the message's id alone, never from anything
// the message says), X-Content-Type-Options: nosniff, and a policy that lets nothing in it run, so a browser saves it and
// never opens it. Attachments are inside the file. An id that is not 32 hex digits, a row that is not there, a row whose key
// is not of the archive's own shape and a file that is gone answer 404, and the bucket is never asked for any other key.
// With no bucket bound the answer is 503. The download is written to the Admin activity log before the first byte goes.
import { isArchiveId, isArchiveKey } from '../../../../../domain/mail/archive'
import type { Env } from '../../../../types'
import { isResponse, requireMailArchiveReader } from '../../../../utils/auth'
import { messageWithoutLinks } from '../../../../utils/mail/archiveLinks'
import { linkInFile, noBucket, notRecorded, recordRead, switchedOff } from '../../../../utils/mail/archiveReads'
import { errorResponse, handleOptions } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env, 'id'> = async (context) => {
  const off = switchedOff()
  if (off) return off
  const authed = await requireMailArchiveReader(context.request, context.env)
  if (isResponse(authed)) return authed

  const id = String(context.params.id ?? '')
  if (!isArchiveId(id)) return errorResponse('Not found', 404)
  const row = await context.env.DB.prepare('SELECT r2_key FROM mail_archive WHERE id = ?').bind(id).first<{ r2_key: string | null }>()
  if (!row || !isArchiveKey(row.r2_key)) return errorResponse('Not found', 404)
  const bucket = noBucket(context.env)
  if (bucket) return bucket

  // A file that is gone is a 404 and no read to record; the file is opened only after the read is written.
  if (!(await context.env.MAIL_ARCHIVE!.head(row.r2_key))) return errorResponse('Not found', 404)
  if (!(await recordRead(context.env, authed.member, 'mail_archive_download', { id }))) return notRecorded()
  const object = await context.env.MAIL_ARCHIVE!.get(row.r2_key)
  if (!object) return errorResponse('Not found', 404)

  const file = await messageWithoutLinks(await object.arrayBuffer())
  if (!file) return linkInFile()

  return new Response(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'message/rfc822',
      'Content-Disposition': `attachment; filename="lca-mail-${id.slice(0, 12)}.eml"`,
      'Content-Length': String(file.byteLength),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    },
  })
}
