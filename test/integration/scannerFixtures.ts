// test/integration/scannerFixtures.ts
//
// What the scanner's suites (WS15) share: the upload form as a browser sends
// it, the rows a scanned game needs written straight in, a pairing, a child
// profile, and the day's count. A stand-in photo is the opening bytes of its
// type and then text: the endpoint reads those bytes and decodes nothing.
// Every person and event here is made up.
import { env } from 'cloudflare:test'
import { invoke } from './harness'
import { scanDay, scanDayOfStored } from '../../domain/scanner/scanDay'
import { onRequestPost as scanJobsPost } from '../../functions/api/scan/jobs'
import type { Env } from '../../functions/types'

export const PHOTO = 'not-really-a-jpeg-but-close-enough'

const OPENINGS: Record<string, number[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff, 0xe0],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/webp': [...'RIFF0000WEBP'].map((c) => c.charCodeAt(0)),
}

/** A stand-in photo of a type: its opening bytes, then PHOTO. */
export function standInPhoto(type = 'image/jpeg'): Uint8Array {
  return new Uint8Array([...(OPENINGS[type] ?? []), ...new TextEncoder().encode(PHOTO)])
}

export interface FormFile {
  type?: string
  /** Text sent as the file, in place of the stand-in photo of its type. */
  bytes?: string
  name?: string
}

/** A multipart form body with the photos under "photos" and the fields beside them. */
export function scanForm(files: FormFile[], fields: Record<string, string> = {}): { bytes: Uint8Array; headers: Record<string, string> } {
  const boundary = '----scanner-form-boundary-0042'
  const parts: Array<string | Uint8Array> = []
  for (const [name, value] of Object.entries(fields)) {
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
  }
  files.forEach((file, i) => {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="photos"; filename="${file.name ?? `page-${i + 1}.jpg`}"\r\n`
      + `Content-Type: ${file.type ?? 'image/jpeg'}\r\n\r\n`,
      file.bytes ?? standInPhoto(file.type ?? 'image/jpeg'),
      '\r\n',
    )
  })
  const encoder = new TextEncoder()
  const chunks = [...parts, `--${boundary}--\r\n`].map((part) => (typeof part === 'string' ? encoder.encode(part) : part))
  const bytes = new Uint8Array(chunks.reduce((n, chunk) => n + chunk.length, 0))
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.length
  }
  return { bytes, headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` } }
}

/** POST /api/scan/jobs as `as`, with one photo unless more are given. */
export function postScan(as: string | undefined, files: FormFile[] = [{}], fields: Record<string, string> = {}, envOverride?: Partial<Env>) {
  const form = scanForm(files, fields)
  return invoke(scanJobsPost, { method: 'POST', path: '/api/scan/jobs', as, ...form, env: envOverride })
}

/** A member's count of scans on one Louisiana date. */
export async function usageOn(memberId: string, day: string): Promise<number> {
  const row = await env.DB.prepare('SELECT count FROM scan_usage WHERE member_id = ? AND day = ?').bind(memberId, day).first<{ count: number }>()
  return row?.count ?? 0
}

/** The day's count of scans for a member on the Louisiana date. */
export const usageToday = (memberId: string): Promise<number> => usageOn(memberId, scanDay())

/**
 * The Louisiana date a job started on, which is the date its scans are counted on. For a job a test has aged by a few
 * minutes this is yesterday in the first minutes after midnight in Louisiana.
 */
export async function jobDay(jobId: string): Promise<string> {
  const row = await env.DB.prepare('SELECT created_at FROM scan_jobs WHERE id = ?').bind(jobId).first<{ created_at: string }>()
  const day = row ? scanDayOfStored(row.created_at) : null
  if (day === null) throw new Error(`jobDay cannot read when job ${jobId} started`)
  return day
}

let seq = 0
const nextId = (prefix: string) => `${prefix}-${++seq}-${Date.now().toString(36)}`

/** A child profile its guardian looks after (members.guardian_id), with an active membership unless told. */
export async function seedChild(guardianId: string, opts: { fullName?: string; membershipStatus?: string } = {}): Promise<string> {
  const id = nextId('child')
  await env.DB.prepare(
    `INSERT INTO members (id, email, full_name, membership_status, guardian_id)
     VALUES (?, ?, ?, ?, ?)`,
  ).bind(id, `${id}@test.lca`, opts.fullName ?? `Child ${id}`, opts.membershipStatus ?? 'active', guardianId).run()
  return id
}

/** A pairing in an event: one tournament_games row. */
export async function seedPairing(opts: {
  tournamentId: string
  white: string | null
  black: string | null
  round?: number
  board?: number
  section?: string
  result?: string
}): Promise<string> {
  const id = nextId('tg')
  await env.DB.prepare(
    `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, opts.tournamentId, opts.round ?? 1, opts.board ?? 1, opts.section ?? 'Open', opts.white, opts.black, opts.result ?? 'pending').run()
  return id
}

export const SAMPLE_PGN = '[Event "Example Open"]\n[White "Player One"]\n[Black "Player Two"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0'

export interface SeedGameOptions {
  memberId: string
  startedBy?: string
  status?: 'reading' | 'unreadable' | 'to_check' | 'checked'
  jobStatus?: 'reading' | 'read' | 'unreadable' | 'failed'
  flagsOpen?: number | null
  pgn?: string | null
  gameId?: string | null
  linked?: boolean
  shareSlug?: string | null
  pages?: number
  keepPhoto?: boolean
  /** When the job started, as datetime('now') writes it; now by default. */
  createdAt?: string
  /** Put the upload's photos in the bucket, as POST /api/scan/jobs does. */
  photos?: boolean
}

/** A scan job and its one game, written straight in. Answers both ids. */
export async function seedScannedGame(opts: SeedGameOptions): Promise<{ jobId: string; id: string }> {
  const jobId = nextId('job')
  const id = nextId('game')
  const pages = opts.pages ?? 1
  const created = opts.createdAt ?? null
  await env.DB.prepare(
    `INSERT INTO scan_jobs (id, started_by, pages, status, reading_json, created_at) VALUES (?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
  ).bind(jobId, opts.startedBy ?? opts.memberId, pages, opts.jobStatus ?? 'read',
    (opts.jobStatus ?? 'read') === 'read' ? JSON.stringify([{ header: { legibility: 'clear' }, rows: [] }]) : null, created).run()
  await env.DB.prepare(
    `INSERT INTO scanned_games (id, job_id, member_id, status, flags_open, pgn, final_fen, move_count, game_id, linked_at, linked_by,
                                share_slug, keep_photo, white_name, black_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Player One', 'Player Two', COALESCE(?, datetime('now')))`,
  ).bind(
    id, jobId, opts.memberId, opts.status ?? 'checked',
    opts.flagsOpen === undefined ? 0 : opts.flagsOpen,
    opts.pgn === undefined ? SAMPLE_PGN : opts.pgn,
    opts.pgn === null ? null : 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
    opts.pgn === null ? null : 3,
    opts.gameId ?? null,
    opts.linked ? '2026-10-24 18:00:00' : null,
    opts.linked ? opts.memberId : null,
    opts.shareSlug ?? null,
    opts.keepPhoto ? 1 : 0,
    created,
  ).run()
  const bucket = (env as unknown as Env).SCANS
  if (opts.photos && bucket) {
    for (let page = 1; page <= pages; page++) {
      await bucket.put(`scans/${jobId}/${page}`, `${PHOTO}-${page}`, { httpMetadata: { contentType: 'image/jpeg' } })
      if (opts.keepPhoto) await bucket.put(`kept/${id}/${page}`, `${PHOTO}-${page}`, { httpMetadata: { contentType: 'image/jpeg' } })
    }
  }
  return { jobId, id }
}

/** Whether the bucket holds a key. */
export async function inBucket(key: string): Promise<boolean> {
  return (await (env as unknown as Env).SCANS?.head(key)) != null
}
