// functions/utils/live/swiss/tiebreaks.ts
//
// Standings with US Chess tiebreaks (Rule 34E), in the rulebook's order:
//   1. Modified Median   2. Solkoff   3. Cumulative   4. Opponents' Cumulative
// and, when everything is still equal, 5. most games with Black.
//
// Conventions (the US Chess defaults SwissSys and WinTD also use):
// - Opponents' scores are "adjusted": their unplayed games (byes, forfeits)
//   count as draws.
// - A player's own unplayed rounds (a bye of any kind, a forfeit either way, a
//   round not paired) contribute no opponent to Solkoff. In Modified Median
//   each counts as an opponent with an adjusted score of 0, before any is
//   dropped (34E1). A game still being played is not an unplayed round.
// - Modified Median drops the lowest opponent for a plus score, the highest
//   for a minus score, both for an even score; two each way from 9 rounds.
// - Cumulative adds the running score after every round and subtracts the
//   points given for each unplayed round: 1, 1/2 or 0 (34E3).
// - A round a player has no game in (a late entry, a withdrawal, not paired)
//   is unplayed too: a draw in their adjusted score, and their running score
//   stands.
// - Plus, minus and even scores are measured against the rounds played so
//   far, so standings during the event use the same rule as the final ones.
// - A round past the advertised number is a playoff. It changes no score and no
//   tiebreak, for anyone. Its result orders only the players who played in it
//   and were level on score: they trade the places they hold among themselves,
//   and everyone else keeps theirs.

import type { GameResult, SwissGame } from './engine'

export interface StandingsPlayer {
  id: string
  name: string
  rating: number | null
}

export interface Tiebreaks {
  modifiedMedian: number
  solkoff: number
  cumulative: number
  oppCumulative: number
  blacks: number
}

export interface StandingRow extends Tiebreaks {
  id: string
  name: string
  rating: number | null
  score: number
  wins: number
  draws: number
  losses: number
  /** 1-based place; players tied on score and every tiebreak share it. */
  place: number
  /** "3" or "3-5" for a shared place. */
  placeLabel: string
  /** Set when a playoff decided this player's order against the others who played in it. */
  playoff?: true
}

const WIN = new Set<GameResult>(['1-0', '1-0 F'])
const LOSS = new Set<GameResult>(['0-1', '0-1 F'])

function points(result: GameResult, side: 'white' | 'black'): number {
  if (result === '1/2-1/2') return 0.5
  if (result === 'bye') return side === 'white' ? 1 : 0
  if (result === 'bye-half') return side === 'white' ? 0.5 : 0
  if (WIN.has(result)) return side === 'white' ? 1 : 0
  if (LOSS.has(result)) return side === 'white' ? 0 : 1
  return 0
}

const isForfeit = (r: GameResult) => r === '1-0 F' || r === '0-1 F' || r === '0-0 F'

interface Round {
  round: number
  opponent: string | null
  points: number
  played: boolean
  color: 'white' | 'black' | null
}

interface PlayoffGame { white: string; black: string; whitePoints: number; blackPoints: number }

/**
 * The players of one playoff in the order it put them, players it left level
 * together: by points in its games, then by the games among those still level.
 */
function playoffOrder(ids: string[], games: PlayoffGame[]): string[][] {
  const won = new Map(ids.map((id) => [id, 0]))
  for (const g of games) {
    if (!won.has(g.white) || !won.has(g.black)) continue
    won.set(g.white, won.get(g.white)! + g.whitePoints)
    won.set(g.black, won.get(g.black)! + g.blackPoints)
  }
  const totals = [...new Set(won.values())].sort((a, b) => b - a)
  if (totals.length <= 1) return [ids]
  return totals.flatMap((t) => playoffOrder(ids.filter((id) => won.get(id) === t), games))
}

/** Players joined by playoff games, each group one playoff. */
function playoffGroups(games: PlayoffGame[]): string[][] {
  const groups: string[][] = []
  for (const g of games) {
    const joined = groups.filter((ids) => ids.includes(g.white) || ids.includes(g.black))
    for (const ids of joined) groups.splice(groups.indexOf(ids), 1)
    groups.push([...new Set([...joined.flat(), g.white, g.black])])
  }
  return groups
}

/** `totalRounds` is the advertised number of rounds; any later round is a playoff. Without it every round counts. */
export function computeStandings(
  players: StandingsPlayer[],
  games: Array<SwissGame & { round: number }>,
  totalRounds?: number,
): StandingRow[] {
  const rounds = new Map<string, Round[]>()
  for (const p of players) rounds.set(p.id, [])

  // The latest round with a result in it, and who is still playing in which round.
  let latest = 0
  const waiting = new Set<string>()
  const playoffs: PlayoffGame[] = []
  for (const g of games) {
    if (totalRounds && g.round > totalRounds) {
      if (g.blackId && g.result !== 'pending' && rounds.has(g.whiteId) && rounds.has(g.blackId)) {
        playoffs.push({ white: g.whiteId, black: g.blackId, whitePoints: points(g.result, 'white'), blackPoints: points(g.result, 'black') })
      }
      continue
    }
    if (g.result === 'pending') {
      waiting.add(`${g.whiteId}|${g.round}`)
      if (g.blackId) waiting.add(`${g.blackId}|${g.round}`)
      continue
    }
    if (g.round > latest) latest = g.round
    const w = rounds.get(g.whiteId)
    if (!g.blackId) {
      w?.push({ round: g.round, opponent: null, points: points(g.result, 'white'), played: false, color: null })
      continue
    }
    const b = rounds.get(g.blackId)
    const played = !isForfeit(g.result)
    w?.push({ round: g.round, opponent: g.blackId, points: points(g.result, 'white'), played, color: played ? 'white' : null })
    b?.push({ round: g.round, opponent: g.whiteId, points: points(g.result, 'black'), played, color: played ? 'black' : null })
  }

  const score = new Map<string, number>()
  const adjusted = new Map<string, number>()
  const cumulative = new Map<string, number>()
  const unplayed = new Map<string, number>()
  for (const [id, list] of rounds) {
    list.sort((a, b) => a.round - b.round)
    let total = 0
    let adj = 0
    let cum = 0
    let missed = 0
    let next = 1
    // A round with no game at all (a late entry, a withdrawal, not paired) is
    // unplayed: a draw in the adjusted score, and the running score stands.
    const satOut = (upTo: number) => {
      for (; next < upTo; next++) {
        if (waiting.has(`${id}|${next}`)) continue
        adj += 0.5
        cum += total
        missed++
      }
    }
    for (const r of list) {
      satOut(r.round)
      next = Math.max(next, r.round + 1)
      total += r.points
      adj += r.played ? r.points : 0.5
      cum += total
      if (!r.played) {
        cum -= r.points
        missed++
      }
    }
    satOut(latest + 1)
    score.set(id, total)
    adjusted.set(id, adj)
    cumulative.set(id, cum)
    unplayed.set(id, missed)
  }

  const played = Math.max(totalRounds ?? 0, ...[...rounds.values()].map((l) => l.length))

  const rows: StandingRow[] = players.map((p) => {
    const list = rounds.get(p.id) ?? []
    const opps = list.filter((r) => r.opponent && r.played).map((r) => r.opponent as string)
    const oppScores = opps.map((o) => adjusted.get(o) ?? 0).sort((a, b) => a - b)
    const solkoff = oppScores.reduce((s, x) => s + x, 0)

    const own = score.get(p.id) ?? 0
    // Against the rounds played so far; the wider cut below is for an event of nine rounds or more, however far along.
    const half = latest / 2
    const cut = played >= 9 ? 2 : 1
    let trimmed = [...Array<number>(unplayed.get(p.id) ?? 0).fill(0), ...oppScores]
    if (own > half) trimmed = trimmed.slice(cut)
    else if (own < half) trimmed = trimmed.slice(0, Math.max(0, trimmed.length - cut))
    else trimmed = trimmed.slice(cut, Math.max(cut, trimmed.length - cut))
    const modifiedMedian = trimmed.reduce((s, x) => s + x, 0)

    const oppCumulative = opps.reduce((s, o) => s + (cumulative.get(o) ?? 0), 0)

    return {
      id: p.id,
      name: p.name,
      rating: p.rating,
      score: own,
      wins: list.filter((r) => r.opponent && r.points === 1).length,
      draws: list.filter((r) => r.opponent && r.points === 0.5).length,
      losses: list.filter((r) => r.opponent && r.points === 0).length,
      modifiedMedian,
      solkoff,
      cumulative: cumulative.get(p.id) ?? 0,
      oppCumulative,
      blacks: list.filter((r) => r.color === 'black').length,
      place: 0,
      placeLabel: '',
    }
  })

  const key = (r: StandingRow) => [r.score, r.modifiedMedian, r.solkoff, r.cumulative, r.oppCumulative, r.blacks]
  const byKey = (a: StandingRow, b: StandingRow) => {
    const ka = key(a)
    const kb = key(b)
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i]
    return 0
  }

  // Each player's level on score and tiebreaks, 0 for the best; equal players share one. `from` and `to` differ only
  // for players a playoff left level with each other over places of different levels.
  interface Spot { row: StandingRow; level: number; from: number; to: number; playoff: string[] | null; order: number }
  const spots = new Map<string, Spot>()
  let level = -1
  let above: StandingRow | null = null
  for (const row of [...rows].sort(byKey)) {
    if (!above || byKey(above, row) !== 0) level++
    spots.set(row.id, { row, level, from: level, to: level, playoff: null, order: 0 })
    above = row
  }

  // The players of a playoff trade the levels they hold, in the order it put them.
  const levelGames = playoffs.filter((g) => score.get(g.white) === score.get(g.black))
  for (const group of playoffGroups(levelGames)) {
    const order = playoffOrder(group, levelGames)
    const held = group.map((id) => spots.get(id)!.level).sort((a, b) => a - b)
    let next = 0
    let place = 0
    for (const together of order) {
      const levels = [...new Set(together.map((id) => spots.get(id)!.level))].sort((a, b) => a - b)
      for (const l of levels) {
        const same = together.map((id) => spots.get(id)!).filter((s) => s.level === l)
        for (const s of same) {
          s.from = held[next]
          s.to = held[next + same.length - 1]
          s.playoff = group
          s.order = place
          if (order.length > 1) s.row.playoff = true
        }
        next += same.length
        place++
      }
    }
  }

  // Shared places for players neither the tiebreaks nor a playoff separates.
  const all = [...spots.values()]
  const ahead = (a: Spot, b: Spot) => (a.playoff && a.playoff === b.playoff ? a.order < b.order : a.to < b.from)
  const last = new Map<string, number>()
  for (const s of all) {
    s.row.place = 1 + all.filter((o) => ahead(o, s)).length
    const end = all.length - all.filter((o) => ahead(s, o)).length
    s.row.placeLabel = s.row.place === end ? String(end) : `${s.row.place}-${end}`
    last.set(s.row.id, end)
  }
  return rows.sort((a, b) => a.place - b.place || last.get(a.id)! - last.get(b.id)!
    || (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name))
}
