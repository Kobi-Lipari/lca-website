// The TD console's rules on their own (WS08): the next step, the stage rail's
// words, the check-in counts and search, what a card code names, and the
// checks before the rating report. Every name and ID is made up.
import { describe, expect, it } from 'vitest'
import type { ApiManageRosterPlayer, ApiRatingReport, ApiTournamentGame } from '@/lib/api'
import {
  checkInCounts, findByCode, finishQuestion, lastPairedRound, nextStep, ratingChecks, roundCount, searchRoster, stages, startingStage,
  type ConsoleEvent,
} from '@/areas/workspace/consoleState'

const player = (n: number, over: Partial<ApiManageRosterPlayer> = {}): ApiManageRosterPlayer => ({
  registration_id: `r${n}`, member_id: `m${n}`, section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null,
  checked_in_at: null, full_name: `Player ${n}`, uscf_id: `3000000${n}`, uscf_rating: 1000, ...over,
})
const game = (round: number, board: number, result = 'pending', over: Partial<ApiTournamentGame> = {}) => ({
  id: `g${round}-${board}`, tournament_id: 't', round, board, section: 'Open', white_member_id: 'a', black_member_id: 'b', result, ...over,
}) as ApiTournamentGame
const event = (over: Partial<ConsoleEvent> = {}): ConsoleEvent => ({
  rounds: 3, sections: ['Open'], roster: [player(1), player(2)], games: [], status: 'active', ...over,
})

describe('the next step', () => {
  it('is to pair round 1 before anything is paired, counting who is here', () => {
    const next = nextStep(event({ roster: [player(1, { checked_in_at: '2026-10-24T14:00:00Z' }), player(2)] }))
    expect(next).toMatchObject({ key: 'checkin', action: 'Pair round 1', detail: '1 of 2 here' })
  })
  it('is to confirm the round while a result is missing, naming how many are left', () => {
    const next = nextStep(event({ games: [game(1, 1, '1-0'), game(1, 2), game(1, 3)] }))
    expect(next).toMatchObject({ key: 'results', round: 1, detail: '2 left', action: 'Confirm round 1 results' })
  })
  it('is to pair the next round once every result is in', () => {
    expect(nextStep(event({ games: [game(1, 1, '1-0')] }))).toMatchObject({ key: 'pair', round: 2 })
  })
  it('is the close-out after the last round, and done once the event is completed', () => {
    expect(nextStep(event({ rounds: 1, games: [game(1, 1, '0-1')] })).key).toBe('closeout')
    expect(nextStep(event({ status: 'completed' })).key).toBe('done')
  })
  it('does not count a bye as a result still to enter', () => {
    const bye = game(1, 2, 'pending', { black_member_id: null })
    expect(roundCount([game(1, 1, '1-0'), bye], 1)).toEqual({ round: 1, boards: 1, entered: 1, left: 0 })
  })
})

describe('the question before finishing', () => {
  it('names a section with players whose rounds are not all paired, and no empty section', () => {
    const roster = [player(1), player(2, { section: 'Under 1200' })]
    const games = [game(1, 1, '1-0'), game(2, 1, '1-0')]
    expect(finishQuestion(['Open', 'Under 1200', 'Empty'], roster, games, 2))
      .toBe('Not every round has been played: Under 1200 has 0 of 2 rounds paired. Finish this event anyway? The public page will show these as final standings.')
    expect(finishQuestion(['Open'], roster, games, 2)).toBe('Finish this event? The public page will show final standings.')
  })
})

describe('the stage rail', () => {
  it('lists check-in, every round, Hall TV and close-out with their states in words', () => {
    const e = event({ games: [game(1, 1, '1-0'), game(1, 2)] })
    expect(stages(e).map((s) => `${s.label}: ${s.state}`)).toEqual([
      'Check-in: Closed', 'Round 1: 1 of 2 confirmed', 'Round 2: Not paired yet', 'Round 3: Not paired yet', 'Hall TV: Settings', 'Close-out: Rating report',
    ])
    expect(lastPairedRound(e.games)).toBe(1)
  })
  it('opens on the stage the event is at', () => {
    expect(startingStage(event())).toBe('checkin')
    expect(startingStage(event({ games: [game(1, 1)] }))).toBe('round-1')
    expect(startingStage(event({ rounds: 1, games: [game(1, 1, '1-0')] }))).toBe('closeout')
  })
})

describe('check-in', () => {
  const roster = [
    player(1, { full_name: 'Avery Fixture', checked_in_at: '2026-10-24T14:00:00Z' }),
    player(2, { full_name: 'Blake Sample', bye_rounds: [1] }),
    player(3, { full_name: 'Casey Example' }),
    player(4, { full_name: 'Devon Gone', withdrawn_at: '2026-10-20T00:00:00Z' }),
  ]
  it('counts Here, Byes, Not here yet and Withdrew', () => {
    expect(checkInCounts(roster)).toEqual({ here: 1, byes: 1, notHere: 1, withdrew: 1 })
  })
  it('searches by name in any order and by US Chess ID', () => {
    expect(searchRoster(roster, 'sample blake').map((p) => p.full_name)).toEqual(['Blake Sample'])
    expect(searchRoster(roster, '30000003').map((p) => p.full_name)).toEqual(['Casey Example'])
    expect(searchRoster(roster, '')).toHaveLength(4)
    expect(searchRoster(roster, 'nobody here')).toEqual([])
  })
  it('reads a code as a registration or a US Chess ID, and never guesses between two', () => {
    expect(findByCode(roster, 'r3')?.full_name).toBe('Casey Example')
    expect(findByCode(roster, ' 30000003 ')?.full_name).toBe('Casey Example')
    expect(findByCode(roster, '30000004')).toBeNull() // withdrawn
    expect(findByCode(roster, '123')).toBeNull()
    expect(findByCode([player(5), player(6, { uscf_id: '30000005' })], '30000005')).toBeNull()
    expect(findByCode(roster, '')).toBeNull()
  })
})

describe('the checks before the rating report', () => {
  const report = (over: Partial<ApiRatingReport> = {}) => ({
    tournament: { name: 'x', startDate: '', endDate: '', location: '', rounds: 1 },
    upload: { settings: null, suggested: { chiefTdId: '30000009', chiefTdName: 'A', assistantTdId: '', city: 'Baton Rouge', state: 'LA', zip: '70801', otherTdIds: '' } },
    sections: [], validationErrors: [], ...over,
  }) as ApiRatingReport

  it('passes when every result is in, IDs are on file and the details are filled in', () => {
    const checks = ratingChecks(event({ games: [game(1, 1, '1-0')] }), report(), '2026-10-24')
    expect(checks.map((c) => `${c.key}:${c.passed}`)).toEqual(['results:true', 'ids:true', 'memberships:true', 'details:true', 'report:true'])
  })
  it('names what to fix', () => {
    const e = event({ games: [game(1, 1), game(1, 2, '1-0')], roster: [player(1, { uscf_id: null, full_name: 'Avery Fixture' }), player(2, { uscf_expiration: '2026-01-01' })] })
    const checks = ratingChecks(e, report({ upload: { settings: null, suggested: { chiefTdId: '', chiefTdName: '', assistantTdId: '', city: '', state: 'LA', zip: '', otherTdIds: '' } }, validationErrors: ['Fix this.'] }), '2026-10-24')
    const by = Object.fromEntries(checks.map((c) => [c.key, c]))
    expect(by.results.fix).toBe('1 result is still to enter.')
    expect(by.ids.fix).toContain('Avery Fixture')
    expect(by.memberships.fix).toContain('Player 2')
    expect(by.details.fix).toBe("Fill in the Chief TD's US Chess ID, the city, the ZIP code.")
    expect(by.report.fix).toBe('Fix this.')
    expect(checks.every((c) => !c.passed)).toBe(true)
  })
  it('fails the results check before any round is paired', () => {
    expect(ratingChecks(event(), null, '2026-10-24')[0]).toMatchObject({ passed: false, fix: 'No round has been paired.' })
  })
})
