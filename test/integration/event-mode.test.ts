// GET /api/me/event-mode (WS02 step 13): who is shown which event, when, and
// what never reaches them. The clock is held on the replan's example, the Paul
// Morphy Open, Saturday and Sunday, June 12 and 13, 2027, and moved from phase
// to phase. Role safety is the point: a guardian sees only their own
// dependents, a director of another event sees nothing, a plain member, an
// observer, an officer and an auditor get 204, a partner listing is never
// returned, a director's counts never reach a player, and an LCA admin follows
// every event run on this site. Also the ETag (304), the order and the
// pollSeconds.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lcaTimeToMs } from '../../domain/format/centralTime'
import type { EventModeResponse } from '../../domain/contracts/eventMode'
import { adminFollows } from '../../functions/utils/events/eventModeAnswer'
import { onRequestGet } from '../../functions/api/me/event-mode'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { invoke, resetHarness } from './harness'

// These cases pin the answer's own rules (who is shown what, and the rep's own events) as they run with Site settings
// unset, which the build switch leaves for every setting; Site settings has its own cases in site-settings*.test.ts.
vi.mock('../../functions/utils/siteSettingsSwitch', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../functions/utils/siteSettingsSwitch')>()), SITE_SETTINGS_ON: false }))


const ct = (wall: string) => lcaTimeToMs(wall)
const at = (wall: string) => {
  vi.setSystemTime(new Date(ct(wall)))
}

/** The database outlives a test, and admins read every event in the window, so each test starts with none. */
async function clearEvents() {
  for (const table of ['tournament_games', 'registrations', 'tournament_directors', 'tournament_schedule_rounds', 'tournament_schedules', 'tournament_sections', 'tournaments']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
}

beforeEach(async () => {
  resetHarness()
  await clearEvents()
  vi.useFakeTimers({ toFake: ['Date'] })
  at('2027-06-12 08:00')
})
afterEach(() => {
  vi.useRealTimers()
})

const ask = (as?: string, headers?: Record<string, string>) => invoke(onRequestGet, { path: '/api/me/event-mode', as, headers })
const items = async (as: string) => (await (await ask(as)).json<EventModeResponse>()).items

const SATURDAY_ROUNDS = [
  { round: 1, date: '2027-06-12', time: '10:00' },
  { round: 2, date: '2027-06-12', time: '14:30' },
  { round: 3, date: '2027-06-12', time: '19:00' },
  { round: 4, date: '2027-06-13', time: '09:30' },
  { round: 5, date: '2027-06-13', time: '14:00' },
]

/** The Paul Morphy Open: Sat to Sun, June 12 and 13, 2027, five rounds, its schedule written. */
async function morphy(over: { id?: string; schedule?: unknown[] | null; status?: 'upcoming' | 'active' | 'completed'; isVisible?: boolean } = {}): Promise<string> {
  const id = await seedTournament({ id: over.id ?? 'morphy', name: 'Paul Morphy Open', date: '2027-06-12', rounds: 5, status: over.status, isVisible: over.isVisible })
  await env.DB.prepare('UPDATE tournaments SET end_date = ?, venue = ?, location = ? WHERE id = ?')
    .bind('2027-06-13', 'Hotel Monteleone', 'New Orleans, LA', id).run()
  if (over.schedule !== null) {
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify(over.schedule ?? SATURDAY_ROUNDS), id).run()
  }
  return id
}

async function child(guardianId: string, firstName: string): Promise<string> {
  const id = await seedMember({ fullName: `${firstName} Roe` })
  await env.DB.prepare('UPDATE members SET guardian_id = ?, first_name = ?, last_name = ? WHERE id = ?').bind(guardianId, firstName, 'Roe', id).run()
  return id
}

async function named(firstName: string, over: { role?: string } = {}): Promise<string> {
  const id = await seedMember({ fullName: `${firstName} Poe`, role: over.role })
  await env.DB.prepare('UPDATE members SET first_name = ?, last_name = ? WHERE id = ?').bind(firstName, 'Poe', id).run()
  return id
}

describe('who gets an answer', () => {
  it('a signed-out request is refused', async () => {
    await morphy()
    expect((await ask()).status).toBe(401)
  })

  it('a plain member with no entry, and an observer, an officer and an auditor, get 204 and nothing is said', async () => {
    await morphy()
    for (const role of ['member', 'lca_observer', 'lca_officer', 'lca_auditor', 'club_rep', 'tournament_director']) {
      const who = await seedMember({ role })
      const res = await ask(who)
      expect(res.status, role).toBe(204)
      expect(await res.response.text()).toBe('')
      expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    }
  })

  it('an observer, an officer and an auditor with an entry of their own are shown it like any player', async () => {
    const id = await morphy()
    for (const role of ['lca_observer', 'lca_officer', 'lca_auditor']) {
      const who = await seedMember({ role })
      await seedRegistration({ tournamentId: id, memberId: who })
      expect((await items(who)).map((i) => [i.viewer, i.tournamentId]), role).toEqual([['player', id]])
    }
  })

  it('a registered player sees their own entry, its section and that it is paid, with no director counts', async () => {
    const id = await morphy()
    const maya = await named('Maya')
    const other = await named('Ivan')
    await seedRegistration({ tournamentId: id, memberId: maya, section: 'U1200', paymentStatus: 'paid', byeRounds: [4] })
    await seedRegistration({ tournamentId: id, memberId: other, section: 'Open', paymentStatus: 'pending' })
    const res = await ask(maya)
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    const body = await res.json<EventModeResponse>()
    const [item] = body.items
    expect(item).toMatchObject({
      tournamentId: id, name: 'Paul Morphy Open', href: `/tournaments/${id}`, viewer: 'player', phase: 'checkin', round: 1, roundsTotal: 5,
      nextRound: 1, nextRoundStart: '2027-06-12T10:00:00-05:00', startDate: '2027-06-12', endDate: '2027-06-13', venue: 'Hotel Monteleone, New Orleans, LA',
      status: 'upcoming', resultsComplete: false, key: `${id}:checkin:1`,
    })
    expect(item.players).toEqual([{ memberId: maya, firstName: 'Maya', section: 'U1200', paid: true, bye: { round: 4, points: '½' } }])
    expect(item.td).toBeUndefined()
    expect(item.playersSee).toBe('Today · Check in at the desk before Round 1 at 10:00 AM')
    expect(item.updatedAt).toBe('2027-06-12T08:00:00-05:00')
    // Nothing of anyone else, nor of the counts.
    const text = JSON.stringify(body)
    expect(text).not.toContain(other)
    expect(text).not.toContain('Ivan')
    expect(text).not.toMatch(/"registered"|"unpaid"|"checkedIn"|"waitlisted"/)
  })

  it('a withdrawn entry is not shown, and a waitlisted one shows its place in line', async () => {
    const id = await morphy()
    const gone = await named('Gus')
    const first = await named('Ada')
    const second = await named('Bea')
    await seedRegistration({ tournamentId: id, memberId: gone })
    await seedRegistration({ tournamentId: id, memberId: first })
    await seedRegistration({ tournamentId: id, memberId: second })
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE member_id = ?').bind('2027-06-01 00:00:00', gone).run()
    await env.DB.prepare('UPDATE registrations SET waitlisted_at = ? WHERE member_id = ?').bind('2027-06-02 10:00:00', first).run()
    await env.DB.prepare('UPDATE registrations SET waitlisted_at = ? WHERE member_id = ?').bind('2027-06-03 10:00:00', second).run()
    expect((await ask(gone)).status).toBe(204)
    expect((await items(first))[0].players[0]).toMatchObject({ waitlistPosition: 1 })
    expect((await items(second))[0].players[0]).toMatchObject({ waitlistPosition: 2 })
    expect((await items(first))[0].playersSee).toBeTruthy()
  })

  it('a withdrawn entry ahead of a waitlisted one does not take a place', async () => {
    const id = await morphy()
    const gone = await named('Gus')
    const waiting = await named('Ada')
    await seedRegistration({ tournamentId: id, memberId: gone })
    await seedRegistration({ tournamentId: id, memberId: waiting })
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ?, waitlisted_at = ? WHERE member_id = ?').bind('2027-06-01 00:00:00', '2027-06-01 09:00:00', gone).run()
    await env.DB.prepare('UPDATE registrations SET waitlisted_at = ? WHERE member_id = ?').bind('2027-06-02 10:00:00', waiting).run()
    expect((await items(waiting))[0].players[0].waitlistPosition).toBe(1)
  })

  it('reads the check-in time as Louisiana time', async () => {
    const id = await morphy()
    const maya = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: maya })
    await env.DB.prepare('UPDATE registrations SET checked_in_at = ? WHERE member_id = ?').bind('2027-06-12T13:52:00.000Z', maya).run()
    expect((await items(maya))[0].players[0].checkedInAt).toBe('2027-06-12T08:52:00-05:00')
  })
})

describe('a guardian sees their own dependents and no one else', () => {
  it('one row for each child entered, not the children of another guardian, not the guardian', async () => {
    const id = await morphy()
    const parent = await named('Pat')
    const maya = await child(parent, 'Maya')
    const theo = await child(parent, 'Theo')
    const stranger = await named('Sam')
    const strangerChild = await child(stranger, 'Zed')
    await seedRegistration({ tournamentId: id, memberId: maya, section: 'Open' })
    await seedRegistration({ tournamentId: id, memberId: theo, section: 'U1200', paymentStatus: 'pending' })
    await seedRegistration({ tournamentId: id, memberId: strangerChild })
    const [item] = await items(parent)
    expect(item.viewer).toBe('guardian')
    expect(item.players.map((p) => [p.firstName, p.section, p.paid])).toEqual([['Maya', 'Open', true], ['Theo', 'U1200', false]])
    expect(JSON.stringify(item)).not.toMatch(/Zed|Sam/)
    // The stranger's own answer holds only their child.
    expect((await items(stranger))[0].players.map((p) => p.firstName)).toEqual(['Zed'])
    // A child cannot read their guardian's rows, and a guardian with no child entered gets nothing.
    expect((await ask(await named('Nobody'))).status).toBe(204)
  })

  it('a guardian who is also entered has their own entry first, then the children', async () => {
    const id = await morphy()
    const parent = await named('Pat')
    const maya = await child(parent, 'Maya')
    await seedRegistration({ tournamentId: id, memberId: maya })
    await seedRegistration({ tournamentId: id, memberId: parent })
    const [item] = await items(parent)
    expect(item.viewer).toBe('player')
    expect(item.players.map((p) => p.firstName)).toEqual(['Pat', 'Maya'])
    expect(item.players[0].memberId).toBe(parent)
  })
})

describe('a director sees the counts of their own event and nothing of another', () => {
  it('the counts, no player rows, and the round time fix-it only when a time is missing', async () => {
    const id = await morphy()
    const td = await named('Dee', { role: 'tournament_director' })
    await seedTournamentDirector(id, td)
    const a = await named('Ada')
    const b = await named('Bea')
    const c = await named('Cy')
    const d = await named('Di')
    const gone = await named('Gus')
    await seedRegistration({ tournamentId: id, memberId: a, paymentStatus: 'paid' })
    await seedRegistration({ tournamentId: id, memberId: b, paymentStatus: 'pending' })
    await seedRegistration({ tournamentId: id, memberId: c, paymentStatus: 'pending' })
    await seedRegistration({ tournamentId: id, memberId: d })
    await seedRegistration({ tournamentId: id, memberId: gone, paymentStatus: 'pending' })
    await env.DB.prepare('UPDATE registrations SET waitlisted_at = ? WHERE member_id = ?').bind('2027-06-02 10:00:00', d).run()
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE member_id = ?').bind('2027-06-02 10:00:00', gone).run()
    await env.DB.prepare('UPDATE registrations SET checked_in_at = ? WHERE member_id = ?').bind('2027-06-12T13:00:00.000Z', a).run()
    const [item] = await items(td)
    expect(item.viewer).toBe('td')
    expect(item.players).toEqual([])
    expect(item.td).toEqual({ registered: 3, unpaid: 2, waitlisted: 1, checkedIn: 1, fixits: [] })
    expect(JSON.stringify(item)).not.toMatch(/Ada|Bea|Cy|Di|Gus/)

    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([{ round: 1, date: '2027-06-12', time: '' }]), id).run()
    const [missing] = await items(td)
    expect(missing.td?.fixits).toEqual([{ code: 'round_times_missing', text: "Round times missing: players see 'time to be announced'", href: `/admin/tournaments/${id}` }])
    expect(missing.phase).toBe('checkin')
  })

  it('a director of another event gets nothing, and a director who is also a player sees the director line', async () => {
    const id = await morphy()
    const otherEvent = await seedTournament({ id: 'elsewhere', name: 'Elsewhere Open', date: '2027-06-12' })
    const td = await named('Dee', { role: 'tournament_director' })
    await seedTournamentDirector(otherEvent, td)
    await env.DB.prepare('UPDATE tournaments SET date = ? WHERE id = ?').bind('2027-08-12', otherEvent).run()
    expect((await ask(td)).status).toBe(204)
    // Directing the event now, and also entered in it: the director's line, with no player row.
    await seedTournamentDirector(id, td)
    await seedRegistration({ tournamentId: id, memberId: td })
    const [item] = await items(td)
    expect(item.viewer).toBe('td')
    expect(item.players).toEqual([])
  })

  it('a director\'s counts never reach a player or the echo players read', async () => {
    const id = await morphy()
    const td = await named('Dee')
    await seedTournamentDirector(id, td)
    const maya = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: maya })
    const forPlayer = JSON.stringify(await items(maya))
    const forDirector = (await items(td))[0]
    expect(forPlayer).not.toContain('"td"')
    expect(forDirector.playersSee).not.toMatch(/\d+ registered|checked in|unpaid/)
  })
})

describe('an LCA admin follows every event run on this site', () => {
  it('sees a listed event and a hidden draft, as the admin, with its counts; an admin who is also a player still reads the admin line', async () => {
    const listed = await morphy()
    const hidden = await seedTournament({ id: 'hidden-draft', name: 'Hidden Draft Open', date: '2027-06-12', isVisible: false })
    const admin = await seedAdmin()
    await seedRegistration({ tournamentId: listed, memberId: admin })
    const found = await items(admin)
    expect(found.map((i) => [i.tournamentId, i.viewer]).sort()).toEqual([[hidden, 'admin'], [listed, 'admin']])
    expect(found.every((i) => i.td !== undefined && i.players.length === 0)).toBe(true)
  })

  it('a director who is an admin reads the director line for the event they direct', async () => {
    const id = await morphy()
    const admin = await seedAdmin()
    await seedTournamentDirector(id, admin)
    expect((await items(admin)).map((i) => i.viewer)).toEqual(['td'])
  })

  it('an event with no admin at all in the window gives an admin nothing', async () => {
    await seedTournament({ id: 'far', name: 'Far Open', date: '2027-09-01' })
    expect((await ask(await seedAdmin())).status).toBe(204)
  })

  it('a member-created event an admin does not direct is no admin\'s line (Q18, once WS08 adds the marker)', () => {
    expect(adminFollows({ memberCreated: false }, false)).toBe(true)
    expect(adminFollows({ memberCreated: true }, false)).toBe(false)
    expect(adminFollows({ memberCreated: true }, true)).toBe(true)
    expect(adminFollows({ memberCreated: false }, true)).toBe(true)
  })
})

describe('partner events are never returned', () => {
  it('not to a player, a guardian, a director or an admin', async () => {
    const id = await morphy()
    await env.DB.prepare('UPDATE tournaments SET registration_url = ? WHERE id = ?').bind('https://partner.example/entry', id).run()
    const player = await named('Maya')
    const parent = await named('Pat')
    const kid = await child(parent, 'Theo')
    const td = await named('Dee')
    await seedRegistration({ tournamentId: id, memberId: player })
    await seedRegistration({ tournamentId: id, memberId: kid })
    await seedTournamentDirector(id, td)
    for (const who of [player, parent, td, await seedAdmin()]) expect((await ask(who)).status).toBe(204)
    // A blank link is not a partner link.
    await env.DB.prepare("UPDATE tournaments SET registration_url = '  ' WHERE id = ?").bind(id).run()
    expect((await ask(player)).status).toBe(200)
  })
})

describe('the window', () => {
  const enter = async (date: string, endDate: string | null, status: 'upcoming' | 'active' | 'completed' = 'upcoming') => {
    const id = await seedTournament({ id: `w-${date}-${endDate ?? 'one'}`, name: 'Window Open', date, status })
    await env.DB.prepare('UPDATE tournaments SET end_date = ? WHERE id = ?').bind(endDate, id).run()
    const who = await named('Wes')
    await seedRegistration({ tournamentId: id, memberId: who })
    return who
  }

  it('opens at 6:00 AM six days before day 1', async () => {
    const who = await enter('2027-06-18', null)
    at('2027-06-12 05:59')
    expect((await ask(who)).status).toBe(204)
    at('2027-06-12 06:00')
    const [item] = await items(who)
    expect(item.phase).toBe('week')
  })

  it('closes 48 hours after the last day ends', async () => {
    const who = await enter('2027-06-05', '2027-06-06')
    at('2027-06-08 23:58')
    expect((await ask(who)).status).toBe(200)
    at('2027-06-08 23:59')
    expect((await ask(who)).status).toBe(204)
  })

  it('reads an event 8 days off, and one that ended 4 days ago, as outside it', async () => {
    const soon = await enter('2027-06-20', null)
    const old = await enter('2027-06-07', '2027-06-08')
    expect((await ask(soon)).status).toBe(204)
    expect((await ask(old)).status).toBe(204)
  })
})

describe('the phase, the key and pollSeconds follow the clock', () => {
  const steps: Array<[string, string, string, 20 | 300, number | undefined]> = [
    ['2027-06-08 12:00', 'week', 'week', 300, 1],
    ['2027-06-11 12:00', 'dayBefore', 'dayBefore', 300, 1],
    ['2027-06-12 08:00', 'checkin', 'checkin', 20, 1],
    ['2027-06-12 11:00', 'eventDay', 'eventDay', 20, 1],
    ['2027-06-13 08:00', 'checkin', 'checkin', 20, 4],
    ['2027-06-13 12:00', 'eventDay', 'eventDay', 20, 4],
  ]
  it.each(steps)('%s is %s', async (when, phase, _label, poll, round) => {
    const id = await morphy()
    const who = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: who })
    at(when)
    const body = await (await ask(who)).json<EventModeResponse>()
    expect(body.items[0].phase).toBe(phase)
    expect(body.items[0].round).toBe(round)
    expect(body.items[0].key).toBe(`${id}:${phase}:${round}`)
    expect(body.pollSeconds).toBe(poll)
  })

  it('the event day names the next round, and none once the day\'s last has started', async () => {
    const id = await morphy()
    const who = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: who })
    at('2027-06-12 11:00')
    expect((await items(who))[0]).toMatchObject({ round: 1, nextRound: 2, nextRoundStart: '2027-06-12T14:30:00-05:00' })
    at('2027-06-12 20:00')
    const late = (await items(who))[0]
    expect(late.phase).toBe('eventDay')
    expect(late.nextRound).toBeUndefined()
    expect(late.nextRoundStart).toBeUndefined()
    expect(late.playersSee).toBe('Today · Rounds are under way')
  })

  it('a completed event is final until its last day ends, then after, and the key has no round', async () => {
    const id = await morphy({ status: 'completed' })
    const who = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: who })
    at('2027-06-13 20:00')
    expect((await items(who))[0]).toMatchObject({ phase: 'final', key: `${id}:final:0`, status: 'completed', playersSee: 'Final standings posted' })
    at('2027-06-14 12:00')
    expect((await items(who))[0]).toMatchObject({ phase: 'after', key: `${id}:after:0` })
    expect((await (await ask(who)).json<EventModeResponse>()).pollSeconds).toBe(300)
  })

  it('an event not marked completed is after, and the words say results are still coming in', async () => {
    const id = await morphy()
    const who = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: who })
    at('2027-06-14 12:00')
    expect((await items(who))[0]).toMatchObject({ phase: 'after', resultsComplete: false, playersSee: 'Results are still coming in' })
  })

  it('reads the schedule rows and never the round_schedule column', async () => {
    const id = await morphy()
    const who = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: who })
    expect((await items(who))[0].nextRoundStart).toBe('2027-06-12T10:00:00-05:00')
    // The rows move, the column's text stays: the answer follows the rows.
    await env.DB.prepare("UPDATE tournament_schedule_rounds SET time = '11:15' WHERE round = 1 AND schedule_id IN (SELECT id FROM tournament_schedules WHERE tournament_id = ?)").bind(id).run()
    const column = await env.DB.prepare('SELECT round_schedule FROM tournaments WHERE id = ?').bind(id).first<{ round_schedule: string }>()
    expect(column?.round_schedule).toContain('10:00')
    expect((await items(who))[0].nextRoundStart).toBe('2027-06-12T11:15:00-05:00')
  })
})

describe('final when every section\'s last round has a result', () => {
  const play = async (id: string, section: string, round: number, result: string, board = 1) => {
    const w = await named(`W${section}${board}`)
    await env.DB.prepare('INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, result) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(`g-${id}-${section}-${round}-${board}`, id, round, board, section, w, result).run()
  }

  it('is not final while a section with entries has a pending game, or no game, in the last round', async () => {
    const id = await morphy()
    const maya = await named('Maya')
    const ivan = await named('Ivan')
    await seedRegistration({ tournamentId: id, memberId: maya, section: 'Open' })
    await seedRegistration({ tournamentId: id, memberId: ivan, section: 'U1200' })
    at('2027-06-13 17:00')
    await play(id, 'Open', 5, '1-0')
    expect((await items(maya))[0].resultsComplete).toBe(false) // U1200 has no game in round 5
    await play(id, 'U1200', 5, 'pending')
    expect((await items(maya))[0]).toMatchObject({ resultsComplete: false, phase: 'eventDay' })
    await env.DB.prepare("UPDATE tournament_games SET result = '0-1 F' WHERE section = 'U1200' AND tournament_id = ?").bind(id).run()
    expect((await items(maya))[0]).toMatchObject({ resultsComplete: true, phase: 'final', key: `${id}:final:0` })
  })

  it('leaves out a section with no entries left, and an empty event is never final', async () => {
    const id = await morphy()
    const maya = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: maya, section: 'Open' })
    at('2027-06-13 17:00')
    await play(id, 'Open', 5, '1/2-1/2')
    expect((await items(maya))[0].phase).toBe('final')
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE member_id = ?').bind('2027-06-13 00:00:00', maya).run()
    const td = await named('Dee')
    await seedTournamentDirector(id, td)
    expect((await items(td))[0]).toMatchObject({ resultsComplete: false, phase: 'eventDay' })
  })

  it('reads a game in an earlier round as no result for the last', async () => {
    const id = await morphy()
    const maya = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: maya, section: 'Open' })
    at('2027-06-13 17:00')
    await play(id, 'Open', 4, '1-0')
    expect((await items(maya))[0].resultsComplete).toBe(false)
  })
})

describe('order and the second event', () => {
  it('the event whose next round starts sooner comes first, whichever order they were entered', async () => {
    const early = await morphy({ id: 'z-early' })
    const late = await seedTournament({ id: 'a-late', name: 'Sunday Open', date: '2027-06-13', rounds: 3 })
    await env.DB.prepare('UPDATE tournaments SET round_schedule = ? WHERE id = ?').bind(JSON.stringify([{ round: 1, date: '2027-06-13', time: '09:00' }]), late).run()
    const who = await named('Maya')
    await seedRegistration({ tournamentId: late, memberId: who })
    await seedRegistration({ tournamentId: early, memberId: who })
    at('2027-06-12 09:00')
    expect((await items(who)).map((i) => i.tournamentId)).toEqual([early, late])
    // An event that is over goes last.
    at('2027-06-13 20:00')
    await env.DB.prepare("UPDATE tournaments SET status = 'completed' WHERE id = ?").bind(early).run()
    expect((await items(who)).map((i) => [i.tournamentId, i.phase])).toEqual([[late, 'eventDay'], [early, 'final']])
  })

  it('pollSeconds is 20 when either event needs it', async () => {
    const quiet = await seedTournament({ id: 'quiet', name: 'Next Week Open', date: '2027-06-17', rounds: 3 })
    const busy = await morphy()
    const who = await named('Maya')
    await seedRegistration({ tournamentId: quiet, memberId: who })
    expect((await (await ask(who)).json<EventModeResponse>()).pollSeconds).toBe(300)
    await seedRegistration({ tournamentId: busy, memberId: who })
    expect((await (await ask(who)).json<EventModeResponse>()).pollSeconds).toBe(20)
  })
})

describe('ETag', () => {
  it('answers 304 to the tag it gave, with no body, until something it shows changes', async () => {
    const id = await morphy()
    const maya = await named('Maya')
    await seedRegistration({ tournamentId: id, memberId: maya, paymentStatus: 'pending' })
    const first = await ask(maya)
    const etag = first.response.headers.get('ETag') as string
    expect(etag).toMatch(/^"[0-9a-f]{24}"$/)
    expect(first.response.headers.get('Cache-Control')).toBe('private, no-store')

    // Time passes, the clock in the answer moves, and nothing it shows has changed.
    at('2027-06-12 08:05')
    const again = await ask(maya, { 'If-None-Match': etag })
    expect(again.status).toBe(304)
    expect(await again.response.text()).toBe('')
    expect(again.response.headers.get('ETag')).toBe(etag)
    expect(again.response.headers.get('Cache-Control')).toBe('private, no-store')

    // A weak tag and a list of tags name it too; another tag does not.
    expect((await ask(maya, { 'If-None-Match': `W/${etag}` })).status).toBe(304)
    expect((await ask(maya, { 'If-None-Match': `"other", ${etag}` })).status).toBe(304)
    expect((await ask(maya, { 'If-None-Match': '*' })).status).toBe(304)
    expect((await ask(maya, { 'If-None-Match': '"other"' })).status).toBe(200)

    // The player pays: the answer changes, the old tag is no longer current, the new one is.
    await env.DB.prepare("UPDATE registrations SET payment_status = 'paid' WHERE member_id = ?").bind(maya).run()
    const changed = await ask(maya, { 'If-None-Match': etag })
    expect(changed.status).toBe(200)
    const next = changed.response.headers.get('ETag') as string
    expect(next).not.toBe(etag)
    expect((await ask(maya, { 'If-None-Match': next })).status).toBe(304)
  })

  it('changes with the phase and one person\'s tag is not another\'s', async () => {
    const id = await morphy()
    const a = await named('Ada')
    const b = await named('Bea')
    await seedRegistration({ tournamentId: id, memberId: a })
    await seedRegistration({ tournamentId: id, memberId: b })
    const tagA = (await ask(a)).response.headers.get('ETag')
    const tagB = (await ask(b)).response.headers.get('ETag')
    expect(tagA).not.toBe(tagB)
    expect((await ask(b, { 'If-None-Match': tagA as string })).status).toBe(200)
    at('2027-06-12 11:00')
    expect((await ask(a, { 'If-None-Match': tagA as string })).status).toBe(200)
  })

  it('gives a 204 no tag, and a 304 only to someone who has something', async () => {
    const res = await ask(await seedMember(), { 'If-None-Match': '*' })
    expect(res.status).toBe(204)
    expect(res.response.headers.get('ETag')).toBeNull()
  })
})
