// functions/utils/live/liveAnswer.ts
//
// What the live pages read of one event (WS07): the pairings of the rounds a
// director has published, the results a director has entered, the standings
// worked out from those results, and a version that changes when any of it
// does. The contract is domain/contracts/live.ts.
//
// - A round shows only after a round_publications row exists for its section;
//   an event that is over shows every game it has (functions/utils/live/published.ts).
// - Standings list only players who appear in a game a visitor can see, and
//   nobody before the first round is published.
// - A game's result is whatever tournament_games.result holds, and only a
//   director or an admin ever writes that column. A player's report lives in
//   result_reports, which nothing here reads, so a report changes neither the
//   answer nor its version.
import type { LiveGame, LiveResponse, LiveStanding } from '../../../domain/contracts/live'
import { computeStandings } from '../events/tournament-manage'
import { loadSchedules } from '../events/schedulesRepo'
import { primarySchedule } from '../../../domain/events/schedules'
import { getDb } from '../../db/client'
import { isOver, isPublicGame, roundKey } from './published'

interface TournamentRead {
  id: string
  name: string
  location: string
  venue: string | null
  date: string
  end_date: string | null
  time_control: string | null
  rounds: number
  status: string
  live_state: string
  current_round: number | null
  tv_layout: string
  tv_show_standings: number
}

interface SectionRead { id: string; name: string; position: number; archived_at: string | null; room_note: string | null }
interface PublicationRead { round: number; section_id: string; published_at: string; version: number }
interface GameRead {
  id: string
  tournament_id: string
  round: number
  board: number
  section: string
  section_id: string | null
  white_member_id: string | null
  black_member_id: string | null
  result: string
  white_name: string | null
  black_name: string | null
  white_rating: number | null
  black_rating: number | null
}
interface RosterRead {
  section_id: string | null
  member_id: string
  full_name: string
  section: string
  withdrawn_at: string | null
  rating_at_entry: number | null
  uscf_rating: number | null
}

/** A short stable hash of a string (cyrb53), written in hex. */
export function hashVersion(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/** A game with two players that is played (a bye has no opponent). */
const isPlayed = (g: { whiteId: string | null; blackId: string | null }) => Boolean(g.whiteId && g.blackId)

/** Reads the whole live answer for one event, or null when the event is not there. */
export async function loadLive(d1: D1Database, tournamentId: string, nowMs: number): Promise<LiveResponse | null> {
  const t = await d1.prepare(
    `SELECT id, name, location, venue, date, end_date, time_control, rounds, status,
            live_state, current_round, tv_layout, tv_show_standings
       FROM tournaments WHERE id = ?`,
  ).bind(tournamentId).first<TournamentRead>()
  if (!t) return null

  const db = getDb(d1)
  const [sectionRes, pubRes, gameRes, rosterRes, schedules] = await Promise.all([
    d1.prepare(
      `SELECT id, name, position, archived_at, room_note FROM tournament_sections
        WHERE tournament_id = ? ORDER BY archived_at IS NOT NULL, position, rowid`,
    ).bind(tournamentId).all<SectionRead>(),
    d1.prepare(
      `SELECT round, section_id, published_at, version FROM round_publications
        WHERE tournament_id = ? ORDER BY round, section_id`,
    ).bind(tournamentId).all<PublicationRead>(),
    d1.prepare(
      `SELECT g.id, g.tournament_id, g.round, g.board, g.section, g.section_id,
              g.white_member_id, g.black_member_id, g.result,
              w.full_name AS white_name,
              COALESCE((SELECT rating_at_entry FROM registrations x
                         WHERE x.tournament_id = g.tournament_id AND x.member_id = g.white_member_id), w.uscf_rating) AS white_rating,
              b.full_name AS black_name,
              COALESCE((SELECT rating_at_entry FROM registrations x
                         WHERE x.tournament_id = g.tournament_id AND x.member_id = g.black_member_id), b.uscf_rating) AS black_rating
         FROM tournament_games g
         LEFT JOIN members w ON w.id = g.white_member_id
         LEFT JOIN members b ON b.id = g.black_member_id
        WHERE g.tournament_id = ?
        ORDER BY g.round ASC, g.board ASC`,
    ).bind(tournamentId).all<GameRead>(),
    d1.prepare(
      `SELECT r.member_id, r.section, r.section_id, r.withdrawn_at, r.rating_at_entry, m.full_name, m.uscf_rating
         FROM registrations r JOIN members m ON m.id = r.member_id
        WHERE r.tournament_id = ? AND r.waitlisted_at IS NULL
        ORDER BY m.full_name ASC`,
    ).bind(tournamentId).all<RosterRead>(),
    loadSchedules(db, tournamentId),
  ])

  const sections = sectionRes.results ?? []
  const publications = pubRes.results ?? []
  const sectionName = new Map(sections.map((s) => [s.id, s.name]))
  const published = new Set(publications.map((p) => roundKey(p.round, p.section_id)))
  // An event that is over shows every game it has, whatever publication rows it holds (a last round entered and
  // never published must not vanish from its final standings). An event under way shows a round only after its
  // director publishes it, so a draft pairing never leaks.
  const over = isOver(t)

  const games: LiveGame[] = []
  for (const g of gameRes.results ?? []) {
    if (!isPublicGame(g, published, over)) continue
    games.push({
      id: g.id,
      round: g.round,
      board: g.board,
      section: (g.section_id && sectionName.get(g.section_id)) || g.section,
      sectionId: g.section_id,
      whiteId: g.white_member_id,
      blackId: g.black_member_id,
      whiteName: g.white_name,
      blackName: g.black_name,
      whiteRating: g.white_rating,
      blackRating: g.black_rating,
      result: g.result || 'pending',
    })
  }

  // An entry names its section as text and by row; the row's name is the one the games are shown under.
  const roster = (rosterRes.results ?? []).map((r) => ({ ...r, section: (r.section_id && sectionName.get(r.section_id)) || r.section }))
  // Only players in a visible game are ranked (every entrant once the event is over), so the entry list of an
  // event whose first round is not published does not leave through the standings.
  const inGames = new Set(games.flatMap((g) => [g.whiteId, g.blackId].filter((id): id is string => id !== null)))
  const ranked = over ? roster : roster.filter((r) => inGames.has(r.member_id))
  const standings = games.length === 0 ? [] : computeStandings(
    games.map((g) => ({
      id: g.id, tournament_id: tournamentId, round: g.round, board: g.board, section: g.section,
      white_member_id: g.whiteId, black_member_id: g.blackId, result: g.result,
    })),
    ranked,
    Number(t.rounds) || undefined,
  ) as LiveStanding[]

  const publishedRounds = publications.map((p) => p.round)
  const lastPublished = publishedRounds.length ? Math.max(...publishedRounds) : null
  const currentRound = t.current_round ?? lastPublished ?? (over && games.length ? Math.max(...games.map((g) => g.round)) : null)
  const inRound = games.filter((g) => g.round === currentRound && isPlayed(g))
  const progress = {
    round: currentRound,
    confirmed: inRound.filter((g) => g.result !== 'pending').length,
    total: inRound.length,
  }

  const liveSections = sections.filter((s) => s.archived_at === null || games.some((g) => g.sectionId === s.id))
  const players = (id: string, name: string) =>
    roster.filter((r) => r.section === name && r.withdrawn_at === null).length || new Set(games.filter((g) => g.sectionId === id).flatMap((g) => [g.whiteId, g.blackId].filter(Boolean))).size

  const primary = primarySchedule(schedules)
  const schedule = (primary?.rounds ?? []).map((r) => ({ round: r.round, date: r.date ?? '', time: r.time ?? '' }))

  const body: LiveResponse = {
    version: '',
    updatedAt: new Date(nowMs).toISOString(),
    tournament: {
      id: t.id,
      name: t.name,
      location: t.location,
      venue: t.venue,
      date: t.date,
      endDate: t.end_date,
      timeControl: t.time_control,
      rounds: Number(t.rounds) || 0,
      status: t.status,
      // Completing the event is what finishes it: nothing writes 'finished' to live_state, so the pages are told here.
      liveState: over ? 'finished' : t.live_state === 'live' ? 'live' : 'idle',
      currentRound,
      tvLayout: t.tv_layout === 'all' ? 'all' : 'cycle',
      tvShowStandings: Boolean(t.tv_show_standings),
    },
    schedule,
    sections: liveSections.map((s) => ({ id: s.id, name: s.name, roomNote: s.room_note?.trim() || null, players: players(s.id, s.name) })),
    publications: publications.map((p) => ({ round: p.round, sectionId: p.section_id, publishedAt: p.published_at, version: p.version })),
    games,
    standings,
    progress,
  }
  // The version covers what a visitor can see and leaves out the build time.
  body.version = hashVersion(JSON.stringify({ ...body, updatedAt: null, version: null }))
  return body
}
