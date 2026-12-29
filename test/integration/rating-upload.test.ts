// test/integration/rating-upload.test.ts
// The details for the US Chess upload files are saved on the event and
// come back with the rating report, with sensible suggestions before that.
// The report's checks for the 2C upload: what stops it (validationErrors)
// and what only needs a look (warnings); the result entry that refuses a
// bye on a board of two and a played result on a board of one; and the
// walk-in that refuses a USCF ID that is not 8 digits. Every name, ID and
// event here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { contracts } from '../../domain/contracts'
import { expectContract, invoke, resetHarness } from './harness'
import { seedAdmin, seedClub, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'

import { onRequestGet as reportGet } from '../../functions/api/admin/tournaments/[id]/rating-report'
import { onRequestPatch as tournamentPatch } from '../../functions/api/admin/tournaments/[id]'
import { onRequestPatch as resultPatch } from '../../functions/api/admin/tournaments/[id]/games/[gameId]'
import { onRequestPost as walkInPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'

beforeEach(resetHarness)

const contract = contracts['admin/tournaments/[id]/rating-report'].GET

let gameSeq = 0
/** One game row; black null makes a board with one player. */
async function game(tournamentId: string, round: number, board: number, section: string, white: string, black: string | null, result: string) {
  const id = `game-${++gameSeq}-${tournamentId}`
  await env.DB.prepare(
    `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, tournamentId, round, board, section, white, black, result).run()
  return id
}

/** A rated event on Mon, Nov 2, 2026, with two players entered in Open. */
async function ratedEvent(opts: { sections?: Array<Record<string, unknown>> } = {}) {
  const admin = await seedAdmin()
  const tournamentId = await seedTournament({
    isRated: true, rounds: 2, date: '2026-11-02',
    sections: (opts.sections ?? [{ name: 'Open', entryFee: 20 }, { name: 'U1200', entryFee: 10 }]) as never,
  })
  const one = await seedMember({ fullName: 'Player One', uscfId: '10000001', uscfRating: 1600 })
  const two = await seedMember({ fullName: 'Player Two', uscfId: '10000002', uscfRating: 1500 })
  await seedRegistration({ tournamentId, memberId: one, section: 'Open' })
  await seedRegistration({ tournamentId, memberId: two, section: 'Open' })
  return { admin, tournamentId, one, two }
}

async function report(admin: string, tournamentId: string) {
  const res = await invoke(reportGet, { as: admin, params: { id: tournamentId } })
  expect(res.status).toBe(200)
  return expectContract(res, contract.response)
}

/** The answer without the contract, for a date the contract would refuse. */
async function rawReport(admin: string, tournamentId: string) {
  const res = await invoke(reportGet, { as: admin, params: { id: tournamentId } })
  expect(res.status).toBe(200)
  return res.json<{ validationErrors: string[]; warnings: string[] }>()
}

describe('US Chess upload details', () => {
  it('suggests the chief TD and place, then keeps what the director saves', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ isRated: true })
    await env.DB.prepare(`UPDATE tournaments SET location = 'Kenner, LA', venue = '1 Main St, Kenner, LA 70065' WHERE id = ?`).bind(tournamentId).run()
    const td = await seedMember({ uscfId: '87654321', fullName: 'Sample Director' })
    await seedTournamentDirector(tournamentId, td)

    const first = await (await invoke(reportGet, { as: admin, params: { id: tournamentId } }))
      .json<{ upload: { settings: unknown; suggested: Record<string, string> } }>()
    expect(first.upload.settings).toBeNull()
    expect(first.upload.suggested).toMatchObject({ chiefTdId: '87654321', city: 'Kenner', state: 'LA', zip: '70065', otherTdIds: '' })

    const saved = { affiliateId: 'A6012345', chiefTdId: '87654321', city: 'Kenner', state: 'LA', zip: '70065' }
    expect((await invoke(tournamentPatch, { method: 'PATCH', as: admin, params: { id: tournamentId }, body: { reportSettings: saved } })).status).toBe(200)
    const second = await (await invoke(reportGet, { as: admin, params: { id: tournamentId } }))
      .json<{ upload: { settings: unknown } }>()
    expect(second.upload.settings).toEqual(saved)
  })

  it('suggests the directors after the first two as other assistant TDs, 8-digit IDs only', async () => {
    const { admin, tournamentId } = await ratedEvent()
    const directors = [
      await seedMember({ uscfId: '20000001', fullName: 'Director One' }),
      await seedMember({ uscfId: '20000002', fullName: 'Director Two' }),
      await seedMember({ uscfId: '20000003', fullName: 'Director Three' }),
      await seedMember({ uscfId: '123', fullName: 'Director Four' }),
      await seedMember({ uscfId: '20000005', fullName: 'Director Five' }),
    ]
    for (const [i, id] of directors.entries()) {
      await seedTournamentDirector(tournamentId, id)
      await env.DB.prepare(`UPDATE tournament_directors SET assigned_at = ? WHERE tournament_id = ? AND member_id = ?`)
        .bind(`2026-10-0${i + 1} 10:00:00`, tournamentId, id).run()
    }
    const body = await report(admin, tournamentId)
    expect(body.upload.suggested).toMatchObject({ chiefTdId: '20000001', assistantTdId: '20000002', otherTdIds: '20000003,20000005' })
  })

  it('gives each section its time control (its own, else the event\'s) and its grade limits', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent({
      sections: [{ name: 'Open', entryFee: 20 }, { name: 'K-5', entryFee: 10, gradeMin: 0, gradeMax: 5, rulesSet: true, timeControl: 'G/30;d5' }],
    })
    await env.DB.prepare(`UPDATE tournaments SET time_control = 'G/90;d5' WHERE id = ?`).bind(tournamentId).run()
    const three = await seedMember({ fullName: 'Player Three', uscfId: '10000003' })
    const four = await seedMember({ fullName: 'Player Four', uscfId: '10000004' })
    await seedRegistration({ tournamentId, memberId: three, section: 'K-5' })
    await seedRegistration({ tournamentId, memberId: four, section: 'K-5' })
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    await game(tournamentId, 1, 1, 'K-5', three, four, '1/2-1/2')
    const body = await report(admin, tournamentId)
    expect(body.sections.map((s) => [s.name, s.timeControl, s.gradeMin, s.gradeMax])).toEqual([
      ['Open', 'G/90;d5', null, null],
      ['K-5', 'G/30;d5', 0, 5],
    ])
    expect(body.validationErrors).toEqual([])
    expect(body.warnings).toEqual([])
  })

  it('reads the grades a section\'s name says when no rules were saved for it, as entry does', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent({ sections: [{ name: 'Open', entryFee: 20 }, { name: 'K-5', entryFee: 10 }] })
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    const kid = await seedMember({ fullName: 'Player Three', uscfId: '10000003' })
    const other = await seedMember({ fullName: 'Player Four', uscfId: '10000004' })
    await seedRegistration({ tournamentId, memberId: kid, section: 'K-5' })
    await seedRegistration({ tournamentId, memberId: other, section: 'K-5' })
    await game(tournamentId, 1, 1, 'K-5', kid, other, '1-0')

    const body = await report(admin, tournamentId)
    expect(body.sections.map((s) => [s.name, s.gradeMin, s.gradeMax])).toEqual([['Open', null, null], ['K-5', 0, 5]])
  })
})

describe('the rating report\'s checks for the upload', () => {
  it('a player\'s US Chess ID that is not 8 digits stops the upload', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await env.DB.prepare(`UPDATE members SET uscf_id = '1234567' WHERE id = ?`).bind(two).run()
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    expect((await report(admin, tournamentId)).validationErrors).toEqual([
      'Player Two (Open): the US Chess ID 1234567 is not 8 digits. Correct it before uploading.',
    ])
  })

  it('a start date that is not a real date stops the upload', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    await env.DB.prepare(`UPDATE tournaments SET date = '2026-02-30' WHERE id = ?`).bind(tournamentId).run()
    expect((await rawReport(admin, tournamentId)).validationErrors).toContain(
      "The event's start date (2026-02-30) is not a real date. Fix it on the event's details.",
    )
  })

  it('an end date before the start date stops the upload, both dates with their weekdays', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    await env.DB.prepare(`UPDATE tournaments SET end_date = '2026-11-01' WHERE id = ?`).bind(tournamentId).run()
    expect((await report(admin, tournamentId)).validationErrors).toEqual([
      "The event's end date, Sun, Nov 1, 2026, comes before its start date, Mon, Nov 2, 2026. Fix it on the event's details.",
    ])
  })

  it('no played game in any section stops the upload', async () => {
    const { admin, tournamentId, one } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, null, 'bye')
    const body = await report(admin, tournamentId)
    expect(body.sections).toEqual([])
    expect(body.validationErrors).toEqual(['No section has a played game yet, so there is nothing to report to US Chess.'])
    expect(body.warnings).toEqual(['Open has no played game, so it is left out of the report.'])
  })

  it('a section with only byes and forfeits is left out, with a warning naming it', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    const three = await seedMember({ fullName: 'Player Three', uscfId: '10000003' })
    const four = await seedMember({ fullName: 'Player Four', uscfId: '10000004' })
    await seedRegistration({ tournamentId, memberId: three, section: 'U1200' })
    await seedRegistration({ tournamentId, memberId: four, section: 'U1200' })
    await game(tournamentId, 1, 1, 'Open', one, two, '0-1')
    await game(tournamentId, 1, 1, 'U1200', three, four, '1-0 F')
    await game(tournamentId, 2, 1, 'U1200', three, null, 'bye-half')
    const body = await report(admin, tournamentId)
    expect(body.sections.map((s) => s.name)).toEqual(['Open'])
    expect(body.validationErrors).toEqual([])
    expect(body.warnings).toEqual(['U1200 has no played game, so it is left out of the report.'])
  })

  it('a bye on a board with two players stops the upload', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    await game(tournamentId, 2, 3, 'Open', one, two, 'bye-half')
    expect((await report(admin, tournamentId)).validationErrors).toEqual([
      "Round 2, board 3 (Open) has two players but is marked as a bye. Enter the game's result instead.",
    ])
  })

  it('a played result on a board with one player stops the upload', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, two, '1/2-1/2')
    await game(tournamentId, 2, 2, 'Open', two, null, '1-0')
    expect((await report(admin, tournamentId)).validationErrors).toEqual([
      'Round 2, board 2 (Open) has one player but is marked as a played game. Enter a bye instead.',
    ])
  })

  it('an event still to end gets a warning with the weekday, and does not stop the upload', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    const next = new Date(Date.now() + 400 * 86_400_000).toISOString().slice(0, 10)
    await env.DB.prepare(`UPDATE tournaments SET date = ?, end_date = ? WHERE id = ?`).bind(next, next, tournamentId).run()
    const body = await report(admin, tournamentId)
    expect(body.validationErrors).toEqual([])
    expect(body.warnings).toHaveLength(1)
    expect(body.warnings[0]).toMatch(/^The event ends on (Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d{1,2}, \d{4}\. US Chess rates it only after it ends, but a trial upload now is fine\.$/)
  })

  it('an event that has ended gets no date warning', async () => {
    const { admin, tournamentId, one, two } = await ratedEvent()
    await game(tournamentId, 1, 1, 'Open', one, two, '1-0')
    const body = await report(admin, tournamentId)
    expect(body.warnings).toEqual([])
    expect(body.validationErrors).toEqual([])
  })
})

describe('entering a result checks the board', () => {
  async function boards() {
    const { admin, tournamentId, one, two } = await ratedEvent()
    const three = await seedMember({ fullName: 'Player Three', uscfId: '10000003' })
    await seedRegistration({ tournamentId, memberId: three, section: 'Open' })
    const pair = await game(tournamentId, 1, 1, 'Open', one, two, 'pending')
    const alone = await game(tournamentId, 1, 2, 'Open', three, null, 'bye')
    return { admin, tournamentId, pair, alone }
  }
  const patch = (as: string | undefined, tournamentId: string, gameId: string, result: string) =>
    invoke(resultPatch, { method: 'PATCH', ...(as ? { as } : {}), params: { id: tournamentId, gameId }, body: { result } })
  const resultOf = async (gameId: string) =>
    (await env.DB.prepare('SELECT result FROM tournament_games WHERE id = ?').bind(gameId).first<{ result: string }>())?.result

  it('refuses a bye or half bye on a board with two players', async () => {
    const { admin, tournamentId, pair } = await boards()
    for (const result of ['bye', 'bye-half']) {
      const res = await patch(admin, tournamentId, pair, result)
      expect(res.status).toBe(400)
      expect((await res.json<{ error: string }>()).error).toBe('A bye can only go on a board with one player.')
    }
    expect(await resultOf(pair)).toBe('pending')
    expect((await patch(admin, tournamentId, pair, '1/2-1/2')).status).toBe(200)
    expect((await patch(admin, tournamentId, pair, '0-0 F')).status).toBe(200)
  })

  it('refuses a played or forfeit result on a board with one player', async () => {
    const { admin, tournamentId, alone } = await boards()
    for (const result of ['1-0', '0-1', '1/2-1/2', '1-0 F', '0-1 F', '0-0 F']) {
      const res = await patch(admin, tournamentId, alone, result)
      expect(res.status, result).toBe(400)
      expect((await res.json<{ error: string }>()).error).toBe('This board has one player, so it can only take a bye.')
    }
    expect(await resultOf(alone)).toBe('bye')
    expect((await patch(admin, tournamentId, alone, 'bye-half')).status).toBe(200)
    expect((await patch(admin, tournamentId, alone, 'pending')).status).toBe(200)
  })

  it('role safety: a plain member and another club\'s rep get 403, no sign-in is 401, and nothing changes', async () => {
    const { tournamentId, alone } = await boards()
    for (const as of [await seedMember(), await seedMember({ role: 'club_rep', clubId: await seedClub() })]) {
      expect((await patch(as, tournamentId, alone, '1-0')).status).toBe(403)
    }
    expect((await patch(undefined, tournamentId, alone, '1-0')).status).toBe(401)
    expect(await resultOf(alone)).toBe('bye')
  })
})

describe('a walk-in\'s US Chess ID', () => {
  const add = (as: string, tournamentId: string, uscfId: string) =>
    invoke(walkInPost, { method: 'POST', as, params: { id: tournamentId }, body: { fullName: 'Door Player', section: 'Open', uscfId } })

  it('is refused when it is not 8 digits, on a rated event and an unrated one', async () => {
    const admin = await seedAdmin()
    for (const isRated of [true, false]) {
      const tournamentId = await seedTournament({ isRated })
      for (const uscfId of ['1234567', '123456789', '1234567a']) {
        const res = await add(admin, tournamentId, uscfId)
        expect(res.status, uscfId).toBe(400)
        expect((await res.json<{ error: string }>()).error).toBe('A US Chess ID is 8 digits.')
      }
      const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?').bind(tournamentId).first<{ n: number }>()
      expect(count?.n).toBe(0)
      expect((await add(admin, tournamentId, isRated ? ' 12345678 ' : '87654321')).status).toBe(201)
    }
  })
})
