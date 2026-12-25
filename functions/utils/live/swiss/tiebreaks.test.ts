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
