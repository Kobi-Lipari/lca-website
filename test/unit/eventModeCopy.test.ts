// The one module that writes event mode's words (WS02 step 12), checked line
// by line against section 3 of the phase 0 replan: every role in every phase
// the table draws, the phone's bar and banner, the buttons, the "Players
// see:" echo, and the rules every line keeps (no shorthand, no countdown,
// weekday dates, 12-hour times, a written half). Where the table differs
// from the site's rules (a day range written "Sat, Jun 12 to Sun, Jun 13",
// no amount on the unpaid line, the echo of an entrant with nothing
// personal), the expected line says so.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { EventModePlayer } from '../../domain/contracts/eventMode'
import { EVENT_PHASES } from '../../domain/events/eventMode'
import {
  EVENT_ACTION_LABELS,
  eventDays,
  eventModeWords,
  joinNames,
  playersSeeLine,
  type EventModeFacts,
} from '../../domain/events/eventModeCopy'

const ROOT = resolve(__dirname, '../..')

/** The replan's example: the Paul Morphy Open, Sat to Sun, June 12 and 13, 2027, five rounds. */
const base: EventModeFacts = {
  tournamentId: 't1',
  name: 'Paul Morphy Open',
  href: '/tournaments/t1',
  viewer: 'player',
  phase: 'week',
  roundsTotal: 5,
  updatedAt: '2027-06-12T18:41:00-05:00',
  startDate: '2027-06-12',
  endDate: '2027-06-13',
  venue: 'Hotel Monteleone, New Orleans',
  status: 'upcoming',
  resultsComplete: false,
  players: [],
}

const player = (over: Partial<EventModePlayer> = {}): EventModePlayer => ({
  memberId: 'm1', firstName: 'Maya', section: 'Open', paid: true, ...over,
})
const kid2 = (over: Partial<EventModePlayer> = {}) => player({ memberId: 'm2', firstName: 'Theo', section: 'U1400', ...over })

const R1 = { round: 1, nextRound: 1, nextRoundStart: '2027-06-12T10:00:00-05:00' } as const
const td = (over: Partial<NonNullable<EventModeFacts['td']>> = {}) => ({
  registered: 42, unpaid: 3, waitlisted: 2, checkedIn: 31, fixits: [], ...over,
})
const words = (over: Partial<EventModeFacts>) => eventModeWords({ ...base, ...over })

describe('small helpers', () => {
  it('joins names the way a sentence does', () => {
    expect(joinNames([])).toBe('')
    expect(joinNames(['Maya'])).toBe('Maya')
    expect(joinNames(['Maya', 'Theo'])).toBe('Maya and Theo')
    expect(joinNames(['Maya', 'Theo', 'Priya'])).toBe('Maya, Theo and Priya')
  })
  it('writes a range with both weekdays and no dash', () => {
    expect(eventDays('2027-06-12', '2027-06-13')).toBe('Sat, Jun 12 to Sun, Jun 13')
    expect(eventDays('2027-06-12', null)).toBe('Sat, Jun 12')
    expect(eventDays('2027-06-12', '2027-06-12')).toBe('Sat, Jun 12')
  })
})

describe('event week (the table, row 1)', () => {
  it('a player: where they are entered, their bye and that the entry is paid', () => {
    const w = words({ phase: 'week', ...R1, players: [player({ bye: { round: 4, points: '½' } })] })
    expect(w.strip).toBe("This week · Paul Morphy Open · Sat, Jun 12 to Sun, Jun 13 · You're in the Open section · Bye: Round 4, ½ point · Entry paid")
    expect(w.primary).toEqual({ label: 'Event details', to: 'details' })
    expect(w.secondary).toEqual([{ label: 'Something wrong? Tell the TD', to: 'support' }])
    expect(w.tint).toBe('light')
    expect(w.bar).toBeUndefined()
    expect(w.banner).toBeUndefined()
  })
  it('an unpaid entry reads "Payment not finished", and a waitlisted one its place', () => {
    expect(words({ phase: 'week', players: [player({ paid: false })] }).strip)
      .toBe("This week · Paul Morphy Open · Sat, Jun 12 to Sun, Jun 13 · You're in the Open section · Payment not finished")
    expect(words({ phase: 'week', players: [player({ paid: false, waitlistPosition: 2 })] }).strip)
      .toBe("This week · Paul Morphy Open · Sat, Jun 12 to Sun, Jun 13 · You're #2 on the waitlist")
  })
  it('a one-day event shows its one day, and a full-point or no-point bye reads in words', () => {
    expect(words({ phase: 'week', endDate: null, players: [player({ bye: { round: 2, points: '1' } })] }).strip)
      .toBe("This week · Paul Morphy Open · Sat, Jun 12 · You're in the Open section · Bye: Round 2, 1 point · Entry paid")
    expect(words({ phase: 'week', players: [player({ bye: { round: 2, points: '0' } })] }).strip).toContain('Bye: Round 2, 0 points')
  })
  it('a guardian: the children, entered together, with the entry paid', () => {
    const w = words({ phase: 'week', viewer: 'guardian', players: [player(), kid2()] })
    expect(w.strip).toBe('This week · Paul Morphy Open · Sat, Jun 12 to Sun, Jun 13 · Maya and Theo are entered · Entry paid')
    expect(w.secondary).toEqual([])
  })
  it('a guardian whose child waits or has not paid is told which', () => {
    expect(words({ phase: 'week', viewer: 'guardian', players: [player(), kid2({ paid: false })] }).strip)
      .toContain('Maya and Theo are entered · Payment not finished for Theo')
    expect(words({ phase: 'week', viewer: 'guardian', players: [player(), kid2({ waitlistPosition: 1 })] }).strip)
      .toContain('Maya is entered · Theo is #1 on the waitlist · Entry paid')
  })
  it('a director: the counts and the first round, with the fix-it when round times are missing', () => {
    const w = words({ phase: 'week', viewer: 'td', ...R1, td: td() })
    expect(w.strip).toBe('This week · Paul Morphy Open · 42 registered · 3 unpaid · 2 waitlisted · Round 1 Sat, Jun 12 at 10:00 AM')
    expect(w.primary).toEqual({ label: 'TD console', to: 'console' })
    expect(w.playersSee).toBe('This week · Sat, Jun 12 to Sun, Jun 13')
    const fix = words({ phase: 'week', viewer: 'td', round: 1, nextRound: 1, td: td({ fixits: [{ code: 'round_times_missing', text: "Round times missing: players see 'time to be announced'", href: '/admin/tournaments/t1' }] }) })
    expect(fix.strip).toContain('Round 1, time to be announced')
    expect(fix.fixits).toEqual([{ text: "Round times missing: players see 'time to be announced'", action: { label: 'Add round times', to: 'fixRoundTimes' } }])
  })
  it('leaves out a count that is zero', () => {
    expect(words({ phase: 'week', viewer: 'td', td: td({ unpaid: 0, waitlisted: 0 }) }).strip).toBe('This week · Paul Morphy Open · 42 registered')
  })
  it('an admin reads the director line with the same button', () => {
    const a = words({ phase: 'week', viewer: 'admin', ...R1, td: td() })
    const d = words({ phase: 'week', viewer: 'td', ...R1, td: td() })
    expect(a.strip).toBe(d.strip)
    expect(a.primary).toEqual(d.primary)
  })
})

describe('the day before (the table, row 2)', () => {
  it('says Today after midnight on the playing day, while the phase still runs to 6:00 AM', () => {
    const night = { phase: 'dayBefore' as const, ...R1, players: [player()], updatedAt: '2027-06-12T05:14:00-05:00' }
    expect(words(night).strip.startsWith('Today · ')).toBe(true)
    expect(words({ ...night, updatedAt: '2027-06-11T23:50:00-05:00' }).strip.startsWith('Tomorrow · ')).toBe(true)
  })
  it('a player is told to check in at the desk, and where', () => {
    const w = words({ phase: 'dayBefore', ...R1, players: [player()] })
    expect(w.strip).toBe('Tomorrow · Paul Morphy Open · Check in at the desk before Round 1 at 10:00 AM · Hotel Monteleone, New Orleans')
    expect(w.primary).toEqual({ label: 'Directions & details', to: 'directions' })
    expect(w.bar).toBeUndefined()
  })
  it('a venue that is not known is left out, and a waitlisted player is told their place instead', () => {
    expect(words({ phase: 'dayBefore', ...R1, venue: null, players: [player()] }).strip).toBe('Tomorrow · Paul Morphy Open · Check in at the desk before Round 1 at 10:00 AM')
    expect(words({ phase: 'dayBefore', ...R1, players: [player({ waitlistPosition: 3 })] }).strip).toBe("Tomorrow · Paul Morphy Open · You're #3 on the waitlist")
  })
  it('a guardian: the children and the check-in', () => {
    expect(words({ phase: 'dayBefore', viewer: 'guardian', ...R1, players: [player(), kid2()] }).strip)
      .toBe('Tomorrow · Paul Morphy Open · Maya and Theo · Check in at the desk before Round 1 at 10:00 AM')
  })
  it('a director: the counts and the first round, with the echo of what players see', () => {
    const w = words({ phase: 'dayBefore', viewer: 'td', ...R1, td: td({ registered: 42, unpaid: 1, waitlisted: 0 }) })
    expect(w.strip).toBe('Tomorrow · Paul Morphy Open · 42 registered · 1 unpaid · Round 1 at 10:00 AM')
    expect(w.playersSee).toBe('Tomorrow · Check in at the desk before Round 1 at 10:00 AM · Hotel Monteleone, New Orleans')
  })
})

describe('check-in open (the table, row 3)', () => {
  it('a player not yet checked in, with the bar and the banner', () => {
    const w = words({ phase: 'checkin', ...R1, players: [player()] })
    expect(w.strip).toBe('Today · Paul Morphy Open · Check in at the desk before Round 1 at 10:00 AM · Not checked in yet')
    expect(w.bar).toEqual({ title: 'Today · Check in before Round 1 at 10:00 AM', detail: 'Not checked in yet' })
    expect(w.banner).toEqual({ title: 'Check-in is open', body: 'Check in at the TD table. Round 1 starts at 10:00 AM.', action: { label: 'Event details', to: 'details' } })
  })
  it('a player who has checked in reads the time they did', () => {
    const w = words({ phase: 'checkin', ...R1, players: [player({ checkedInAt: '2027-06-12T08:52:00-05:00' })] })
    expect(w.strip).toBe('Today · Paul Morphy Open · Check in at the desk before Round 1 at 10:00 AM · Checked in 8:52 AM')
    expect(w.bar?.detail).toBe('Checked in 8:52 AM')
  })
  it('a guardian: each child, in the strip, the bar and one sentence for each in the banner', () => {
    const w = words({ phase: 'checkin', viewer: 'guardian', ...R1, players: [player({ checkedInAt: '2027-06-12T08:52:00-05:00' }), kid2()] })
    expect(w.strip).toBe('Today · Paul Morphy Open · Maya: checked in 8:52 AM · Theo: not checked in yet')
    expect(w.bar).toEqual({ title: 'Today · Check in before Round 1 at 10:00 AM', detail: 'Theo: not checked in yet' })
    expect(w.banner?.body).toBe('Maya is checked in. Theo is not checked in yet. Round 1 starts at 10:00 AM.')
  })
  it('a director: the check-in count, a bar, no banner, and the console button until the check-in step exists', () => {
    const w = words({ phase: 'checkin', viewer: 'td', ...R1, td: td({ registered: 42, checkedIn: 31 }) })
    expect(w.strip).toBe('Check-in · 31 of 42 checked in · Round 1 at 10:00 AM')
    expect(w.bar).toEqual({ title: 'Check-in · 31 of 42 checked in', detail: '' })
    expect(w.banner).toBeUndefined()
    expect(w.primary).toEqual({ label: 'TD console', to: 'console' })
    expect(w.playersSee).toBe('Today · Check in at the desk before Round 1 at 10:00 AM')
  })
  it('a round whose time is not set reads "time to be announced"', () => {
    expect(words({ phase: 'checkin', round: 1, nextRound: 1, players: [player()] }).strip)
      .toBe('Today · Paul Morphy Open · Check in at the desk before Round 1, time to be announced · Not checked in yet')
  })
})

describe('event day, Phase 0 (the table, row 4)', () => {
  const next = { round: 1, nextRound: 2, nextRoundStart: '2027-06-12T14:30:00-05:00' } as const
  it('a player: the next round, with a light strip and a bar', () => {
    const w = words({ phase: 'eventDay', ...next, players: [player()] })
    expect(w.strip).toBe('Today · Paul Morphy Open · Round 2 at 2:30 PM')
    expect(w.tint).toBe('light')
    expect(w.bar).toEqual({ title: 'Today · Paul Morphy Open', detail: 'Round 2 at 2:30 PM' })
    expect(w.primary.to).toBe('details')
    expect(w.secondary).toEqual([{ label: 'Pairings', to: 'pairings' }])
    expect(w.banner).toBeUndefined()
  })
  it('says "Rounds are under way" when no round time is left today', () => {
    expect(words({ phase: 'eventDay', round: 1, players: [player()] }).strip).toBe('Today · Paul Morphy Open · Rounds are under way')
  })
  it('a guardian and a director', () => {
    expect(words({ phase: 'eventDay', viewer: 'guardian', ...next, players: [player(), kid2()] }).strip).toBe('Today · Paul Morphy Open · Maya and Theo · Round 2 at 2:30 PM')
    const d = words({ phase: 'eventDay', viewer: 'td', ...next, td: td({ checkedIn: 42 }) })
    expect(d.strip).toBe('Today · Paul Morphy Open · 42 checked in · Round 2 at 2:30 PM')
    expect(d.bar).toEqual({ title: 'Today · Round 2 at 2:30 PM', detail: '' })
    expect(d.playersSee).toBe('Today · Round 2 at 2:30 PM')
  })
})

describe('final standings and the week after (the table, rows 8 and 9)', () => {
  it('a player with a score: what they scored, with the Final standings button and a banner', () => {
    const w = words({ phase: 'final', status: 'completed', players: [player({ score: '3½' })] })
    expect(w.strip).toBe('Final standings posted · You scored 3½ of 5 in Open')
    expect(w.primary).toEqual({ label: 'Final standings', to: 'standings' })
    expect(w.bar).toEqual({ title: 'Final', detail: '3½ of 5' })
    expect(w.banner).toEqual({ title: 'Final standings are posted', body: 'You scored 3½ of 5 in the Open section.', action: { label: 'Final standings', to: 'standings' } })
    expect(w.tint).toBe('light')
  })
  it('a player whose score is not known is told where they played', () => {
    expect(words({ phase: 'final', resultsComplete: true, players: [player()] }).strip).toBe('Final standings posted · You played in the Open section')
  })
  it('a guardian: each child with their score', () => {
    const w = words({ phase: 'final', status: 'completed', viewer: 'guardian', players: [player({ score: '3' }), kid2({ score: '2½' })] })
    expect(w.strip).toBe('Final standings posted · Maya: 3 of 5 · Theo: 2½ of 5')
    expect(w.bar).toEqual({ title: 'Final', detail: 'Maya: 3 of 5 · Theo: 2½ of 5' })
  })
  it('a director while the event is not marked completed: the rating report, in the final state and in the week after', () => {
    const d = words({ phase: 'final', viewer: 'td', resultsComplete: true, td: td() })
    expect(d.strip).toBe('Final standings posted · Send the rating report')
    expect(d.primary).toEqual({ label: 'Rating report', to: 'ratingReport' })
    expect(d.bar).toEqual({ title: 'Final standings posted', detail: 'Send the rating report' })
    expect(d.playersSee).toBe('Final standings posted')
    const after = words({ phase: 'after', viewer: 'td', resultsComplete: true, td: td() })
    expect(after.strip).toBe('Final standings posted · Send the rating report')
  })
  it('a completed event gives its director no rating-report line, and an admin the console', () => {
    expect(words({ phase: 'final', viewer: 'td', status: 'completed', td: td() }).strip).toBe('Final standings posted')
    const a = words({ phase: 'final', viewer: 'admin', resultsComplete: true, td: td() })
    expect(a.primary).toEqual({ label: 'TD console', to: 'console' })
  })
  it('after an event that is not final, the words say results are still coming in, never final standings', () => {
    const p = words({ phase: 'after', players: [player()] })
    expect(p.strip).toBe('Paul Morphy Open · Results are still coming in')
    expect(p.strip).not.toMatch(/Final standings/)
    expect(p.playersSee).toBe('Results are still coming in')
    expect(p.primary.to).toBe('details')
    expect(words({ phase: 'after', viewer: 'guardian', players: [player(), kid2()] }).strip).toBe('Paul Morphy Open · Results are still coming in')
    expect(words({ phase: 'after', viewer: 'td', td: td() }).strip).toBe('Paul Morphy Open · Send the rating report')
    expect(words({ phase: 'after', viewer: 'admin', status: 'completed', td: td() }).strip).toBe('Final standings posted')
  })
  it('after a final event the strip still says final standings', () => {
    expect(words({ phase: 'after', status: 'completed', players: [player({ score: '4' })] }).strip).toBe('Final standings posted · You scored 4 of 5 in Open')
    expect(words({ phase: 'after', resultsComplete: true, players: [player()] }).playersSee).toBe('Final standings posted')
  })
})

describe('round states (the table, rows 5 to 7; produced once WS07 lands)', () => {
  const posted = { phase: 'roundPosted' as const, round: 3, nextRoundStart: '2027-06-12T19:00:00-05:00' }
  it('pairings posted: the board, the colour and the opponent, in live tokens, with a bar and a banner', () => {
    const w = words({ ...posted, players: [player({ board: 6, color: 'white', opponent: 'Priya Shah' })] })
    expect(w.strip).toBe('Live · Round 3 of 5 · Board 6 · White vs Priya Shah · starts 7:00 PM · Updated 6:41 PM')
    expect(w.tint).toBe('live')
    expect(w.primary).toEqual({ label: 'My board', to: 'myBoard' })
    expect(w.secondary.map((a) => a.label)).toEqual(['Pairings', 'Standings'])
    expect(w.bar).toEqual({ title: 'Round 3 · Board 6 · White', detail: 'vs Priya Shah · starts 7:00 PM' })
    expect(w.banner).toEqual({
      title: 'Round 3 pairings are posted · 6:41 PM',
      body: "You're on board 6 with White against Priya Shah. Round 3 starts at 7:00 PM.",
      action: { label: 'Open my board', to: 'myBoard' },
    })
  })
  it('a bye, and a section whose pairings are not posted', () => {
    expect(words({ ...posted, players: [player({ bye: { round: 3, points: '½' } })] }).strip).toContain('Round 3: ½ point bye')
    expect(words({ ...posted, players: [player({ section: 'U1400' })] }).strip).toContain("Round 3 pairings aren't posted yet for U1400")
  })
  it('a guardian: one phrase for each child, and a count for three or more', () => {
    const two = words({ ...posted, viewer: 'guardian', players: [player({ board: 6, color: 'white' }), kid2({ board: 14, color: 'black' })] })
    expect(two.strip).toBe('Live · Round 3 of 5 · Maya plays White on board 6 · Theo plays Black on board 14 · starts 7:00 PM')
    expect(two.primary).toEqual({ label: 'My players', to: 'myPlayers' })
    const three = words({ ...posted, viewer: 'guardian', players: [player({ board: 1 }), kid2({ board: 2 }), player({ memberId: 'm3', firstName: 'Ana', board: 3 })] })
    expect(three.strip).toContain('3 of your players are paired')
  })
  it('a director: the results in so far', () => {
    const d = words({ ...posted, viewer: 'td', td: td({ resultsIn: 0, resultsTotal: 30 }) })
    expect(d.strip).toBe('Live · Round 3 posted 6:41 PM · 0 of 30 results in')
    expect(d.primary).toEqual({ label: 'Enter results', to: 'enterResults' })
    expect(d.banner?.title).toBe('Round 3 pairings are posted · 30 boards')
    expect(words({ ...posted, viewer: 'admin', td: td({ resultsIn: 0, resultsTotal: 30 }) }).primary.to).toBe('console')
  })
  it('in progress and between rounds', () => {
    const ip = words({ phase: 'roundInProgress', round: 3, players: [player({ board: 6, color: 'white' })] })
    expect(ip.strip).toBe('Live · Round 3 in progress · Board 6, White · Updated 6:41 PM')
    expect(ip.banner).toBeUndefined()
    const dir = words({ phase: 'roundInProgress', viewer: 'td', round: 3, td: td({ resultsIn: 14, resultsTotal: 30, missingBoards: [2, 9, 14] }) })
    expect(dir.strip).toBe('Live · Round 3 · 14 of 30 results in · missing boards 2, 9, 14')
    const next = { round: 3, nextRound: 4, nextRoundStart: '2027-06-13T09:30:00-05:00' }
    const bt = words({ phase: 'between', ...next, players: [player({ result: 'won', score: '2½' })] })
    expect(bt.strip).toBe('Round 3: Won · Your score 2½ · Round 4 Sun, Jun 13 at 9:30 AM, not paired yet')
    expect(bt.tint).toBe('live')
    expect(words({ phase: 'between', viewer: 'guardian', ...next, players: [player({ result: 'won' }), kid2({ result: 'draw' })] }).strip)
      .toBe('Round 3: Maya won · Theo drew (½) · Round 4 Sun, Jun 13 at 9:30 AM')
    const tdb = words({ phase: 'between', viewer: 'td', ...next, td: td() })
    expect(tdb.strip).toBe('All Round 3 results are in · Round 4 set for Sun, Jun 13 at 9:30 AM')
    expect(tdb.primary).toEqual({ label: 'Pair Round 4', to: 'pairRound' })
    expect(tdb.banner?.body).toBe("Pair Round 4 when you're ready. It's set for Sun, Jun 13 at 9:30 AM.")
  })
})

describe('"Players see:" is the player line of an entrant with nothing personal', () => {
  const cases: Array<[string, Partial<EventModeFacts>]> = [
    ['week', { phase: 'week', ...R1 }],
    ['dayBefore', { phase: 'dayBefore', ...R1 }],
    ['checkin', { phase: 'checkin', ...R1 }],
    ['eventDay', { phase: 'eventDay', round: 1, nextRound: 2, nextRoundStart: '2027-06-12T14:30:00-05:00' }],
    ['eventDay, no round left', { phase: 'eventDay', round: 1 }],
    ['final', { phase: 'final', status: 'completed' }],
    ['after, final', { phase: 'after', resultsComplete: true }],
    ['after, not final', { phase: 'after' }],
    ['roundPosted', { phase: 'roundPosted', round: 3, nextRoundStart: '2027-06-12T19:00:00-05:00' }],
    ['roundInProgress', { phase: 'roundInProgress', round: 3 }],
  ]
  it.each(cases)('%s: the echo is the player line with no personal parts, less the event name', (_, over) => {
    const facts = { ...base, ...over, viewer: 'td' as const, td: td() }
    const own = eventModeWords({ ...facts, viewer: 'player', td: undefined, players: [] })
    const withoutName = own.parts.filter((part) => part !== base.name).join(' · ')
    expect(playersSeeLine(facts)).toBe(withoutName)
    expect(eventModeWords(facts).playersSee).toBe(withoutName)
  })
  it('never carries a director count, a person or a button', () => {
    const line = playersSeeLine({ ...base, viewer: 'td', phase: 'week', ...R1, td: td() })
    expect(line).not.toMatch(/registered|unpaid|waitlisted|checked in/)
    expect(line).not.toMatch(/TD console/)
  })
  it('the table\'s own echoes, where they agree', () => {
    expect(playersSeeLine({ ...base, phase: 'eventDay', round: 1, nextRound: 2, nextRoundStart: '2027-06-12T14:30:00-05:00' })).toBe('Today · Round 2 at 2:30 PM')
    expect(playersSeeLine({ ...base, phase: 'final', status: 'completed' })).toBe('Final standings posted')
  })
})

describe('the rules every line keeps (AC12)', () => {
  const everything: EventModeFacts[] = []
  for (const phase of EVENT_PHASES) {
    for (const viewer of ['player', 'guardian', 'td', 'admin'] as const) {
      for (const players of [[player()], [player(), kid2({ waitlistPosition: 2, paid: false })], [player({ board: 6, color: 'black', opponent: 'Priya Shah', result: 'draw', score: '2½', bye: { round: 2, points: '½' }, checkedInAt: '2027-06-12T08:52:00-05:00' })]]) {
        for (const status of ['upcoming', 'completed'] as const) {
          everything.push({
            ...base, phase, viewer, status, players: viewer === 'td' || viewer === 'admin' ? [] : players, round: 3, nextRound: 4,
            nextRoundStart: '2027-06-13T09:30:00-05:00', td: td({ resultsIn: 14, resultsTotal: 30, missingBoards: [2, 9] }),
          })
        }
      }
    }
  }
  const text = everything.flatMap((f) => {
    const w = eventModeWords(f)
    return [w.strip, w.playersSee, w.bar?.title ?? '', w.bar?.detail ?? '', w.banner?.title ?? '', w.banner?.body ?? '', w.primary.label, ...w.secondary.map((s) => s.label)]
  })

  it('covers every phase for every viewer', () => {
    expect(everything.length).toBe(EVENT_PHASES.length * 4 * 3 * 2)
    expect(text.every((t) => typeof t === 'string')).toBe(true)
  })
  it('uses no round or board shorthand', () => {
    expect(text.filter((t) => /\bR\d\b|\bBd\b|\bRd\b/.test(t))).toEqual([])
  })
  it('shows no countdown and no live-changing words', () => {
    expect(text.filter((t) => /\b(in \d+ (minutes?|hours?|days?)|starts in|countdown|\d+ min(utes)? (left|away)|just now|ago)\b/i.test(t))).toEqual([])
  })
  it('writes a half as ½, never as .5 or 1/2', () => {
    expect(text.filter((t) => /\.5\b|\b1\/2\b/.test(t))).toEqual([])
  })
  it('writes times as 12-hour and every date with its weekday', () => {
    const times = text.flatMap((t) => t.match(/\b\d{1,2}:\d{2}\b(?! ?[AP]M)/g) ?? [])
    expect(times).toEqual([])
    const dates = text.flatMap((t) => t.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g) ?? [])
    for (const d of dates) {
      expect(text.some((t) => new RegExp(`\\b(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat), ${d}\\b`).test(t))).toBe(true)
    }
    expect(text.filter((t) => /[–—]/.test(t))).toEqual([])
  })
  it('puts a light tint on every phase but the three round states', () => {
    for (const phase of EVENT_PHASES) {
      const tint = eventModeWords({ ...base, phase, players: [player()] }).tint
      expect(tint).toBe(phase === 'roundPosted' || phase === 'roundInProgress' || phase === 'between' ? 'live' : 'light')
    }
  })
  it('never shows a director count to a player or a guardian', () => {
    const forPeople = everything.filter((f) => f.viewer === 'player' || f.viewer === 'guardian')
    const lines = forPeople.map((f) => eventModeWords(f).strip)
    expect(lines.filter((t) => /\b\d+ registered|\bunpaid\b|waitlisted\b|results in\b/.test(t) && !/Payment not finished/.test(t))).toEqual([])
  })
  it('names each button once, and the banner reads "Open ..." where the strip does not', () => {
    expect(EVENT_ACTION_LABELS.console).toBe('TD console')
    expect(EVENT_ACTION_LABELS.details).toBe('Event details')
    expect(EVENT_ACTION_LABELS.directions).toBe('Directions & details')
    expect(words({ phase: 'between', viewer: 'td', round: 3, nextRound: 4, td: td() }).banner?.action?.label).toBe('Open TD console')
  })
  it('does not change with the words of the item: the same item gives the same lines', () => {
    const f = { ...base, phase: 'checkin' as const, ...R1, players: [player()] }
    expect(eventModeWords(f)).toEqual(eventModeWords({ ...f }))
  })
})

describe('the module', () => {
  it('is pure: it imports no database, DOM, clock or host time zone, and the site reaches it through src/lib', () => {
    const src = readFileSync(join(ROOT, 'domain/events/eventModeCopy.ts'), 'utf8')
    expect(src).not.toMatch(/\bDate\.now\b|\bnew Date\(|\bwindow\b|\bdocument\b|D1Database|\bfetch\(/)
    expect(readFileSync(join(ROOT, 'src/lib/eventModeCopy.ts'), 'utf8').trim()).toBe("export * from '@domain/events/eventModeCopy'")
  })
})
