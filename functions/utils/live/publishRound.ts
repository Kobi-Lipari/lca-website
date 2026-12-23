// functions/utils/live/publishRound.ts
//
// A director's publish of one round (WS07, WS08): the only writer of round_publications. A round is
// public, section by section, once a row says so (functions/utils/live/published.ts).
//
// Rules, one reading of the spec:
// - A section can be published for a round only if that round has pairings in it.
// - Rounds go out in order: every earlier round that has pairings in the section must already be
//   published there, so a player never sees round 3 before round 2.
// - Unpublishing goes the other way: a round comes back only while no later round is published in the
//   section, and, unless the request passes force, only while the round has no results entered.
// - Both are idempotent. A repeat changes nothing, bumps no version and says so (`changed: false`).
// - Publishing sets live_state = 'live' and current_round to the latest published round; taking back the
//   last published round returns an event that was live to idle. A finished event is left alone.
export interface SectionRow { id: string; name: string }

export type PublishOutcome =
  | { ok: true; round: number; changed: boolean; /** The ids of the sections this request published for the first time; empty for a repeat, a status read and a take-back. */ fresh: string[]; sections: Array<{ id: string; name: string; published: boolean }>; liveState: string; currentRound: number | null; resultsEntered: number }
  | { ok: false; status: 400 | 404 | 409; error: string }

interface EventRow { id: string; name: string; rounds: number; live_state: string; current_round: number | null }

async function readEvent(db: D1Database, tournamentId: string): Promise<EventRow | null> {
  return db.prepare('SELECT id, name, rounds, live_state, current_round FROM tournaments WHERE id = ?')
    .bind(tournamentId).first<EventRow>()
}

async function readSections(db: D1Database, tournamentId: string): Promise<SectionRow[]> {
  const { results } = await db.prepare(
    'SELECT id, name FROM tournament_sections WHERE tournament_id = ? AND archived_at IS NULL ORDER BY position, name',
  ).bind(tournamentId).all<SectionRow>()
  return results ?? []
}

/** Section id → rounds that have games in it. */
async function pairedRounds(db: D1Database, tournamentId: string): Promise<Map<string, number[]>> {
  const { results } = await db.prepare(
    `SELECT DISTINCT section_id, round FROM tournament_games
      WHERE tournament_id = ? AND section_id IS NOT NULL ORDER BY round`,
  ).bind(tournamentId).all<{ section_id: string; round: number }>()
  const map = new Map<string, number[]>()
  for (const r of results ?? []) map.set(r.section_id, [...(map.get(r.section_id) ?? []), r.round])
  return map
}

/** Section id → published rounds. */
async function publishedRounds(db: D1Database, tournamentId: string): Promise<Map<string, number[]>> {
  const { results } = await db.prepare(
    'SELECT section_id, round FROM round_publications WHERE tournament_id = ? ORDER BY round',
  ).bind(tournamentId).all<{ section_id: string; round: number }>()
  const map = new Map<string, number[]>()
  for (const r of results ?? []) map.set(r.section_id, [...(map.get(r.section_id) ?? []), r.round])
  return map
}

const validRound = (round: number) => Number.isInteger(round) && round >= 1 && round <= 99

type Refused = { ok: false; status: 400 | 404 | 409; error: string }
const refuse = (status: Refused['status'], error: string): { error: Refused } => ({ error: { ok: false, status, error } })

async function prepare(db: D1Database, tournamentId: string, round: number, sectionIds: readonly string[] | null): Promise<{ error: Refused } | { event: EventRow; sections: SectionRow[] }> {
  if (!validRound(round)) return refuse(400, 'Invalid round')
  const event = await readEvent(db, tournamentId)
  if (!event) return refuse(404, 'Event not found')
  // An extra round (a playoff) can be paired past the advertised number, so it can be published too, once it has pairings.
  if (round > event.rounds) {
    const extra = await db.prepare('SELECT 1 AS paired FROM tournament_games WHERE tournament_id = ? AND round = ? LIMIT 1').bind(tournamentId, round).first()
    if (!extra) return refuse(400, `This event has ${event.rounds} rounds`)
  }
  const sections = await readSections(db, tournamentId)
  if (sectionIds) {
    const known = new Set(sections.map((s) => s.id))
    const stray = sectionIds.find((id) => !known.has(id))
    if (stray) return refuse(400, 'That section is not part of this event')
  }
  return { event, sections }
}

async function summary(db: D1Database, tournamentId: string, round: number, sections: SectionRow[], changed: boolean, fresh: string[] = []): Promise<PublishOutcome> {
  const event = await readEvent(db, tournamentId)
  const paired = await pairedRounds(db, tournamentId)
  const published = await publishedRounds(db, tournamentId)
  const entered = await db.prepare(
    `SELECT COUNT(*) AS n FROM tournament_games
      WHERE tournament_id = ? AND round = ? AND section_id IS NOT NULL AND result NOT IN ('pending', 'bye')`,
  ).bind(tournamentId, round).first<{ n: number }>()
  return {
    ok: true,
    round,
    changed,
    fresh,
    resultsEntered: entered?.n ?? 0,
    sections: sections
      .filter((s) => paired.get(s.id)?.includes(round))
      .map((s) => ({ id: s.id, name: s.name, published: published.get(s.id)?.includes(round) ?? false })),
    liveState: event?.live_state ?? 'idle',
    currentRound: event?.current_round ?? null,
  }
}

/** Where a round stands, for the console: each section with pairings in it, and whether it is published. */
export async function roundStatus(db: D1Database, tournamentId: string, round: number): Promise<PublishOutcome> {
  const ready = await prepare(db, tournamentId, round, null)
  if ('error' in ready) return ready.error
  return summary(db, tournamentId, round, ready.sections, false)
}

export async function publishRoundFor(
  db: D1Database,
  ask: { tournamentId: string; round: number; sectionIds?: readonly string[] | null; memberId: string },
): Promise<PublishOutcome> {
  const { tournamentId, round, memberId } = ask
  const ready = await prepare(db, tournamentId, round, ask.sectionIds ?? null)
  if ('error' in ready) return ready.error
  const { event, sections } = ready
  if (event.live_state === 'finished') return { ok: false, status: 409, error: 'This event is finished, so its rounds are already public.' }

  const paired = await pairedRounds(db, tournamentId)
  const published = await publishedRounds(db, tournamentId)
  const chosen = ask.sectionIds && ask.sectionIds.length > 0 ? new Set(ask.sectionIds) : null
  const targets = sections.filter((s) => (chosen ? chosen.has(s.id) : true) && paired.get(s.id)?.includes(round))
  if (targets.length === 0) return { ok: false, status: 409, error: `Round ${round} has no pairings yet. Pair it first.` }

  for (const s of targets) {
    const missing = (paired.get(s.id) ?? []).find((r) => r < round && !(published.get(s.id) ?? []).includes(r))
    if (missing !== undefined) {
      return { ok: false, status: 409, error: `Publish round ${missing} first${sections.length > 1 ? ` for ${s.name}` : ''}. Players see rounds in order.` }
    }
  }

  const fresh = targets.filter((s) => !(published.get(s.id) ?? []).includes(round))
  if (fresh.length === 0) return summary(db, tournamentId, round, sections, false)

  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19)
  await db.batch([
    ...fresh.map((s) => db.prepare(
      `INSERT INTO round_publications (tournament_id, round, section_id, published_at, published_by, version)
       VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT DO NOTHING`,
    ).bind(tournamentId, round, s.id, stamp, memberId)),
    db.prepare(
      `UPDATE tournaments SET live_state = 'live', current_round = MAX(COALESCE(current_round, 0), ?)
        WHERE id = ? AND live_state != 'finished'`,
    ).bind(round, tournamentId),
  ])
  return summary(db, tournamentId, round, sections, true, fresh.map((s) => s.id))
}

/**
 * Puts the event's current round back to the latest round still published, or the event back to not live when none is.
 * Run after anything that takes a publication away: a take-back, a deleted round, a board paired again.
 */
export async function followPublishedRounds(db: D1Database, tournamentId: string): Promise<void> {
  const left = await db.prepare('SELECT MAX(round) AS latest FROM round_publications WHERE tournament_id = ?')
    .bind(tournamentId).first<{ latest: number | null }>()
  if (left?.latest == null) {
    await db.prepare(`UPDATE tournaments SET live_state = 'idle', current_round = NULL WHERE id = ? AND live_state = 'live'`)
      .bind(tournamentId).run()
  } else {
    await db.prepare(`UPDATE tournaments SET current_round = ? WHERE id = ? AND live_state = 'live'`)
      .bind(left.latest, tournamentId).run()
  }
}

export async function unpublishRoundFor(
  db: D1Database,
  ask: { tournamentId: string; round: number; sectionIds?: readonly string[] | null; force?: boolean },
): Promise<PublishOutcome> {
  const { tournamentId, round } = ask
  const ready = await prepare(db, tournamentId, round, ask.sectionIds ?? null)
  if ('error' in ready) return ready.error
  const { event, sections } = ready
  if (event.live_state === 'finished') return { ok: false, status: 409, error: 'This event is finished, so its rounds stay public.' }

  const published = await publishedRounds(db, tournamentId)
  const chosen = ask.sectionIds && ask.sectionIds.length > 0 ? new Set(ask.sectionIds) : null
  const targets = sections.filter((s) => (chosen ? chosen.has(s.id) : true) && (published.get(s.id) ?? []).includes(round))
  if (targets.length === 0) return summary(db, tournamentId, round, sections, false)

  for (const s of targets) {
    const later = (published.get(s.id) ?? []).find((r) => r > round)
    if (later !== undefined) {
      return { ok: false, status: 409, error: `Round ${later} is published. Take back the latest round first.` }
    }
  }

  if (ask.force !== true) {
    const marks = targets.map(() => '?').join(',')
    const entered = await db.prepare(
      `SELECT COUNT(*) AS n FROM tournament_games
        WHERE tournament_id = ? AND round = ? AND section_id IN (${marks}) AND result NOT IN ('pending', 'bye')`,
    ).bind(tournamentId, round, ...targets.map((s) => s.id)).first<{ n: number }>()
    if ((entered?.n ?? 0) > 0) {
      return { ok: false, status: 409, error: `Round ${round} has ${entered!.n} result${entered!.n === 1 ? '' : 's'} entered. Taking it back hides them from players. Confirm to take it back anyway.` }
    }
  }

  await db.batch(targets.map((s) => db.prepare(
    'DELETE FROM round_publications WHERE tournament_id = ? AND round = ? AND section_id = ?',
  ).bind(tournamentId, round, s.id)))

  await followPublishedRounds(db, tournamentId)
  return summary(db, tournamentId, round, sections, true)
}
