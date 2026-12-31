// workers/mail-archive/src/index.ts
//
// The mail archive Worker (lca-mail-archive). Cloudflare Email Routing hands it each message that arrives at an
// @louisianachess.org address. For each one it
//
//   1. stores the original, byte for byte, as mail/YYYY/MM/<id>.eml in the archive's private bucket,
//   2. passes the message on to the people its address went to before this Worker existed (mail_archive_routes), and
//      always to the shared inbox as well, so nothing changes in anyone's inbox and no message is only ever in one
//      person's box. An address with no route goes to the shared inbox alone, and
//   3. files one row about it in the site's database (mail_archive: who, when, subject, size, a short snippet, the first 2,000
//      characters of its text for the list's words search, a simple likely-junk flag, and how the passing on ended). The
//      message is passed on before the slow work of reading it, so a message is never held up, or lost, by the archive.
//   4. If the message holds a one-time link of an email about signing in, the stored file is replaced by the same message
//      without it. The people it was passed on to have it whole.
//   5. With HELP_REPLIES_ON set, a reply that arrives at a help request's own reply address is also added to that
//      request (step 5 below). Unset, this step does nothing.
//
// Mail is never lost to the archive's own trouble:
//   - If the bucket or the database fails, or the message cannot be read, the failure is logged and the message is still passed on.
//   - If the message cannot be passed on to any address, this Worker throws, and Cloudflare sends the message back to
//     its sender as a bounce instead of dropping it. If some addresses took it and others did not, the message is in
//     those inboxes and in the archive, so the Worker does not throw; the row says 'partial'.
//   - If the shared inbox is not set and the address has no route, there is nobody to pass it to: it throws.
//
// The Worker logs ids and error names only, never an address, a subject or any of a message's words.
import {
  archiveKey,
  forwardPlan,
  forwardStatusOf,
  newArchiveId,
  normalizeAddress,
  readDestinations,
  storedTime,
  withoutPlusTag,
  type ForwardStatus,
} from '../../../domain/mail/archive'
import { PARSE_MAX_BYTES, parseForArchive, type ArchiveFacts } from '../../../functions/utils/mail/archiveParse'
import { messageWithoutLinks } from '../../../functions/utils/mail/archiveLinks'
import { fileHelpReply } from '../../../functions/utils/mail/helpReplies'
import { helpTicketOf } from '../../../domain/mail/helpReply'

export interface Env {
  DB: D1Database
  MAIL_ARCHIVE: R2Bucket
  /** The shared inbox every message is also passed on to. */
  SHARED_INBOX?: string
}

/** The part of Cloudflare's message this Worker uses, so a test can hand it a plain object. */
export type MailMessage = Pick<ForwardableEmailMessage, 'from' | 'to' | 'raw' | 'rawSize' | 'headers' | 'forward'>

const EMPTY_FACTS: ArchiveFacts = { headerFrom: null, headerTo: null, headerCc: null, subject: null, hasAttachments: false, snippet: '', searchText: '', likelyJunk: false }

function problem(what: string, id: string, err: unknown): void {
  console.warn(`mail archive: ${what} (${id}): ${err instanceof Error ? err.name : typeof err}`)
}

/** The people a message to `address` was passed on to before: its own route, or its route without a "+tag". */
export async function routeFor(db: D1Database, address: string): Promise<string[]> {
  const candidates = [...new Set([address, withoutPlusTag(address)])]
  for (const candidate of candidates) {
    const row = await db.prepare('SELECT destinations FROM mail_archive_routes WHERE address = ?').bind(candidate).first<{ destinations: string }>()
    if (row) return readDestinations(row.destinations)
  }
  return []
}

/** The facts of a message when its file could not be read: only what Cloudflare itself gives. */
function factsFromHeaders(headers: Headers | undefined): ArchiveFacts {
  if (!headers) return EMPTY_FACTS
  const get = (name: string) => {
    try {
      return headers.get(name)
    } catch {
      return null
    }
  }
  return { ...EMPTY_FACTS, headerFrom: get('from'), headerTo: get('to'), headerCc: get('cc'), subject: get('subject') }
}

/**
 * Replaces a stored file by the same message without its one-time sign-in links, when it has any. A message too large to
 * go through, or one whose link cannot be taken out, stays as it came; the site takes these links out of whatever it shows,
 * and sends no file that still has one.
 */
async function storeWithoutLinks(env: Env, key: string, raw: ArrayBuffer, id: string): Promise<void> {
  if (raw.byteLength > PARSE_MAX_BYTES) return
  try {
    const file = await messageWithoutLinks(raw)
    if (file && file.byteLength > 0 && !sameBytes(file, new Uint8Array(raw))) await env.MAIL_ARCHIVE.put(key, file, { httpMetadata: { contentType: 'message/rfc822' } })
  } catch (err) {
    problem('could not take the sign-in links out of the file', id, err)
  }
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, i) => byte === b[i])

/** One message in, handled as the header above says. Throws only when the message could not be passed on to anyone. */
export async function handleEmail(message: MailMessage, env: Env, now: Date = new Date()): Promise<void> {
  const id = newArchiveId()
  const key = archiveKey(id, now)
  const to = normalizeAddress(message.to ?? '')
  const from = normalizeAddress(message.from ?? '')

  // 1. Read and keep the original. The stream can be read once, so it is read first, whole.
  let raw: ArrayBuffer | null = null
  try {
    raw = await new Response(message.raw).arrayBuffer()
  } catch (err) {
    problem('could not read the message', id, err)
  }
  let storedKey: string | null = null
  if (raw) {
    try {
      await env.MAIL_ARCHIVE.put(key, raw, { httpMetadata: { contentType: 'message/rfc822' } })
      storedKey = key
    } catch (err) {
      problem('could not store the file', id, err)
    }
  }

  // 2. Pass it on, before anything slow is done with it, so the message is on its way whatever happens to the archive after.
  // A route that cannot be read leaves the shared inbox alone, which is still a place the message goes.
  let routed: string[] = []
  try {
    routed = await routeFor(env.DB, to)
  } catch (err) {
    problem('could not read the route', id, err)
  }
  const plan = forwardPlan(routed, env.SHARED_INBOX ?? '')
  let accepted = 0
  for (const destination of plan) {
    try {
      await message.forward(destination)
      accepted += 1
    } catch (err) {
      problem('a destination refused the message', id, err)
    }
  }
  const status: ForwardStatus = forwardStatusOf(accepted, plan.length)

  // 3. File the row, with how the forwarding ended. A message the parser cannot read still gets a row, from the top of its file.
  let likelyJunk = false
  try {
    const facts = raw ? await parseForArchive(raw) : factsFromHeaders(message.headers)
    likelyJunk = facts.likelyJunk
    const size = raw ? raw.byteLength : (message.rawSize ?? 0)
    await env.DB.prepare(
      `INSERT INTO mail_archive
         (id, received_at, direction, envelope_from, envelope_to, header_from, header_to, header_cc, subject, size, has_attachments, snippet, r2_key, forward_status, search_text, likely_junk)
       VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id, storedTime(now), from, to, facts.headerFrom, facts.headerTo, facts.headerCc, facts.subject, size, facts.hasAttachments ? 1 : 0, facts.snippet, storedKey, status,
        facts.searchText, facts.likelyJunk ? 1 : 0,
      )
      .run()
  } catch (err) {
    problem('could not file the row', id, err)
  }

  // 4. The stored file without its one-time sign-in links, once the message is on its way and filed.
  if (raw && storedKey) await storeWithoutLinks(env, storedKey, raw, id)

  // 5. A reply about a help request, sent to the reply address the site's own email carried, is also filed with that
  // request (functions/utils/mail/helpReplies.ts), while HELP_REPLIES_ON is set. The message has been kept and passed on
  // already, so nothing here can hold it up or lose it; a failure is logged and the reply is simply mail, as before.
  if (raw && helpTicketOf(to)) {
    try {
      const headers = message.headers
      const verdict = await fileHelpReply(env.DB, {
        to, raw, likelyJunk,
        header: (name) => {
          try {
            return headers?.get(name) ?? null
          } catch {
            return null
          }
        },
      })
      if (verdict !== 'filed' && verdict !== 'off') console.log(`mail archive: a help request reply was not filed (${id}): ${verdict}`)
    } catch (err) {
      problem('could not file a help request reply', id, err)
    }
  }

  if (accepted === 0) {
    // Giving the message back is what makes Cloudflare bounce it to the sender instead of dropping it.
    throw new Error(plan.length === 0 ? 'The message has nowhere to go: no route and no shared inbox' : `The message could not be passed on to any of ${plan.length} addresses`)
  }
}

export default {
  async email(message, env) {
    await handleEmail(message, env)
  },
} satisfies ExportedHandler<Env>
