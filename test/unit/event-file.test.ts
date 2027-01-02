// "Download my event file" (src/areas/workspace/eventFile.ts): one JSON file with the roster, pairings, results and
// what still waits in the outbox, the standings as CSV inside it; the same CSV alone; a round counts as closed when the
// last paired round has every result in; the file kept after a round is the latest only, per user.
import { describe, expect, it } from 'vitest'
import type { ApiManageRosterPlayer, ApiTournamentGame } from '@/lib/api'
import { buildEventFile, buildStandingsCsv, closedRound, eventFileName, keepEventFile, loadKeptEventFile } from '@/areas/workspace/eventFile'
import type { OutboxEntry } from '@/areas/workspace/consoleOutbox'
import { multiStore, memoryBackend, type Backend } from '@/areas/workspace/deviceStore'

const player = (n: number, name: string, section = 'Open', over: Partial<ApiManageRosterPlayer> = {}): ApiManageRosterPlayer => ({
  registration_id: `r${n}`, member_id: `m${n}`, section, payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null,
  full_name: name, uscf_id: `300${n}`, uscf_rating: 1000 + n, ...over,
})
const game = (n: number, round: number, w: number, b: number | null, result: string): ApiTournamentGame => ({
  id: `g${round}-${n}`, tournament_id: 'e1', round, board: n, section: 'Open', white_member_id: `m${w}`, black_member_id: b ? `m${b}` : null, result,
} as ApiTournamentGame)

const roster = [player(1, 'Avery, A.'), player(2, 'Blake'), player(3, 'Casey', 'Open'), player(4, 'Devon', 'U1200'), player(5, 'Gone', 'Open', { withdrawn_at: '2026-10-20T00:00:00Z' })]
const games = [game(1, 1, 1, 2, '1-0'), game(2, 1, 3, null, 'bye'), game(1, 2, 3, 1, '1/2-1/2'), game(2, 2, 2, 4, 'pending')]

describe('the standings CSV', () => {
  it('ranks active players within their section by score, ties by name, quotes names that hold commas, and leaves out the withdrawn', () => {
    const csv = buildStandingsCsv(roster, games)
    expect(csv.split('\n')).toEqual([
      'Section,Rank,Name,USCF ID,Rating,Score',
      'Open,1,"Avery, A.",3001,1001,1.5',
      'Open,2,Casey,3003,1003,1.5',
      'Open,3,Blake,3002,1002,0',
      'U1200,1,Devon,3004,1004,0',
      '',
    ])
  })
})

describe('a playoff in the standings file', () => {
  it('adds nothing to a score: it is a round past the advertised number', () => {
    const extra = [...games, game(1, 4, 1, 2, '1-0')]
    expect(buildStandingsCsv(roster, extra, 3)).toBe(buildStandingsCsv(roster, games, 3))
  })
})

describe('closing a round', () => {
  it('is the last paired round with every result in; byes need none', () => {
    expect(closedRound([])).toBe(0)
    expect(closedRound(games)).toBe(0)
    expect(closedRound(games.slice(0, 3))).toBe(2)
    expect(closedRound([game(1, 1, 1, 2, 'pending'), game(2, 1, 3, null, 'bye')])).toBe(0)
    expect(closedRound([game(2, 1, 3, null, 'bye')])).toBe(0)
  })
})

describe('the event file', () => {
  const entry: OutboxEntry = {
    key: 'k', userId: 'u1', eventId: 'e1', kind: 'result', targetId: 'g2-2', result: '0-1', expected: 'pending', label: 'Board 2', createdAt: Date.UTC(2026, 9, 24, 19, 41),
    updatedAt: 1, attempts: 2, state: 'queued', enteredBy: 'Dana',
  }
  it('holds the event, players, games and what waits, with the standings inside, and never an address', () => {
    const file = buildEventFile({ event: { id: 'e1', name: 'Fall Open', date: '2026-10-24', rounds: 3, status: 'active' }, roster, games, waiting: [entry], savedAt: new Date(Date.UTC(2026, 9, 24, 20)), reason: { round: 2 } })
    expect(file).toMatchObject({ format: 'lca-event-file', version: 1, savedAt: '2026-10-24T20:00:00.000Z', reason: 'round 2 closed', event: { name: 'Fall Open' } })
    expect(file.roster).toHaveLength(5)
    expect(file.games).toHaveLength(4)
    expect(file.waitingToUpload).toEqual([expect.objectContaining({ target: 'g2-2', result: '0-1', enteredBy: 'Dana', enteredAt: '2026-10-24T19:41:00.000Z' })])
    expect(file.standingsCsv).toMatch(/^Section,Rank,Name/)
    expect(JSON.stringify(file)).not.toMatch(/@/)
  })
  it('is named for the event and the minute', () => {
    expect(eventFileName('Fall Open: 2026!', new Date(Date.UTC(2026, 9, 24, 20, 5)))).toBe('fall-open-2026-202610242005-event-file.json')
    expect(eventFileName('Fall Open', new Date(), 'standings.csv')).toBe('fall-open-standings.csv')
  })
})

describe('the file kept on the device after a round closes', () => {
  const backend = (): Backend => ({ ...memoryBackend(), persistent: true })
  it('keeps the latest, for the user who made it', async () => {
    const store = multiStore([backend()])
    expect(await keepEventFile('u1', 'e1', 1, 'one', new Date(0), store)).toBe(true)
    expect(await keepEventFile('u1', 'e1', 2, 'two', new Date(5000), store)).toBe(true)
    expect(await loadKeptEventFile('u1', 'e1', store)).toEqual({ round: 2, savedAt: '1970-01-01T00:00:05.000Z', text: 'two' })
    expect(await loadKeptEventFile('u2', 'e1', store)).toBeNull()
  })
})
