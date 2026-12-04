// test/integration/contracts/board-bio.test.ts
//
// A short bio on the Board page, to its contracts in domain/contracts/board.ts:
// PUT /api/admin/officer-photo (an LCA admin, for a seat holder by ?member= or a
// seat with no member linked by ?seat=) and PUT /api/board/my-seats (a seat
// holder's own, while BOARD_PHOTOS_SELF_ON is set). The bio is kept trimmed,
// an empty one is taken down, one over BOARD_BIO_MAX characters is refused in
// words and nothing is written; the Board page's seat list then shows it on
// each seat the person holds, or on the unlinked seat. Only an LCA admin may
// use the admin PUT, and only a holder of a listed seat may write their own,
// though a former holder may take theirs down. With BOARD_BIOS_ON unset both
// answer 404, and the holder's also with BOARD_PHOTOS_SELF_ON unset. Each change is in the audit log,
// without the words. Every name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { BOARD_BIO_MAX, BOARD_BIO_TOO_LONG } from '../../../domain/members/boardBio'
import { onRequestPut as minePut, BOARD_BIO_SEAT_ONLY } from '../../../functions/api/board/my-seats'
import { onRequestPut as adminPut } from '../../../functions/api/admin/officer-photo'
import { onRequestGet as seatsGet } from '../../../functions/api/board/seats'
import { seedAdmin, seedMember, seedSeat } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: true, bios: true }))
vi.mock('../../../functions/utils/boardBios', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/boardBios')>()
  return {
    ...real,
    get BOARD_BIOS_ON() {
      return flags.bios
    },
  }
})
vi.mock('../../../functions/utils/boardPhotos', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/boardPhotos')>()
  return {
    ...real,
    get BOARD_PHOTOS_SELF_ON() {
      return flags.on
    },
  }
})

const MINE = '/api/board/my-seats'
const own = (as: string | undefined, bio: unknown) => invoke(minePut, { method: 'PUT', as, path: MINE, body: { bio } })
const byAdmin = (as: string, query: string, bio: unknown) => invoke(adminPut, { method: 'PUT', as, path: `/api/admin/officer-photo?${query}`, body: { bio } })

type Seat = { id: string; bio?: string | null; holders: Array<{ member_id: string; bio?: string | null }> }
async function seatList(): Promise<Seat[]> {
  return (await (await invoke(seatsGet, {})).json<{ seats: Seat[] }>()).seats
}
const holderBio = async (seat: string, member: string) => (await seatList()).find((s) => s.id === seat)?.holders.find((h) => h.member_id === member)?.bio
const seatBio = async (seat: string) => (await seatList()).find((s) => s.id === seat)?.bio

/** The audit log's last row before each case, so a case reads only its own rows. */
let mark = 0
async function auditRows(action: string) {
  const { results } = await env.DB.prepare(
    'SELECT actor_id, action, target_member_id, target_label, detail FROM admin_audit_log WHERE action LIKE ? AND rowid > ? ORDER BY rowid',
  ).bind(action, mark).all<{ actor_id: string; action: string; target_member_id: string | null; target_label: string; detail: string | null }>()
  return results ?? []
}

async function holder() {
  const member = await seedMember({ fullName: 'Player One', email: `player.one.${Math.random().toString(36).slice(2, 8)}@example.org` })
  const seat = await seedSeat({ slug: `sample-seat-${member}`, role: 'Sample Seat' }, [member])
  return { member, seat }
}

beforeEach(async () => {
  resetHarness()
  flags.on = true
  flags.bios = true
  mark = (await env.DB.prepare('SELECT COALESCE(MAX(rowid), 0) AS n FROM admin_audit_log').first<{ n: number }>())?.n ?? 0
})

describe('PUT /api/board/my-seats, a seat holder\'s own bio, to its contract', () => {
  it('keeps the bio trimmed, shows it on the Board page, and takes it down when empty, in the member\'s name in the audit log', async () => {
    const { member, seat } = await holder()

    const res = await own(member, '  Plays the Saturday open.  ')
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['board/my-seats'].PUT.response)).toEqual({ bio: 'Plays the Saturday open.' })
    expect(await holderBio(seat, member)).toBe('Plays the Saturday open.')

    const cleared = await own(member, '   ')
    expect(await expectContract(cleared, contracts['board/my-seats'].PUT.response)).toEqual({ bio: null })
    expect(await holderBio(seat, member)).toBeNull()

    expect((await auditRows('board_bio_self_%')).map((r) => [r.actor_id, r.action, r.target_member_id, r.detail])).toEqual([
      [member, 'board_bio_self_set', member, null],
      [member, 'board_bio_self_removed', member, null],
    ])
  })

  it('refuses a bio over the limit in words and writes nothing', async () => {
    const { member, seat } = await holder()
    const res = await own(member, 'x'.repeat(BOARD_BIO_MAX + 1))
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toBe(BOARD_BIO_TOO_LONG)
    expect(await holderBio(seat, member)).toBeNull()
    expect(await auditRows('board_bio_%')).toEqual([])

    const exact = await own(member, 'x'.repeat(BOARD_BIO_MAX))
    expect(exact.status).toBe(200)
  })

  it('refuses a body with no bio string', async () => {
    const { member } = await holder()
    expect((await own(member, 42)).status).toBe(400)
  })

  it('lets only a holder of a listed seat write one, and nobody signed out', async () => {
    const other = await seedMember({ fullName: 'Player Two', email: 'player.two@example.org' })
    const refused = await own(other, 'Hello.')
    expect(refused.status).toBe(403)
    expect((await refused.json<{ error: string }>()).error).toBe(BOARD_BIO_SEAT_ONLY)
    expect((await own(undefined, 'Hello.')).status).toBe(401)
    expect(await auditRows('board_bio_%')).toEqual([])
  })

  it('lets a former holder take their own bio down, though not write one', async () => {
    const { member } = await holder()
    expect((await own(member, 'Plays on Saturdays.')).status).toBe(200)
    await env.DB.prepare("UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?").bind(member).run()
    expect((await own(member, 'Back again.')).status).toBe(403)
    const cleared = await own(member, null)
    expect(await expectContract(cleared, contracts['board/my-seats'].PUT.response)).toEqual({ bio: null })
    expect((await env.DB.prepare('SELECT board_bio FROM members WHERE id = ?').bind(member).first<{ board_bio: string | null }>())?.board_bio).toBeNull()
  })

  it('answers 404 and writes nothing while either switch is unset', async () => {
    const { member, seat } = await holder()
    flags.on = false
    expect((await own(member, 'Hello.')).status).toBe(404)
    flags.on = true
    flags.bios = false
    expect((await own(member, 'Hello.')).status).toBe(404)
    expect(await holderBio(seat, member)).toBeNull()
  })
})

describe('PUT /api/admin/officer-photo, to its contract', () => {
  it('sets a holder\'s bio, shown on each seat they hold, and an unlinked seat\'s own, with audit rows that hold no words', async () => {
    const admin = await seedAdmin()
    const { member, seat } = await holder()
    const second = await seedSeat({ slug: `sample-seat-two-${member}`, role: 'Sample Seat Two' }, [member])
    const open = await seedSeat({ slug: `sample-open-${member}`, role: 'Sample Open Seat' })

    const res = await byAdmin(admin, `member=${member}`, 'Runs a club night.')
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['admin/officer-photo'].PUT.response)).toEqual({ bio: 'Runs a club night.' })
    expect(await holderBio(seat, member)).toBe('Runs a club night.')
    expect(await holderBio(second, member)).toBe('Runs a club night.')

    const seatRes = await byAdmin(admin, `seat=${open}`, 'Typed for the seat.')
    expect(await expectContract(seatRes, contracts['admin/officer-photo'].PUT.response)).toEqual({ bio: 'Typed for the seat.' })
    expect(await seatBio(open)).toBe('Typed for the seat.')

    const gone = await byAdmin(admin, `seat=${open}`, null)
    expect(await expectContract(gone, contracts['admin/officer-photo'].PUT.response)).toEqual({ bio: null })
    expect(await seatBio(open)).toBeNull()

    const rows = await auditRows('board_bio_%')
    expect(rows.map((r) => [r.actor_id, r.action, r.target_member_id, r.target_label])).toEqual([
      [admin, 'board_bio_set', member, 'Player One'],
      [admin, 'board_bio_set', null, 'Sample Open Seat'],
      [admin, 'board_bio_removed', null, 'Sample Open Seat'],
    ])
    expect(rows.map((r) => r.detail).join('')).not.toContain('club night')
  })

  it('refuses a bio over the limit, an unknown target and a missing one, and writes nothing', async () => {
    const admin = await seedAdmin()
    const { member, seat } = await holder()
    const long = await byAdmin(admin, `member=${member}`, 'x'.repeat(BOARD_BIO_MAX + 1))
    expect(long.status).toBe(400)
    expect((await long.json<{ error: string }>()).error).toBe(BOARD_BIO_TOO_LONG)
    expect((await byAdmin(admin, 'member=no-such-member', 'Hello.')).status).toBe(404)
    expect((await byAdmin(admin, '', 'Hello.')).status).toBe(400)
    expect(await holderBio(seat, member)).toBeNull()
    expect(await auditRows('board_bio_%')).toEqual([])
  })

  it('answers 404 and writes nothing while BOARD_BIOS_ON is unset', async () => {
    flags.bios = false
    const admin = await seedAdmin()
    const { member, seat } = await holder()
    expect((await byAdmin(admin, `member=${member}`, 'Hello.')).status).toBe(404)
    expect(await holderBio(seat, member)).toBeNull()
  })

  it('refuses anyone who is not an LCA admin, the seat holder included', async () => {
    const { member, seat } = await holder()
    expect((await byAdmin(member, `member=${member}`, 'Hello.')).status).toBe(403)
    expect((await invoke(adminPut, { method: 'PUT', path: `/api/admin/officer-photo?member=${member}`, body: { bio: 'Hello.' } })).status).toBe(401)
    expect(await holderBio(seat, member)).toBeNull()
  })
})
