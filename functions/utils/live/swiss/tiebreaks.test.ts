import { describe, expect, it } from 'vitest'
import { computeStandings } from './tiebreaks'

// A 4-player, 3-round example worked by hand.
//   R1: A–B 1-0, C–D ½   R2: A–C 1-0, B–D 1-0   R3: A–D 0-1, B–C ½
const players = ['A', 'B', 'C', 'D'].map((id) => ({ id, name: id, rating: 1500 }))
const games = [
  { round: 1, whiteId: 'A', blackId: 'B', result: '1-0' as const },
  { round: 1, whiteId: 'C', blackId: 'D', result: '1/2-1/2' as const },
  { round: 2, whiteId: 'A', blackId: 'C', result: '1-0' as const },
  { round: 2, whiteId: 'B', blackId: 'D', result: '1-0' as const },
  { round: 3, whiteId: 'A', blackId: 'D', result: '0-1' as const },
  { round: 3, whiteId: 'B', blackId: 'C', result: '1/2-1/2' as const },
]

describe('US Chess tiebreaks', () => {
  const rows = computeStandings(players, games, 3)
  const by = Object.fromEntries(rows.map((r) => [r.id, r]))

  it('computes Modified Median, Solkoff and Cumulative', () => {
    expect(by.A).toMatchObject({ score: 2, modifiedMedian: 3, solkoff: 4, cumulative: 5 })
    expect(by.B).toMatchObject({ score: 1.5, modifiedMedian: 1.5, solkoff: 4.5, cumulative: 2.5 })
    expect(by.C).toMatchObject({ score: 1, modifiedMedian: 3, solkoff: 5, cumulative: 2 })
    expect(by.D).toMatchObject({ score: 1.5, modifiedMedian: 1.5, solkoff: 4.5, cumulative: 2.5 })
  })

  it('breaks a tie that survives every tiebreak on most Blacks', () => {
    expect(by.B.oppCumulative).toBe(by.D.oppCumulative)
    expect(rows.map((r) => r.id)).toEqual(['A', 'D', 'B', 'C'])
    expect(rows.map((r) => r.placeLabel)).toEqual(['1', '2', '3', '4'])
  })

  it('measures a plus score against the rounds played so far, not the rounds the event will have', () => {
    // Two rounds into a five-round event: A is on 2 out of 2, a plus score, so the lowest opponent is dropped.
    const sofar = computeStandings(players, games.filter((g) => g.round <= 2), 5)
    const a = sofar.find((r) => r.id === 'A')
    // A's opponents: B on 1 and C on ½.
    expect(a).toMatchObject({ score: 2, solkoff: 1.5, modifiedMedian: 1 })
  })

  it('counts the rounds a withdrawn opponent missed as draws, and keeps their running score going', () => {
    // W wins, loses, then withdraws; Z takes the bye in round 3.
    const field = ['W', 'X', 'Y', 'Z'].map((id) => ({ id, name: id, rating: 1500 }))
    const rows3 = computeStandings(field, [
      { round: 1, whiteId: 'W', blackId: 'X', result: '1-0' },
      { round: 1, whiteId: 'Y', blackId: 'Z', result: '1-0' },
      { round: 2, whiteId: 'Y', blackId: 'W', result: '1-0' },
      { round: 2, whiteId: 'X', blackId: 'Z', result: '1-0' },
      { round: 3, whiteId: 'X', blackId: 'Y', result: '1/2-1/2' },
      { round: 3, whiteId: 'Z', blackId: null, result: 'bye' },
    ], 3)
    const got = Object.fromEntries(rows3.map((r) => [r.id, r]))
    // X met W (1 + 0 + ½ for the round not played), Z (0 + 0 + ½ for the bye) and Y (2½).
    expect(got.X).toMatchObject({ score: 1.5, solkoff: 4.5 })
    expect(got.W).toMatchObject({ score: 1, cumulative: 3 })
    // Y met Z, W and X: their running scores are 0 + 0 + 0, 1 + 1 + 1 and 0 + 1 + 1½.
    expect(got.Y.oppCumulative).toBe(5.5)
  })

  it('does not count a game still being played as a round missed', () => {
    const rows2 = computeStandings(players, [
      ...games.filter((g) => g.round === 1),
      { round: 2, whiteId: 'A', blackId: 'C', result: '1-0' },
      { round: 2, whiteId: 'B', blackId: 'D', result: 'pending' },
    ], 3)
    const got = Object.fromEntries(rows2.map((r) => [r.id, r]))
    // A met B, who lost in round 1 and is still playing round 2.
    expect(got.A.solkoff).toBe(0.5)
    expect(got.B.cumulative).toBe(0)
  })

  it('counts an opponent\'s bye as a draw and shares places on a full tie', () => {
    const two = [{ id: 'X', name: 'X', rating: 1 }, { id: 'Y', name: 'Y', rating: 1 }]
    const res = computeStandings(two, [
      { round: 1, whiteId: 'X', blackId: null, result: 'bye' },
      { round: 1, whiteId: 'Y', blackId: null, result: 'bye' },
    ], 1)
    expect(res.map((r) => r.placeLabel)).toEqual(['1-2', '1-2'])
  })
})

const field = (ids: string) => [...ids].map((id) => ({ id, name: id, rating: 1500 }))
type Games = Parameters<typeof computeStandings>[1]
const byId = (rows: ReturnType<typeof computeStandings>) => Object.fromEntries(rows.map((r) => [r.id, r]))
const order = (rows: ReturnType<typeof computeStandings>) => rows.map((r) => r.id).join('')

// Five players, three rounds, one full-point bye a round. A, B, D and E all finish on 2.
const fullByes: Games = [
  { round: 1, whiteId: 'D', blackId: 'E', result: '1-0' },
  { round: 1, whiteId: 'A', blackId: 'B', result: '1-0' },
  { round: 1, whiteId: 'C', blackId: null, result: 'bye' },
  { round: 2, whiteId: 'D', blackId: 'C', result: '1-0' },
  { round: 2, whiteId: 'E', blackId: 'A', result: '1-0' },
  { round: 2, whiteId: 'B', blackId: null, result: 'bye' },
  { round: 3, whiteId: 'A', blackId: 'D', result: '1-0' },
  { round: 3, whiteId: 'B', blackId: 'C', result: '1-0' },
  { round: 3, whiteId: 'E', blackId: null, result: 'bye' },
]

describe('a player\'s own unplayed rounds', () => {
  it('count as opponents on 0 in Modified Median, so the bye is dropped and not a real opponent (34E1)', () => {
    const rows = computeStandings(field('ABCDE'), fullByes, 3)
    const got = byId(rows)
    expect(got.A).toMatchObject({ score: 2, modifiedMedian: 3.5 })
    expect(got.D).toMatchObject({ score: 2, modifiedMedian: 3.5 })
    expect(got.E).toMatchObject({ score: 2, modifiedMedian: 4, solkoff: 4 })
    expect(got.B).toMatchObject({ score: 2, modifiedMedian: 2.5, solkoff: 2.5 })
    expect(order(rows)).toBe('EADBC')
  })

  it('count the same for a forfeit either way and a round not paired, and not for a game still being played', () => {
    const base: Games = [
      { round: 1, whiteId: 'A', blackId: 'B', result: '1-0' },
      { round: 1, whiteId: 'C', blackId: 'D', result: '1-0' },
      { round: 2, whiteId: 'A', blackId: 'D', result: '1-0' },
      { round: 2, whiteId: 'B', blackId: 'C', result: '1-0' },
    ]
    const median = (third: Games) => byId(computeStandings(field('ABCDEF'), [...base, { round: 3, whiteId: 'E', blackId: 'F', result: '1-0' }, ...third], 3)).A.modifiedMedian
    // A beat B (1 so far) and D (0 so far), and is on a plus score, so one is dropped.
    // With round 3 unplayed by all three, B has 1½ and D ½, and the 0 is dropped.
    expect(median([])).toBe(2)
    expect(median([{ round: 3, whiteId: 'A', blackId: 'C', result: '1-0 F' }])).toBe(2)
    expect(median([{ round: 3, whiteId: 'A', blackId: null, result: 'bye-half' }])).toBe(2)
    expect(median([{ round: 3, whiteId: 'A', blackId: null, result: '0-0 F' }])).toBe(2)
    // A forfeit loss leaves A on 2 of 3, still a plus score.
    expect(median([{ round: 3, whiteId: 'A', blackId: 'C', result: '0-1 F' }])).toBe(2)
    // Still playing: D, a real opponent, is the lowest and is dropped.
    expect(median([{ round: 3, whiteId: 'A', blackId: 'C', result: 'pending' }])).toBe(1.5)
  })

  it('take the points given for them off Cumulative, a half for a half-point bye (34E3)', () => {
    const rows = computeStandings(field('ABCDEF'), [
      { round: 1, whiteId: 'D', blackId: 'C', result: '1-0' },
      { round: 1, whiteId: 'A', blackId: 'F', result: '1/2-1/2' },
      { round: 1, whiteId: 'B', blackId: null, result: 'bye-half' },
      { round: 1, whiteId: 'E', blackId: null, result: 'bye' },
      { round: 2, whiteId: 'E', blackId: 'D', result: '1/2-1/2' },
      { round: 2, whiteId: 'F', blackId: 'B', result: '1-0' },
      { round: 2, whiteId: 'A', blackId: 'C', result: '1-0' },
      { round: 3, whiteId: 'A', blackId: 'D', result: '1/2-1/2' },
      { round: 3, whiteId: 'E', blackId: 'B', result: '1-0' },
      { round: 3, whiteId: 'F', blackId: null, result: 'bye-half' },
      { round: 3, whiteId: 'C', blackId: null, result: 'bye' },
      { round: 4, whiteId: 'E', blackId: 'A', result: '1/2-1/2' },
      { round: 4, whiteId: 'F', blackId: 'D', result: '1-0' },
      { round: 4, whiteId: 'C', blackId: 'B', result: '1-0' },
    ], 4)
    const got = byId(rows)
    expect(got.E).toMatchObject({ score: 3, modifiedMedian: 5, solkoff: 5, cumulative: 7 })
    expect(got.F).toMatchObject({ score: 3, modifiedMedian: 5, solkoff: 5, cumulative: 6.5 })
    expect(rows.slice(0, 2).map((r) => `${r.placeLabel} ${r.id}`)).toEqual(['1 E', '2 F'])
    // A met F (6½), C (0, 0, 1, 2 less the bye's 1 = 2), D (1, 1½, 2, 2 = 6½) and E (7).
    expect(got.A.oppCumulative).toBe(22)
  })
})

describe('a playoff, paired as a round past the advertised number', () => {
  const standings = (...extra: Games) => computeStandings(field('ABCDE'), [...fullByes, ...extra], 3)
  const numbers = (rows: ReturnType<typeof computeStandings>) =>
    Object.fromEntries(rows.map(({ id, score, wins, draws, losses, modifiedMedian, solkoff, cumulative, oppCumulative, blacks }) =>
      [id, { score, wins, draws, losses, modifiedMedian, solkoff, cumulative, oppCumulative, blacks }]))

  it('changes no score and no tiebreak for anyone, and puts its winner ahead', () => {
    const before = standings()
    const after = standings({ round: 4, whiteId: 'A', blackId: 'E', result: '1-0' })
    expect(numbers(after)).toEqual(numbers(before))
    // A and E trade first and second; D, B and C keep their places.
    expect(order(before)).toBe('EADBC')
    expect(order(after)).toBe('AEDBC')
    expect(after.map((r) => r.placeLabel)).toEqual(['1', '2', '3', '4', '5'])
    expect(after.filter((r) => r.playoff).map((r) => r.id)).toEqual(['A', 'E'])
    expect(before.some((r) => r.playoff)).toBe(false)
  })

  it('leaves a player who was not in it where the tiebreaks put them', () => {
    expect(order(standings({ round: 4, whiteId: 'B', blackId: 'E', result: '1-0' }))).toBe('BADEC')
  })

  it('decides nothing while it is being played, when it is drawn, or between players not level on score', () => {
    for (const game of [
      { round: 4, whiteId: 'A', blackId: 'E', result: 'pending' },
      { round: 4, whiteId: 'A', blackId: 'E', result: '1/2-1/2' },
      { round: 4, whiteId: 'C', blackId: 'E', result: '1-0' },
      { round: 4, whiteId: 'A', blackId: null, result: 'bye' },
    ] as Games) expect(standings(game)).toEqual(standings())
  })

  it('counts a playoff over more than one round as one, and two playoffs on their own', () => {
    // A beats E, then B beats A: B, A, E.
    expect(order(standings(
      { round: 4, whiteId: 'A', blackId: 'E', result: '1-0' },
      { round: 5, whiteId: 'A', blackId: 'B', result: '0-1' },
    ))).toBe('BADEC')
    // E beats A for first, B beats D for third.
    expect(order(standings(
      { round: 4, whiteId: 'A', blackId: 'E', result: '0-1' },
      { round: 4, whiteId: 'B', blackId: 'D', result: '1-0' },
    ))).toBe('EABDC')
  })

  it('splits a shared place', () => {
    const level: Games = [{ round: 1, whiteId: 'X', blackId: null, result: 'bye' }, { round: 1, whiteId: 'Y', blackId: null, result: 'bye' }, { round: 1, whiteId: 'Z', blackId: null, result: 'bye' }]
    const label = (ids: string, games: Games) => computeStandings(field(ids), games, 1).map((r) => `${r.id} ${r.placeLabel}`)
    const playoff: Games = [{ round: 2, whiteId: 'X', blackId: 'Y', result: '0-1' }]
    expect(label('XY', level.slice(0, 2))).toEqual(['X 1-2', 'Y 1-2'])
    expect(label('XY', [...level.slice(0, 2), ...playoff])).toEqual(['Y 1', 'X 2'])
    // Z is level with both and played neither, so only X and Y are told apart.
    expect(label('XYZ', [...level, ...playoff])).toEqual(['Y 1-2', 'Z 1-3', 'X 2-3'])
  })

  it('does not turn an eight round event into one of nine', () => {
    const ids = 'ABCDEFGHIJ'
    const games: Games = []
    // A round robin table by the circle method, eight of its nine rounds.
    for (let r = 0; r < 8; r++) {
      const ring = [...Array(9).keys()].map((i) => ids[1 + ((i + r) % 9)])
      const line = [ids[0], ...ring]
      for (let b = 0; b < 5; b++) games.push({ round: r + 1, whiteId: line[b], blackId: line[9 - b], result: line[b] < line[9 - b] ? '1-0' : '0-1' })
    }
    const before = computeStandings(field(ids), games, 8)
    const [first, second] = before
    const after = computeStandings(field(ids), [...games, { round: 9, whiteId: first.id, blackId: second.id, result: '1-0' }], 8)
    expect(numbers(after)).toEqual(numbers(before))
  })
})
