// test/integration/contracts/board-my-photo.test.ts
//
// A seat holder's own photo for the Board page (decision 19): POST and DELETE
// on /api/board/my-seats, to their contracts in domain/contracts/board.ts.
// With BOARD_PHOTOS_SELF_ON set, a member with a current term on an active
// seat the Board page lists puts up a photo, which the Board page's seat list
// then shows at its new address; the type and size checks answer as an LCA
// admin's upload answers, and the member's own also read the first bytes as a
// JPEG's and refuse a stated length over 2 MB before reading the body; an LCA
// admin can still replace and remove the same photo; each change is in the
// audit log in the member's name. A member with no such seat, whatever their
// role, an ended term, an unlisted or retired seat, and a signed-out caller
// may not put one up. Any signed-in member may take their own down, seat or
// no seat, and with no photo nothing is written. With it unset both methods
// answer 404 and nothing is written. The constant is read
// through a getter on the mocked switch module, set before every case. Every
// name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestDelete as mineDelete, onRequestGet as mineGet, onRequestPost as minePost, BOARD_PHOTO_SEAT_ONLY } from '../../../functions/api/board/my-seats'
import { onRequestDelete as adminDelete, onRequestPost as adminPost } from '../../../functions/api/admin/officer-photo'
import { onRequestGet as seatsGet } from '../../../functions/api/board/seats'
import { onRequestGet as photoGet } from '../../../functions/api/officer-photos/[key]'
import { seedAdmin, seedMember, seedSeat } from '../factories'
import { accessToken, expectContract, invoke, resetHarness } from '../harness'
import type { Env } from '../../../functions/types'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/boardPhotos', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/boardPhotos')>()
  return {
    ...real,
    get BOARD_PHOTOS_SELF_ON() {
      return flags.on
    },
  }
})

const PATH = '/api/board/my-seats'
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9])

/** A POST of the body given, as the Profile page sends a photo. */
const put = (as: string | undefined, body: Uint8Array = jpeg, type = 'image/jpeg') =>
  invoke(minePost, { method: 'POST', as, path: PATH, headers: { 'Content-Type': type }, rawBody: body as unknown as string })
const takeDown = (as: string | undefined) => invoke(mineDelete, { method: 'DELETE', as, path: PATH })

/** The member's photo address as the Board page's seat list shows it on the seat given. */
async function shownOn(seat: string, member: string): Promise<string | null | undefined> {
  const { seats } = await (await invoke(seatsGet, {})).json<{ seats: Array<{ id: string; holders: Array<{ member_id: string; photo_url: string | null }> }> }>()
  return seats.find((s) => s.id === seat)?.holders.find((h) => h.member_id === member)?.photo_url
}

const storedPhoto = async (member: string) =>
  (await env.DB.prepare('SELECT photo_url FROM members WHERE id = ?').bind(member).first<{ photo_url: string | null }>())?.photo_url ?? null
const inBucket = async (member: string) => (await env.CLUB_LOGOS.get(`officers/member-${member}.jpg`)) !== null

async function auditRows(member: string) {
  const { results } = await env.DB.prepare(
    `SELECT actor_id, action, target_member_id, target_label, detail FROM admin_audit_log
      WHERE action LIKE 'board_photo_self_%' AND (actor_id = ?1 OR target_member_id = ?1) ORDER BY created_at, rowid`,
  ).bind(member).all<{ actor_id: string; action: string; target_member_id: string; target_label: string; detail: string | null }>()
  return results ?? []
}

/** Puts up a photo for the member through the LCA admin's own upload, as a member with no seat may have one. */
async function adminPutsUp(member: string): Promise<string> {
  const admin = await seedAdmin()
  const res = await invoke(adminPost, {
    method: 'POST', as: admin, path: `/api/admin/officer-photo?member=${member}`, headers: { 'Content-Type': 'image/jpeg' }, rawBody: jpeg as unknown as string,
  })
  expect(res.status).toBe(200)
  return (await res.json<{ photoUrl: string }>()).photoUrl
}

/** The bucket, with each delete it is asked for counted. */
function countingBucket() {
  const deletes: string[] = []
  const bucket = new Proxy(env.CLUB_LOGOS, {
    get(target, key) {
      if (key === 'delete') return async (k: string) => { deletes.push(k); return target.delete(k) }
      const value = Reflect.get(target, key) as unknown
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
    },
  })
  return { bucket, deletes }
}

/** A member with a current term on a listed seat of their own. */
async function holder(role = 'member') {
  const member = await seedMember({ fullName: 'Player One', role, email: `player.one.${Math.random().toString(36).slice(2, 8)}@example.org` })
  const seat = await seedSeat({ slug: `sample-seat-${member}`, role: 'Sample Seat' }, [member])
  return { member, seat }
}

beforeEach(() => {
  resetHarness()
  flags.on = true
})

describe('POST /api/board/my-seats, a seat holder\'s own photo, to its contract', () => {
  it('puts up the photo, which the Board page then shows at its new address, served from the bucket, in the member\'s name in the audit log', async () => {
    const { member, seat } = await holder()

    const res = await put(member)
    expect(res.status).toBe(200)
    const { photoUrl } = await expectContract(res, contracts['board/my-seats'].POST.response)
    expect(photoUrl).toMatch(new RegExp(`^/api/officer-photos/member-${member}\\?v=\\d+$`))

    expect(await shownOn(seat, member)).toBe(photoUrl)
    expect(await storedPhoto(member)).toBe(photoUrl)
    const served = await invoke(photoGet, { params: { key: `member-${member}` } })
    expect(served.status).toBe(200)
    expect(served.response.headers.get('Content-Type')).toBe('image/jpeg')

    expect(await auditRows(member)).toEqual([
      { actor_id: member, action: 'board_photo_self_added', target_member_id: member, target_label: 'Player One', detail: null },
    ])
  })

  it('puts a new address on each new photo, so the Board page never shows the old one', async () => {
    const { member, seat } = await holder()
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    const first = await (await put(member)).json<{ photoUrl: string }>()
    now.mockReturnValue(1_800_000_060_000)
    const second = await (await put(member)).json<{ photoUrl: string }>()
    now.mockRestore()
    expect(second.photoUrl).not.toBe(first.photoUrl)
    expect(await shownOn(seat, member)).toBe(second.photoUrl)
  })

  it('shows one photo on each listed seat of a member who holds two', async () => {
    const { member, seat } = await holder()
    const other = await seedSeat({ slug: `sample-seat-two-${member}`, role: 'Sample Seat Two' }, [member])
    const { photoUrl } = await (await put(member)).json<{ photoUrl: string }>()
    expect(await shownOn(seat, member)).toBe(photoUrl)
    expect(await shownOn(other, member)).toBe(photoUrl)
  })

  it('refuses a file that is not an image, an empty one and one over 2 MB, with the statuses an LCA admin\'s upload gives', async () => {
    const { member } = await holder()
    const admin = await seedAdmin()
    const adminPut = (body: Uint8Array, type: string) => invoke(adminPost, {
      method: 'POST', as: admin, path: `/api/admin/officer-photo?member=${member}`, headers: { 'Content-Type': type }, rawBody: body as unknown as string,
    })
    const oversized = new Uint8Array(2 * 1024 * 1024 + 1)

    const wrongType = await put(member, jpeg, 'text/plain')
    expect(wrongType.status).toBe(400)
    expect(wrongType.status).toBe((await adminPut(jpeg, 'text/plain')).status)
    expect((await wrongType.json<{ error: string }>()).error).toBe('Choose a picture file, such as a JPEG or PNG.')

    const empty = await put(member, new Uint8Array(0))
    expect(empty.status).toBe(400)
    expect(empty.status).toBe((await adminPut(new Uint8Array(0), 'image/jpeg')).status)
    expect((await empty.json<{ error: string }>()).error).toBe('That file is empty. Choose a picture file.')

    const tooBig = await put(member, oversized)
    expect(tooBig.status).toBe(413)
    expect(tooBig.status).toBe((await adminPut(oversized, 'image/jpeg')).status)
    expect((await tooBig.json<{ error: string }>()).error).toBe('That picture is larger than 2 MB. Choose a smaller one.')

    expect(await storedPhoto(member)).toBeNull()
    expect(await inBucket(member)).toBe(false)
    expect(await auditRows(member)).toEqual([])
  })
})

describe('POST /api/board/my-seats, the member\'s own checks beyond the admin upload\'s', () => {
  it('refuses a body whose first bytes are not a JPEG\'s, with the wrong-type words and status, where the admin upload takes it', async () => {
    const { member } = await holder()
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
    const res = await put(member, png)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Choose a picture file, such as a JPEG or PNG.' })
    expect(await storedPhoto(member)).toBeNull()
    expect(await inBucket(member)).toBe(false)
    expect(await auditRows(member)).toEqual([])
    // Two bytes of a JPEG are not enough either.
    expect((await put(member, new Uint8Array([0xff, 0xd8]))).status).toBe(400)
    // The LCA admin's upload keeps its own check, the content type alone.
    expect((await adminPutsUp(member)).startsWith(`/api/officer-photos/member-${member}?v=`)).toBe(true)
  })

  it('answers 413 for a stated length over 2 MB without reading the body', async () => {
    const { member } = await holder()
    let read = false
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        read = true
        controller.enqueue(jpeg)
        controller.close()
      },
    }, { highWaterMark: 0 })
    const request = new Request(`https://lca-website.pages.dev${PATH}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken(member)}`, 'Content-Type': 'image/jpeg', 'Content-Length': String(2 * 1024 * 1024 + 1) },
      body,
    })
    const context = { request, env: env as unknown as Env, params: {}, data: {}, functionPath: PATH, waitUntil: () => {}, passThroughOnException: () => {}, next: async () => new Response(null, { status: 404 }) }
    const res = await minePost(context as unknown as Parameters<typeof minePost>[0])
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: 'That picture is larger than 2 MB. Choose a smaller one.' })
    expect(read).toBe(false)
    expect(await storedPhoto(member)).toBeNull()
  })

  it('refuses an account id the photo\'s address cannot carry, in words', async () => {
    const member = await seedMember({ id: 'sample.member.one', fullName: 'Player One' })
    await seedSeat({ slug: 'sample-seat-dotted', role: 'Sample Seat' }, [member])
    const res = await put(member)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Your photo cannot be saved for this account. Ask an LCA admin for help.' })
    expect(await storedPhoto(member)).toBeNull()
  })
})

describe('DELETE /api/board/my-seats, to its contract', () => {
  it('takes the photo down from the bucket and the Board page, in the member\'s name in the audit log', async () => {
    const { member, seat } = await holder()
    await put(member)

    const res = await takeDown(member)
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['board/my-seats'].DELETE.response)).toEqual({ success: true })

    expect(await shownOn(seat, member)).toBeNull()
    expect(await storedPhoto(member)).toBeNull()
    expect(await inBucket(member)).toBe(false)
    expect((await invoke(photoGet, { params: { key: `member-${member}` } })).status).toBe(404)
    expect((await auditRows(member)).map((r) => [r.action, r.actor_id, r.target_member_id])).toEqual([
      ['board_photo_self_added', member, member],
      ['board_photo_self_removed', member, member],
    ])
  })
})

describe('DELETE /api/board/my-seats, for any signed-in member\'s own photo', () => {
  it('lets a member with no seat, a former holder among them, take their own photo down, in their name in the audit log', async () => {
    const { member, seat } = await holder()
    await put(member)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ? AND member_id = ?`).bind(seat, member).run()
    const res = await takeDown(member)
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['board/my-seats'].DELETE.response)).toEqual({ success: true })
    expect(await storedPhoto(member)).toBeNull()
    expect(await inBucket(member)).toBe(false)
    expect((await auditRows(member)).map((r) => r.action)).toEqual(['board_photo_self_added', 'board_photo_self_removed'])

    const never = await seedMember({ fullName: 'Player Two' })
    await adminPutsUp(never)
    expect((await takeDown(never)).status).toBe(200)
    expect(await storedPhoto(never)).toBeNull()
    expect(await inBucket(never)).toBe(false)
    expect((await auditRows(never)).map((r) => [r.action, r.actor_id, r.target_member_id])).toEqual([['board_photo_self_removed', never, never]])
  })

  it('answers as before for a member with no photo, but asks nothing of the bucket and writes no audit row', async () => {
    const member = await seedMember({ fullName: 'Player Three' })
    const { bucket, deletes } = countingBucket()
    const res = await invoke(mineDelete, { method: 'DELETE', as: member, path: PATH, env: { CLUB_LOGOS: bucket } as unknown as Partial<Env> })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(deletes).toEqual([])
    expect(await auditRows(member)).toEqual([])
  })

  it('takes down the caller\'s own photo alone, never another member\'s', async () => {
    const one = await seedMember({ fullName: 'Player One' })
    const two = await seedMember({ fullName: 'Player Two' })
    const kept = await adminPutsUp(two)
    await adminPutsUp(one)
    expect((await takeDown(one)).status).toBe(200)
    expect(await storedPhoto(two)).toBe(kept)
    expect(await inBucket(two)).toBe(true)
  })
})

describe('an LCA admin keeps their own way to the photo', () => {
  it('replaces and removes a photo the member put up, through the admin upload as before', async () => {
    const { member, seat } = await holder()
    const admin = await seedAdmin()
    await put(member)

    const now = vi.spyOn(Date, 'now').mockReturnValue(1_900_000_000_000)
    const replaced = await invoke(adminPost, {
      method: 'POST', as: admin, path: `/api/admin/officer-photo?member=${member}`, headers: { 'Content-Type': 'image/jpeg' }, rawBody: jpeg as unknown as string,
    })
    now.mockRestore()
    expect(replaced.status).toBe(200)
    const { photoUrl } = await replaced.json<{ photoUrl: string }>()
    expect(photoUrl).toBe(`/api/officer-photos/member-${member}?v=1900000000000`)
    expect(await shownOn(seat, member)).toBe(photoUrl)

    const removed = await invoke(adminDelete, { method: 'DELETE', as: admin, path: `/api/admin/officer-photo?member=${member}` })
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ success: true })
    expect(await shownOn(seat, member)).toBeNull()
    expect(await inBucket(member)).toBe(false)
    // The admin's own way writes no row of the member's.
    expect((await auditRows(member)).map((r) => r.action)).toEqual(['board_photo_self_added'])
  })
})

describe('who may put up a photo: role safety', () => {
  /** POST refused with the 403 in words; DELETE, with no photo to take down, answers as ever; nothing written. */
  async function refused(as: string) {
    const res = await put(as)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: BOARD_PHOTO_SEAT_ONLY })
    expect(BOARD_PHOTO_SEAT_ONLY).toBe('Only a member who holds a seat listed on the Board page can put up a photo there. Ask an LCA admin if you need help.')
    const gone = await takeDown(as)
    expect(gone.status).toBe(200)
    expect(await gone.json()).toEqual({ success: true })
    expect(await storedPhoto(as)).toBeNull()
    expect(await inBucket(as)).toBe(false)
    expect(await auditRows(as)).toEqual([])
  }

  it.each(['member', 'club_rep', 'tournament_director', 'lca_officer', 'lca_observer', 'lca_admin'])(
    'refuses a %s who holds no seat',
    async (role) => {
      await refused(await seedMember({ role, fullName: 'Player Two' }))
    },
  )

  it('refuses a member whose term has ended', async () => {
    const { member, seat } = await holder()
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ? AND member_id = ?`).bind(seat, member).run()
    await refused(member)
  })

  it('refuses a member whose only seat is not listed on the Board page, or is retired', async () => {
    const unlisted = await seedMember({ fullName: 'Player Three' })
    await seedSeat({ slug: `sample-unlisted-${unlisted}`, role: 'Sample Seat', isListed: false }, [unlisted])
    await refused(unlisted)

    const retired = await seedMember({ fullName: 'Player Four' })
    await seedSeat({ slug: `sample-retired-${retired}`, role: 'Sample Seat', isActive: false }, [retired])
    await refused(retired)
  })

  it('lets a seat holder of any role put up their own photo, an LCA Observer among them', async () => {
    const { member, seat } = await holder('lca_observer')
    const res = await put(member)
    expect(res.status).toBe(200)
    expect(await shownOn(seat, member)).toBe((await res.json<{ photoUrl: string }>()).photoUrl)
  })

  it('answers a signed-out caller 401 and writes nothing', async () => {
    expect((await put(undefined)).status).toBe(401)
    expect((await takeDown(undefined)).status).toBe(401)
  })
})

describe('with BOARD_PHOTOS_SELF_ON unset', () => {
  it('answers both methods 404, for a seat holder too, and writes nothing', async () => {
    flags.on = false
    const { member, seat } = await holder()

    for (const res of [await put(member), await takeDown(member), await put(undefined)]) {
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    }
    expect(await storedPhoto(member)).toBeNull()
    expect(await inBucket(member)).toBe(false)
    expect(await shownOn(seat, member)).toBeNull()
    expect(await auditRows(member)).toEqual([])
  })

  it('leaves the GET as it was: the seats the member holds and their clubs', async () => {
    flags.on = false
    const { member, seat } = await holder()
    const res = await invoke(mineGet, { as: member, path: PATH })
    expect(res.status).toBe(200)
    const body = await res.json<{ seats: Array<{ id: string }>; managedClubs: unknown[] }>()
    expect(Object.keys(body)).toEqual(['seats', 'managedClubs'])
    expect(body.seats.map((s) => s.id)).toEqual([seat])
  })
})
