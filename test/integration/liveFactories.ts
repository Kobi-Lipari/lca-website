// test/integration/liveFactories.ts
// Rows for the live endpoint tests: an event being played with its sections
// published, players entered, games and results. Every name is made up.
import { env } from 'cloudflare:test'
import { seedMember, seedRegistration, seedTournament, type SeedTournamentOptions } from './factories'

export interface LiveSeed {
  tournamentId: string
  sectionId: string
  players: string[]
}

export async function sectionIdOf(tournamentId: string, name = 'Open'): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? AND name = ? AND archived_at IS NULL')
    .bind(tournamentId, name).first<{ id: string }>()
  if (!row) throw new Error(`no section ${name}`)
  return row.id
}

/** An event with four entered players in Open. Not live and nothing published until asked. */
export async function seedPlayedEvent(opts: SeedTournamentOptions & { live?: boolean; currentRound?: number | null } = {}): Promise<LiveSeed> {
  const { live, currentRound, ...rest } = opts
  const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 25 }], rounds: 3, ...rest })
  if (live) {
    await env.DB.prepare(`UPDATE tournaments SET live_state = 'live', current_round = ? WHERE id = ?`).bind(currentRound ?? 1, tournamentId).run()
  }
  const players: string[] = []
  for (const [i, name] of ['Avery Sample', 'Blake Sample', 'Casey Sample', 'Drew Sample'].entries()) {
    const id = await seedMember({ fullName: name, uscfRating: 1800 - i * 100 })
    await seedRegistration({ tournamentId, memberId: id, section: 'Open' })
    players.push(id)
  }
  return { tournamentId, sectionId: await sectionIdOf(tournamentId), players }
}

export async function seedGame(
  seed: LiveSeed,
  game: { round: number; board: number; white: string | null; black: string | null; result?: string },
): Promise<string> {
  const id = `g-${seed.tournamentId}-${game.round}-${game.board}`
  await env.DB.prepare(
    `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result, section_id)
     VALUES (?, ?, ?, ?, 'Open', ?, ?, ?, ?)`,
  ).bind(id, seed.tournamentId, game.round, game.board, game.white, game.black, game.result ?? 'pending', seed.sectionId).run()
  return id
}

export async function publishRound(seed: LiveSeed, round: number, publishedAt = '2026-10-24 14:00:00'): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, ?, ?, ?)`,
  ).bind(seed.tournamentId, round, seed.sectionId, publishedAt).run()
}
