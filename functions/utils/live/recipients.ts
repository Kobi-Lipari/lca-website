// functions/utils/live/recipients.ts
//
// Who a round's pairings email is for, behind one function so the real helper of the households work
// (`recipientsFor`, WS06: a player's own login address plus every guardian with copies on, grouped per address) can
// take its place without the alerts changing. Until it lands this reads what the site has: a child's profile
// (members.guardian_id) carries the guardian's address as its own, as the registration emails already rely on, and
// the guardian is the person who holds that entry's switch.
//
// The lines it answers are candidates; domain/live/roundAlerts.ts groups them per address and alerts.ts queues them.
// A player whose entry names this round as a bye gets no line: nothing is paired for them.
import type { CandidateLine } from '../../../domain/live/roundAlerts'
import { readEntries, readFollowers, readOptOuts, type EntryRow } from './alertsDb'

/** What the recipients are read for. */
export interface RecipientArgs {
  tournamentId: string
  tournamentName: string
  round: number
  /** The section names the publish names; null is every section. */
  sectionNames: readonly string[] | null
  /** Whether the people who follow a player or the event get a line too (FOLLOWER_ALERTS_ON). */
  includeFollowers: boolean
}

function byeRoundsOf(raw: string | null): number[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

/** A first name for a line: the profile's first name, else the first word of the full name. */
export function firstNameOf(entry: Pick<EntryRow, 'playerFirstName' | 'playerName'>): string {
  const first = (entry.playerFirstName ?? '').trim() || entry.playerName.trim().split(/\s+/)[0]
  return first || 'Player'
}

/** The words about where the player plays: "Open, board 4". */
function whereWords(entry: EntryRow): string {
  return entry.board ? `${entry.section}, board ${entry.board}` : entry.section
}

/** The member who holds an entry's switch and gets its email: the guardian for a child's profile, else the player. */
export function holderOf(entry: Pick<EntryRow, 'guardianId' | 'playerId'>): string {
  return entry.guardianId ?? entry.playerId
}

export async function recipientsForRound(db: D1Database, args: RecipientArgs): Promise<CandidateLine[]> {
  const entries = (await readEntries(db, args.tournamentId, args.round, args.sectionNames)).filter((e) => !byeRoundsOf(e.byeRounds).includes(args.round))
  const optedOut = await readOptOuts(db, entries.map((e) => e.registrationId))
  const lines: CandidateLine[] = []
  const holders = new Set<string>()

  for (const entry of entries) {
    const holder = holderOf(entry)
    holders.add(holder)
    if (optedOut.has(`${entry.registrationId}|${holder}`)) continue
    lines.push({
      address: entry.guardianEmail ?? entry.playerEmail,
      name: firstNameOf(entry),
      text: whereWords(entry),
      reason: entry.guardianId ? 'guardian' : 'player',
      memberId: holder,
      sectionId: entry.sectionKey,
    })
  }
  if (!args.includeFollowers) return lines

  const keys = [...new Set(entries.map((e) => e.playerUscfId).filter((k): k is string => !!k))]
  const byKey = new Map<string, EntryRow[]>()
  for (const e of entries) if (e.playerUscfId) byKey.set(e.playerUscfId, [...(byKey.get(e.playerUscfId) ?? []), e])
  const followers = await readFollowers(db, args.tournamentId, keys)
  const hasPlayerLine = new Set<string>()
  for (const f of followers) {
    if (f.kind !== 'player') continue
    for (const e of byKey.get(f.key) ?? []) {
      // Someone who already gets this entry's own line is not told twice.
      if (holderOf(e) === f.memberId) continue
      hasPlayerLine.add(f.memberId)
      lines.push({ address: f.email, name: firstNameOf(e), text: whereWords(e), reason: 'follower', memberId: f.memberId, sectionId: e.sectionKey, followKey: f.key })
    }
  }
  for (const f of followers) {
    // A follower of the event who is also an entrant, or follows a player in it, has lines already.
    if (f.kind !== 'event' || holders.has(f.memberId) || hasPlayerLine.has(f.memberId)) continue
    lines.push({ address: f.email, name: args.tournamentName, text: `Round ${args.round} pairings are posted`, reason: 'follower', memberId: f.memberId, sectionId: null })
  }
  return lines
}
