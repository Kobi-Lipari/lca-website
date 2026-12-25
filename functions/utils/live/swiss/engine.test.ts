import { describe, expect, it } from 'vitest'
import { accelerationRecommended, acceleratedTopGroup, pairRound, type PairingSystem, type SwissGame, type SwissPlayer } from './engine'

function lcg(seed: number) {
  let s = seed
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}

const field = (n: number, rnd = lcg(1)): SwissPlayer[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, rating: Math.floor(800 + rnd() * 1400), name: `P${i}` }))

function playEvent(n: number, rounds: number, seed: number, system: PairingSystem = 'uscf') {
  const rnd = lcg(seed)
  const players = field(n, rnd)
  const games: SwissGame[] = []
  const warnings: string[] = []
  for (let r = 1; r <= rounds; r++) {
    const out = pairRound(players, games, r, { system })
    warnings.push(...out.warnings)
    const seen = new Set<string>()
    for (const p of out.pairings) {
      for (const id of [p.whiteId, p.blackId]) if (id) {
        expect(seen.has(id)).toBe(false)
        seen.add(id)
      }
      const x = rnd()
      games.push(p.blackId
        ? { whiteId: p.whiteId, blackId: p.blackId, result: x < 0.45 ? '1-0' : x < 0.6 ? '1/2-1/2' : '0-1' }
        : { whiteId: p.whiteId, blackId: null, result: 'bye' })
    }
    expect(seen.size).toBe(n)
  }
  return { games, warnings }
}

describe('round 1', () => {
  it('pairs top half against bottom half and alternates colors down the boards', () => {
    const players = [2000, 1900, 1800, 1700, 1600, 1500].map((rating, i) => ({ id: `r${rating}`, rating, name: `N${i}` }))
    const { pairings } = pairRound(players, [], 1, { firstBoardWhite: true })
    expect(pairings).toEqual([
      { board: 1, whiteId: 'r2000', blackId: 'r1700' },
      { board: 2, whiteId: 'r1600', blackId: 'r1900' },
      { board: 3, whiteId: 'r1800', blackId: 'r1500' },
    ])
  })

  it('gives the round-1 bye to the lowest-rated player', () => {
    const players = [1500, 1400, 1300].map((rating) => ({ id: `r${rating}`, rating }))
    const { pairings } = pairRound(players, [], 1)
    expect(pairings.at(-1)).toMatchObject({ whiteId: 'r1300', blackId: null })
  })

  it('gives the bye to a rated player before an unrated one (28L2), and to an unrated one only when nobody is rated', () => {
    const players = [{ id: 'a', rating: 1500 }, { id: 'b', rating: 1300 }, { id: 'new', rating: null }]
    const byeOf = (r: ReturnType<typeof pairRound>) => r.pairings.find((p) => !p.blackId)?.whiteId
    expect(byeOf(pairRound(players, [], 1))).toBe('b')
    expect(byeOf(pairRound(players, [], 1, { system: 'fide' }))).toBe('new')
    expect(byeOf(pairRound(players.map((p) => ({ ...p, rating: null })), [], 1))).toBeTruthy()
    // Later rounds: the lowest rated player of the lowest score group, still not the unrated one beside them.
    const four = [...players, { id: 'c', rating: 1400 }, { id: 'd', rating: 1200 }]
    const games: SwissGame[] = [{ whiteId: 'a', blackId: 'd', result: '1-0' }, { whiteId: 'c', blackId: 'new', result: '1-0' }, { whiteId: 'b', blackId: null, result: 'bye' }]
    expect(byeOf(pairRound(four, games, 2))).toBe('d')
  })
})

describe('later rounds', () => {
  it('handles a lone leader (the case that crashed the old engine)', () => {
    const players = field(8)
    const games: SwissGame[] = []
    for (let r = 1; r <= 3; r++) {
      const { pairings } = pairRound(players, games, r)
      // p0 wins everything; everyone else draws, so p0 is alone at the top.
      for (const p of pairings) {
        const res = p.whiteId === 'p0' ? '1-0' : p.blackId === 'p0' ? '0-1' : '1/2-1/2'
        games.push({ whiteId: p.whiteId, blackId: p.blackId, result: p.blackId ? res : 'bye' })
      }
    }
    const { pairings, warnings } = pairRound(players, games, 4)
    expect(pairings).toHaveLength(4)
    expect(warnings).toEqual([])
  })

  it('never pairs a rematch when a clean pairing exists', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { games } = playEvent(10, 5, seed)
      const met = new Set<string>()
      for (const g of games) {
        if (!g.blackId) continue
        const key = [g.whiteId, g.blackId].sort().join('|')
        expect(met.has(key)).toBe(false)
        met.add(key)
      }
    }
  })

  it('plays full events of many sizes without failing', () => {
    for (const n of [4, 5, 7, 12, 25, 60]) {
      for (let seed = 1; seed <= 5; seed++) playEvent(n, Math.min(7, n - 1), seed * 31 + n)
    }
  })

  it('pairs players on the same score together when it can', () => {
    const players = field(4)
    const games: SwissGame[] = [
      { whiteId: 'p0', blackId: 'p1', result: '1-0' },
      { whiteId: 'p2', blackId: 'p3', result: '1-0' },
    ]
    const { pairings } = pairRound(players, games, 2)
    const winners = pairings.find((p) => [p.whiteId, p.blackId].includes('p0'))
    expect([winners?.whiteId, winners?.blackId].sort()).toEqual(['p0', 'p2'])
  })

  it('gives the bye to the lowest player who has not had one', () => {
    const players = field(5)
    const games: SwissGame[] = [
      { whiteId: 'p0', blackId: 'p1', result: '1-0' },
      { whiteId: 'p2', blackId: 'p3', result: '1-0' },
      { whiteId: 'p4', blackId: null, result: 'bye' },
    ]
    const { pairings } = pairRound(players, games, 2)
    const bye = pairings.find((p) => !p.blackId)
    expect(bye?.whiteId).not.toBe('p4')
    expect(['p1', 'p3']).toContain(bye?.whiteId)
  })

  it('gives the bye to the lowest-rated player of the lowest score group even when colors would pair more neatly without them (28L2)', () => {
    const players = [2000, 1900, 1800, 1700, 1600, 1500, 1400].map((rating) => ({ id: `r${rating}`, rating }))
    // Round 1: 1700 and 1600 lost and are alone on 0; 1400 had the bye.
    // 1700 and 1500 both had Black, so pairing them costs a color clash that giving 1700 the bye would avoid.
    const games: SwissGame[] = [
      { whiteId: 'r2000', blackId: 'r1700', result: '1-0' },
      { whiteId: 'r1600', blackId: 'r1900', result: '0-1' },
      { whiteId: 'r1800', blackId: 'r1500', result: '1/2-1/2' },
      { whiteId: 'r1400', blackId: null, result: 'bye' },
    ]
    const { pairings, warnings } = pairRound(players, games, 2)
    expect(pairings.find((p) => !p.blackId)?.whiteId).toBe('r1600')
    expect(warnings).toEqual([])
  })

  it('evens out colors: a player with two Whites gets Black', () => {
    const players = field(4)
    const games: SwissGame[] = [
      { whiteId: 'p0', blackId: 'p1', result: '1-0' },
      { whiteId: 'p2', blackId: 'p3', result: '1-0' },
      { whiteId: 'p0', blackId: 'p2', result: '1-0' },
      { whiteId: 'p3', blackId: 'p1', result: '1-0' },
    ]
    const { pairings } = pairRound(players, games, 3)
    for (const p of pairings) expect(p.whiteId).not.toBe('p0')
  })

  it('gives the due color to the player further out of balance when both are owed it (29E4)', () => {
    // b has had Black twice; a had a bye and then Black. Both are on 2 and owed White, b more so,
    // though a is the higher-rated of the two.
    const players = [{ id: 'a', rating: 1900 }, { id: 'b', rating: 1500 }, { id: 'c', rating: 1800 }, { id: 'd', rating: 1700 }]
    const games: SwissGame[] = [
      { whiteId: 'c', blackId: 'b', result: '0-1' },
      { whiteId: 'a', blackId: null, result: 'bye' },
      { whiteId: 'd', blackId: null, result: 'bye-half' },
      { whiteId: 'd', blackId: 'b', result: '0-1' },
      { whiteId: 'c', blackId: 'a', result: '0-1' },
    ]
    for (const system of ['uscf', 'fide'] as const) {
      const { pairings } = pairRound(players, games, 3, { system })
      expect(pairings).toContainEqual({ board: 1, whiteId: 'b', blackId: 'a' })
    }
  })

  it('FIDE-style never gives anyone the same color three times running', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { games } = playEvent(14, 7, seed, 'fide')
      const hist = new Map<string, string[]>()
      for (const g of games) {
        if (!g.blackId) continue
        ;(hist.get(g.whiteId) ?? hist.set(g.whiteId, []).get(g.whiteId)!).push('w')
        ;(hist.get(g.blackId) ?? hist.set(g.blackId, []).get(g.blackId)!).push('b')
      }
      for (const h of hist.values()) {
        for (let i = 2; i < h.length; i++) expect(h[i] === h[i - 1] && h[i] === h[i - 2]).toBe(false)
      }
    }
  })
})

describe('accelerated pairings', () => {
  it('pairs the top half and the bottom half separately in round 1', () => {
    const players = field(16)
    const top = new Set(acceleratedTopGroup(players))
    expect(top.size).toBe(8)
    const { pairings } = pairRound(players, [], 1, { bonusPoint: top })
    expect(pairings).toHaveLength(8)
    for (const p of pairings) {
      // Both players in the same group.
      expect(top.has(p.whiteId)).toBe(top.has(p.blackId as string))
    }
  })

  it('never gives a top-group player the round-1 bye', () => {
    const players = field(11)
    const top = acceleratedTopGroup(players)
    expect(top.length % 2).toBe(0)
    const { pairings } = pairRound(players, [], 1, { bonusPoint: top })
    const bye = pairings.find((p) => !p.blackId)
    expect(top.includes(bye?.whiteId ?? '')).toBe(false)
  })

  it('keeps pairing cleanly through an accelerated event', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = lcg(seed)
      const players = field(24, rnd)
      const top = acceleratedTopGroup(players)
      const games: SwissGame[] = []
      for (let r = 1; r <= 5; r++) {
        const out = pairRound(players, games, r, { bonusPoint: r <= 2 ? top : [] })
        expect(out.warnings).toEqual([])
        for (const p of out.pairings) {
          const x = rnd()
          games.push(p.blackId
            ? { whiteId: p.whiteId, blackId: p.blackId, result: x < 0.45 ? '1-0' : x < 0.6 ? '1/2-1/2' : '0-1' }
            : { whiteId: p.whiteId, blackId: null, result: 'bye' })
        }
      }
    }
  })

  it('recommends acceleration only when the field outgrows the rounds', () => {
    expect(accelerationRecommended(40, 4)).toBe(true)
    expect(accelerationRecommended(16, 4)).toBe(false)
  })
})

describe('keeping players apart', () => {
  it('swaps neighbours in round 1 to keep a family apart', () => {
    const players = [2000, 1900, 1800, 1700].map((rating) => ({ id: `r${rating}`, rating }))
    const { pairings } = pairRound(players, [], 1, { avoid: [['r2000', 'r1800']] })
    for (const p of pairings) expect([p.whiteId, p.blackId].sort().join()).not.toBe('r1800,r2000')
    expect(pairings).toHaveLength(2)
  })

  it('avoids pairing family members when another pairing is just as good', () => {
    const players = field(8)
    const games: SwissGame[] = []
    for (const [w, b] of [['p0', 'p4'], ['p1', 'p5'], ['p2', 'p6'], ['p3', 'p7']]) games.push({ whiteId: w, blackId: b, result: '1-0' })
    const plain = pairRound(players, games, 2)
    const first = plain.pairings[0]
    const avoided = pairRound(players, games, 2, { avoid: [[first.whiteId, first.blackId as string]] })
    for (const p of avoided.pairings) {
      expect([p.whiteId, p.blackId].sort().join()).not.toBe([first.whiteId, first.blackId].sort().join())
    }
  })
})
