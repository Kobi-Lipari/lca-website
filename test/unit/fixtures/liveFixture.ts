// A small /live answer for the live page tests: two sections, round 1 played
// and round 2 just published, one bye. Every name is made up.
import type { LiveGame, LiveResponse } from '@/areas/live/api'

const game = (id: string, round: number, board: number, section: string, white: [string, string, number] | null, black: [string, string, number] | null, result = 'pending'): LiveGame => ({
  id, round, board, section, sectionId: `sec-${section}`,
  whiteId: white?.[0] ?? null, whiteName: white?.[1] ?? null, whiteRating: white?.[2] ?? null,
  blackId: black?.[0] ?? null, blackName: black?.[1] ?? null, blackRating: black?.[2] ?? null,
  result,
})

export const LIVE_FIXTURE: LiveResponse = {
  version: 'v1',
  updatedAt: '2026-11-07T15:00:00.000Z',
  tournament: {
    id: 't1', name: 'Sample Fall Open', location: 'Kenner, LA', venue: null, date: '2026-11-07', endDate: null,
    timeControl: 'G/60', rounds: 3, status: 'active', liveState: 'live', currentRound: 2, tvLayout: 'cycle', tvShowStandings: true,
  },
  schedule: [{ round: 1, date: '2026-11-07', time: '09:00' }, { round: 2, date: '2026-11-07', time: '13:30' }],
  sections: [
    { id: 'sec-Open', name: 'Open', roomNote: 'Boards 1 to 20, main hall', players: 4 },
    { id: 'sec-U1200', name: 'U1200', roomNote: null, players: 3 },
  ],
  publications: [
    { round: 1, sectionId: 'sec-Open', publishedAt: '2026-11-07 08:30:00', version: 1 },
    { round: 2, sectionId: 'sec-Open', publishedAt: '2026-11-07 13:00:00', version: 1 },
  ],
  games: [
    game('g1', 1, 1, 'Open', ['p1', 'Avery Sample', 1800], ['p2', 'Blair Example', 1750], '1-0'),
    game('g2', 1, 2, 'Open', ['p3', 'Casey Sample', 1600], ['p4', 'Drew Example', 1500], '1/2-1/2'),
    game('g3', 2, 1, 'Open', ['p2', 'Blair Example', 1750], ['p3', 'Casey Sample', 1600]),
    game('g4', 2, 2, 'Open', ['p1', 'Avery Sample', 1800], null, 'bye'),
    game('g5', 2, 3, 'Open', ['p4', 'Drew Example', 1500], null, 'bye-half'),
    game('g6', 2, 1, 'U1200', ['p5', 'Emery Sample', 1100], ['p6', 'Finley Example', 1000]),
  ],
  standings: [],
  progress: { round: 2, confirmed: 0, total: 2 },
}
