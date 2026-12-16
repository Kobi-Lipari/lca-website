// functions/utils/live/published.ts
//
// Which games a visitor may see (WS07). A round is public once a director has
// published it for its section (a round_publications row); an event that is
// over, finished or completed, shows every game it has, whatever rows it holds,
// since its record is final. Nothing else leaves the server: a pairing a
// director has drafted, or re-paired, is not public until it is published.
//
// NEW_LIVE_ON is the server's side of the newLive switch (src/lib/features.ts),
// kept equal to it by test/unit/new-live-switch.test.ts. The two public event
// routes that today answer every game (GET /api/tournaments/:id and
// GET /api/me/tournament-games) hold back unpublished rounds only while it is
// set, so with the switch off they answer as they always did. The live
// endpoint itself serves only the live pages and always applies the rule.
import type { Db } from '../../db/client'
import { roundPublications } from '../../db/schema'
import { eq } from 'drizzle-orm'

export const NEW_LIVE_ON = false

/** The key of one published round in one section. */
export const roundKey = (round: number, sectionId: string | null): string => `${round}:${sectionId ?? ''}`

/** Whether an event is over, so that every game of it is public. */
export const isOver = (t: { status: string; live_state: string }): boolean => t.status === 'completed' || t.live_state === 'finished'

/** The published rounds of one event, as roundKey values. */
export async function publishedKeys(db: Db, tournamentId: string): Promise<Set<string>> {
  const rows = await db.select({ round: roundPublications.round, sectionId: roundPublications.sectionId })
    .from(roundPublications).where(eq(roundPublications.tournamentId, tournamentId))
  return new Set(rows.map((r) => roundKey(r.round, r.sectionId)))
}

/** Whether one game is public, given the event's published rounds. */
export function isPublicGame(game: { round: number; section_id: string | null }, published: ReadonlySet<string>, over: boolean): boolean {
  return over || (game.section_id !== null && published.has(roundKey(game.round, game.section_id)))
}
