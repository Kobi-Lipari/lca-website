// src/areas/workspace/eventFile.ts
//
// "Download my event file": the roster, pairings, results and whatever is still
// waiting in the outbox, as one JSON file with the standings as CSV inside it
// (and the same CSV alone for a spreadsheet). The console also keeps one of
// these on the device after each round closes, and downloads it. The standings
// here are the score each player has from the results, ordered within their
// section; they carry no tiebreaks, which the rating report and the public
// standings page work out.
import { defuseFormula } from '@domain/csv/formula'
import type { ApiManageRosterPlayer, ApiTournamentGame } from '@/lib/api'
import type { OutboxEntry } from './consoleOutbox'
import { activePlayers, lastPairedRound, roundCount } from './consoleState'
import { copyStore, type RecordStore } from './deviceStore'

export interface EventFileInput {
  event: { id: string; name: string; date: string; rounds: number; status: string }
  roster: readonly ApiManageRosterPlayer[]
  games: readonly ApiTournamentGame[]
  /** What still waits on this device, with the results above already laid over the server's. */
  waiting: readonly OutboxEntry[]
  savedAt: Date
  /** Why the file was made: a press of the button, or a round closing. */
  reason: 'download' | { round: number }
}

const points = (result: string, side: 'w' | 'b'): number => {
  if (result === '1/2-1/2') return 0.5
  if (result === 'bye') return side === 'w' ? 1 : 0
  if (result === 'bye-half') return side === 'w' ? 0.5 : 0
  if (result.startsWith('1-0')) return side === 'w' ? 1 : 0
  if (result.startsWith('0-1')) return side === 'w' ? 0 : 1
  return 0
}

const esc = (v: string | number | null | undefined) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** One row per active player: section, rank in the section, name, USCF ID, rating and score. A round past `advertised` is a playoff and adds nothing. */
export function buildStandingsCsv(roster: readonly ApiManageRosterPlayer[], games: readonly ApiTournamentGame[], advertised = Infinity): string {
  const score = new Map<string, number>()
  for (const g of games) {
    if (g.round > advertised) continue
    if (g.white_member_id) score.set(g.white_member_id, (score.get(g.white_member_id) ?? 0) + points(g.result, 'w'))
    if (g.black_member_id) score.set(g.black_member_id, (score.get(g.black_member_id) ?? 0) + points(g.result, 'b'))
  }
  const players = activePlayers(roster).map((p) => ({ p, s: score.get(p.member_id) ?? 0 }))
  players.sort((a, b) => a.p.section.localeCompare(b.p.section) || b.s - a.s || a.p.full_name.localeCompare(b.p.full_name))
  const rank = new Map<string, number>()
  const lines = ['Section,Rank,Name,USCF ID,Rating,Score']
  for (const { p, s } of players) {
    const n = (rank.get(p.section) ?? 0) + 1
    rank.set(p.section, n)
    lines.push([defuseFormula(p.section), n, defuseFormula(p.full_name), defuseFormula(p.uscf_id ?? ''), p.uscf_rating, s].map(esc).join(','))
  }
  return `${lines.join('\n')}\n`
}

export function buildEventFile(input: EventFileInput) {
  return {
    format: 'lca-event-file',
    version: 1,
    savedAt: input.savedAt.toISOString(),
    reason: input.reason === 'download' ? 'download' : `round ${input.reason.round} closed`,
    event: input.event,
    roster: input.roster,
    games: input.games,
    waitingToUpload: input.waiting.map((e) => ({
      kind: e.kind, target: e.targetId, label: e.label, result: e.result, expected: e.expected, change: e.change, state: e.state,
      enteredBy: e.enteredBy, enteredAt: new Date(e.createdAt).toISOString(), serverResult: e.serverResult, message: e.message,
    })),
    standingsCsv: buildStandingsCsv(input.roster, input.games, input.event.rounds),
  }
}

export const eventFileName = (name: string, savedAt: Date, suffix = 'event-file.json') =>
  `${name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'event'}-${suffix.replace('event-file.json', `${savedAt.toISOString().slice(0, 16).replace(/[-:T]/g, '')}-event-file.json`)}`

/** Saves text as a file through the browser; answers false where the browser cannot (no object URLs). */
export function downloadText(fileName: string, text: string, type: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    URL.revokeObjectURL(url)
    return true
  } catch {
    return false
  }
}

const backupKey = (userId: string, eventId: string) => `eventfile|${userId}|${eventId}`

export interface KeptFile { round: number; savedAt: string; text: string }

/** Keeps the file made when a round closed, on the device; only the latest round's. */
export async function keepEventFile(userId: string, eventId: string, round: number, text: string, savedAt: Date, store: RecordStore = copyStore()): Promise<boolean> {
  try {
    const out = await store.put(backupKey(userId, eventId), JSON.stringify({ round, savedAt: savedAt.toISOString(), text } satisfies KeptFile))
    return out.persisted
  } catch {
    return false
  }
}

export async function loadKeptEventFile(userId: string, eventId: string, store: RecordStore = copyStore()): Promise<KeptFile | null> {
  try {
    const key = backupKey(userId, eventId)
    const hit = (await store.list(key)).find((r) => r.key === key)
    return hit ? (JSON.parse(hit.value) as KeptFile) : null
  } catch {
    return null
  }
}

/** The last round that is paired and has every result in, or 0. */
export function closedRound(games: readonly ApiTournamentGame[]): number {
  const last = lastPairedRound(games)
  if (last === 0) return 0
  const c = roundCount(games, last)
  return c.boards > 0 && c.left === 0 ? last : 0
}
