// test/integration/club-photos.test.ts
//
// A club's photos (WS09 step 36): GET, POST, PATCH and DELETE on
// /api/admin/clubs/[id]/photos for the people who keep the club, and the
// photo served at /api/clubs/[id]/photos/[photoId].
// - a keeper (an LCA admin, the club's rep, the region's representative)
//   adds a photo with a caption: the picture goes into the bucket under
//   photos/{club id}/, its row names who added it, and the photo is served
//   as a JPEG with a long cache and no sniffing, at a new address each time;
// - no caption, a caption of spaces alone or one too long is refused, and so
//   is a seventh photo, a file that is not a JPEG, an empty one and one over
//   2 MB, a stated length over 2 MB before a byte of the body is read;
//   nothing is stored for any of them;
// - PATCH puts the photos in a new order with their captions in one batch,
//   and refuses a list read before another change, and an empty caption;
// - DELETE takes the photo's row and its picture out;
// - who may (criterion 9): another club's rep, another region's
//   representative, a one-event director, a member and an observer get 403
//   on every change, a visitor 401; an observer may read the list;
// - with CLUB_PHOTOS_ON unset, or CLUB_KEEPERS_ON unset, every method
//   answers 403 in words, even to an LCA admin, and a photo's address 404;
// - the keepers' preview of the club page names the photos, photo 1 first,
//   and its sections gain Photos.
// The constants are read through getters on the mocked modules, set before
// every case. Every club, person and picture here is made up; the pictures
// are a few bytes made in the test.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  onRequestDelete as photoDelete,
  onRequestGet as photosGet,
  onRequestPatch as photosPatch,
  onRequestPost as photoPost,
  PHOTO_FILE_LEFT_LOG,
} from '../../functions/api/admin/clubs/[id]/photos'
import { onRequestGet as photoServe } from '../../functions/api/clubs/[id]/photos/[photoId]'
import { onRequestGet as pageGet } from '../../functions/api/clubs/[id]/page'
import { CLUB_PHOTO_WORDS } from '../../domain/clubs/photos'
import { seedAdmin, seedClub, seedMember, seedTournament, seedTournamentDirector } from './factories'
import { accessToken, invoke, resetHarness } from './harness'
import type { Env } from '../../functions/types'

const flags = vi.hoisted(() => ({ keepersOn: true, photosOn: true, pagesOn: false }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_KEEPERS_ON() {
      return flags.keepersOn
    },
    get CLUB_PAGES_ON() {
      return flags.pagesOn
    },
  }
})
vi.mock('../../functions/utils/clubs/photoSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/photoSwitch')>()
  return {
    ...real,
    get CLUB_PHOTOS_ON() {
      return flags.photosOn
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.keepersOn = true
  flags.photosOn = true
  flags.pagesOn = false
})
afterEach(() => {
  vi.restoreAllMocks()
})

const REGION = 'Bayou Region'
/** A made up JPEG: its first bytes are a JPEG's, and the rest is filler. */
const jpeg = (fill = 1) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, fill, 2, 3, 0xff, 0xd9])
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])

let seq = 0
/** A made up club in the region, with a slug, and its rep. */
async function club(): Promise<{ clubId: string; rep: string }> {
  const n = ++seq
  const clubId = await seedClub({ id: `example-photo-club-${n}`, name: `Example Photo Club ${n}`, city: 'Example City' })
  await env.DB.prepare('UPDATE clubs SET region = ?, slug = ? WHERE id = ?').bind(REGION, clubId, clubId).run()
  const rep = await seedMember({ role: 'club_rep', clubId, fullName: 'Club Rep One', email: `club.rep.${n}@example.org` })
  return { clubId, rep }
}

/** An active regional seat covering the regions, held by the member. */
async function regionalSeat(memberId: string, regions: string[] = [REGION]): Promise<void> {
  const id = `seat-${crypto.randomUUID().slice(0, 8)}`
  await env.DB.prepare(
    `INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active)
     VALUES (?, 'Example Region Representative', '', 99, ?, 'regional_rep', 1)`,
  ).bind(id, id).run()
  for (const region of regions) await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(id, region).run()
  await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id) VALUES (?, ?)').bind(id, memberId).run()
}

const PATH = (clubId: string) => `/api/admin/clubs/${clubId}/photos`

/** A POST of the picture with the caption, as the editor sends one. */
const add = (as: string | undefined, clubId: string, caption: string | null, body: Uint8Array = jpeg()) =>
  invoke(photoPost, {
    method: 'POST', as, params: { id: clubId },
    path: caption === null ? PATH(clubId) : `${PATH(clubId)}?caption=${encodeURIComponent(caption)}`,
    headers: { 'Content-Type': 'image/jpeg' }, rawBody: body as unknown as string,
  })
const list = (as: string | undefined, clubId: string) => invoke(photosGet, { as, params: { id: clubId }, path: PATH(clubId) })
const reorder = (as: string | undefined, clubId: string, photos: Array<{ id: number; caption: string }>) =>
  invoke(photosPatch, { method: 'PATCH', as, params: { id: clubId }, path: PATH(clubId), body: { photos } })
const remove = (as: string | undefined, clubId: string, id: number) =>
  invoke(photoDelete, { method: 'DELETE', as, params: { id: clubId }, path: PATH(clubId), body: { id } })
const serve = (clubId: string, photoId: string) => invoke(photoServe, { params: { id: clubId, photoId }, path: `/api/clubs/${clubId}/photos/${photoId}` })
/** The last part of a photo's address: its upload's random id. */
const keyIdOf = (photo: { url: string }) => photo.url.split('/').at(-1) ?? ''

type Photo = { id: number; url: string; caption: string }
const photosOf = async (res: { json: <T>() => Promise<T> }) => (await res.json<{ photos: Photo[] }>()).photos

/** The club's rows as stored, in its order. */
async function rows(clubId: string) {
  const { results } = await env.DB.prepare('SELECT id, r2_key, caption, sort, added_by, share_crop FROM club_photos WHERE club_id = ? ORDER BY sort, id')
    .bind(clubId).all<{ id: number; r2_key: string; caption: string; sort: number; added_by: string | null; share_crop: string | null }>()
  return results ?? []
}

/** The keys the bucket holds under the club's photos. */
async function stored(clubId: string): Promise<string[]> {
  const listed = await env.CLUB_LOGOS.list({ prefix: `photos/${clubId}/` })
  return listed.objects.map((o) => o.key).sort()
}

describe('a keeper adds a photo with a caption', () => {
  it('stores it for the club\'s rep, names who added it, and serves it as a JPEG with a long cache and no sniffing', async () => {
    const { clubId, rep } = await club()
    const res = await add(rep, clubId, '  Two players   at a board\non club night ')
    expect(res.status).toBe(200)
    const photos = await photosOf(res)
    expect(photos).toHaveLength(1)
    const [photo] = photos
    expect(photo).toMatchObject({ id: photo.id, caption: 'Two players at a board on club night' })

    const [row] = await rows(clubId)
    expect(row).toMatchObject({ id: photo.id, caption: 'Two players at a board on club night', sort: 0, added_by: rep, share_crop: null })
    // The key is the club's id and an id the server made, never the request's words.
    expect(row.r2_key).toMatch(new RegExp(`^photos/${clubId}/[0-9a-f-]{36}\\.jpg$`))
    // The address names the upload's random id, the key's own, never the row's number, so it cannot be guessed.
    expect(photo.url).toBe(`/api/clubs/${clubId}/photos/${row.r2_key.slice(`photos/${clubId}/`.length, -'.jpg'.length)}`)
    expect(await stored(clubId)).toEqual([row.r2_key])

    const served = await serve(clubId, keyIdOf(photo))
    expect(served.status).toBe(200)
    expect(served.response.headers.get('Content-Type')).toBe('image/jpeg')
    // Only the keepers see it while the club pages are off, so no cache keeps it.
    expect(served.response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(served.response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(new Uint8Array(await served.response.arrayBuffer())).toEqual(jpeg())
  })

  it('lets an LCA admin and the region\'s representative add one too, each at the end of the order and at a new address', async () => {
    const { clubId } = await club()
    const admin = await seedAdmin()
    const representative = await seedMember({ fullName: 'Player Two', email: 'player.two.photos@example.org' })
    await regionalSeat(representative)
    const first = await photosOf(await add(admin, clubId, 'The club\'s room before a game'))
    const second = await photosOf(await add(representative, clubId, 'A board set up for a lesson', jpeg(2)))
    expect(second.map((p) => p.caption)).toEqual(['The club\'s room before a game', 'A board set up for a lesson'])
    expect(second[1].url).not.toBe(first[0].url)
    expect((await rows(clubId)).map((r) => [r.sort, r.added_by])).toEqual([[0, admin], [1, representative]])
    expect((await list(representative, clubId)).status).toBe(200)
  })

  it('serves only a photo of the club its address names', async () => {
    const one = await club()
    const two = await club()
    const [photo] = await photosOf(await add(one.rep, one.clubId, 'A made up photo'))
    expect((await serve(two.clubId, keyIdOf(photo))).status).toBe(404)
    expect((await serve(one.clubId, `${keyIdOf(photo)}.jpg`)).status).toBe(404)
    // The row's number does not reach the photo, nor does a random id the table does not hold.
    expect((await serve(one.clubId, String(photo.id))).status).toBe(404)
    expect((await serve(one.clubId, crypto.randomUUID())).status).toBe(404)
    expect((await serve(one.clubId, '0')).status).toBe(404)
    expect((await serve(one.clubId, keyIdOf(photo))).status).toBe(200)
  })
})

describe('no caption is refused', () => {
  it('refuses a photo with no caption, a caption of spaces alone and one over 200 characters, and stores nothing', async () => {
    const { clubId, rep } = await club()
    // Spaces, and characters that take no room on the screen, are no description either.
    for (const caption of [null, '', '    ', '\u200B\u200D\u2060 \uFEFF', '\u00AD\u200E']) {
      const res = await add(rep, clubId, caption)
      expect(res.status, String(caption)).toBe(400)
      expect(await res.json(), String(caption)).toEqual({ error: CLUB_PHOTO_WORDS.noCaption })
    }
    const long = await add(rep, clubId, 'x'.repeat(201))
    expect(long.status).toBe(400)
    expect(await long.json()).toEqual({ error: 'Keep the description to 200 characters or fewer.' })
    expect(CLUB_PHOTO_WORDS.noCaption).toBe('Describe the photo before adding it. The description is what people who can\'t see the photo hear.')
    expect(await rows(clubId)).toEqual([])
    expect(await stored(clubId)).toEqual([])
    // 200 characters is enough.
    expect((await add(rep, clubId, 'x'.repeat(200))).status).toBe(200)
  })
})

describe('the seventh is refused', () => {
  it('takes six photos and refuses a seventh in words, storing nothing for it', async () => {
    const { clubId, rep } = await club()
    for (let n = 1; n <= 6; n++) expect((await add(rep, clubId, `Made up photo ${n}`, jpeg(n))).status).toBe(200)
    const seventh = await add(rep, clubId, 'Made up photo 7', jpeg(7))
    expect(seventh.status).toBe(409)
    expect(await seventh.json()).toEqual({ error: 'A club can show 6 photos. Remove one before adding another.' })
    expect(await rows(clubId)).toHaveLength(6)
    expect(await stored(clubId)).toHaveLength(6)
  })

  it('refuses a seventh that raced past the first count, and takes its picture back out of the bucket', async () => {
    const { clubId, rep } = await club()
    for (let n = 1; n <= 5; n++) await add(rep, clubId, `Made up photo ${n}`, jpeg(n))
    // Two uploads at once: both pass the first count, and the one statement that writes the row lets one through.
    const [a, b] = await Promise.all([add(rep, clubId, 'Made up photo 6', jpeg(6)), add(rep, clubId, 'Made up photo 7', jpeg(7))])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(await rows(clubId)).toHaveLength(6)
    expect(await stored(clubId)).toHaveLength(6)
  })
})

describe('not a JPEG is refused', () => {
  it('refuses a body whose first bytes are not a JPEG\'s, an empty one and one over 2 MB, and stores nothing', async () => {
    const { clubId, rep } = await club()
    const notJpeg = await add(rep, clubId, 'A made up photo', png)
    expect(notJpeg.status).toBe(400)
    expect(await notJpeg.json()).toEqual({ error: 'The photo must be a JPEG picture. Choose a photo.' })
    expect((await add(rep, clubId, 'A made up photo', new Uint8Array([0xff, 0xd8]))).status).toBe(400)

    const empty = await add(rep, clubId, 'A made up photo', new Uint8Array(0))
    expect(empty.status).toBe(400)
    expect(await empty.json()).toEqual({ error: 'That file is empty. Choose a photo.' })

    const oversized = new Uint8Array(2 * 1024 * 1024 + 1)
    oversized.set([0xff, 0xd8, 0xff])
    const tooBig = await add(rep, clubId, 'A made up photo', oversized)
    expect(tooBig.status).toBe(413)
    expect(await tooBig.json()).toEqual({ error: 'That photo is larger than 2 MB. Choose a smaller one.' })

    expect(await rows(clubId)).toEqual([])
    expect(await stored(clubId)).toEqual([])
  })

  it('answers 413 for a stated length over 2 MB without reading the body', async () => {
    const { clubId, rep } = await club()
    let read = false
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        read = true
        controller.enqueue(jpeg())
        controller.close()
      },
    }, { highWaterMark: 0 })
    const request = new Request(`https://lca-website.pages.dev${PATH(clubId)}?caption=A%20made%20up%20photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken(rep)}`, 'Content-Type': 'image/jpeg', 'Content-Length': String(2 * 1024 * 1024 + 1) },
      body,
    })
    const context = {
      request, env: env as unknown as Env, params: { id: clubId }, data: {}, functionPath: PATH(clubId),
      waitUntil: () => {}, passThroughOnException: () => {}, next: async () => new Response(null, { status: 404 }),
    }
    const res = await photoPost(context as unknown as Parameters<typeof photoPost>[0])
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: 'That photo is larger than 2 MB. Choose a smaller one.' })
    expect(read).toBe(false)
    expect(await rows(clubId)).toEqual([])
  })
})

describe('the order and the captions', () => {
  it('puts the photos in a new order with their captions in one call, photo 1 first', async () => {
    const { clubId, rep } = await club()
    await add(rep, clubId, 'Made up photo 1', jpeg(1))
    await add(rep, clubId, 'Made up photo 2', jpeg(2))
    const before = await photosOf(await add(rep, clubId, 'Made up photo 3', jpeg(3)))
    const res = await reorder(rep, clubId, [
      { id: before[2].id, caption: 'The club\'s new cover' },
      { id: before[0].id, caption: 'Made up photo 1' },
      { id: before[1].id, caption: '  Made up\nphoto 2 ' },
    ])
    expect(res.status).toBe(200)
    expect((await photosOf(res)).map((p) => [p.id, p.caption])).toEqual([
      [before[2].id, 'The club\'s new cover'], [before[0].id, 'Made up photo 1'], [before[1].id, 'Made up photo 2'],
    ])
    expect((await photosOf(await list(rep, clubId))).map((p) => p.id)).toEqual([before[2].id, before[0].id, before[1].id])
  })

  it('refuses an empty caption and a list read before another change, and changes nothing', async () => {
    const { clubId, rep } = await club()
    const [one] = await photosOf(await add(rep, clubId, 'Made up photo 1', jpeg(1)))
    const two = (await photosOf(await add(rep, clubId, 'Made up photo 2', jpeg(2))))[1]
    const blank = await reorder(rep, clubId, [{ id: one.id, caption: ' ' }, { id: two.id, caption: 'Made up photo 2' }])
    expect(blank.status).toBe(400)
    // A photo already added is told to be described, in words of its own.
    expect(await blank.json()).toEqual({ error: 'Describe the photo. The description is what people who can\'t see the photo hear.' })
    expect(await (await reorder(rep, clubId, [{ id: one.id, caption: '\u200B' }, { id: two.id, caption: 'Made up photo 2' }])).json()).toEqual({ error: CLUB_PHOTO_WORDS.noDescription })
    for (const photos of [[{ id: one.id, caption: 'Only one' }], [{ id: one.id, caption: 'a' }, { id: one.id, caption: 'b' }], [{ id: one.id, caption: 'a' }, { id: two.id + 100, caption: 'b' }]]) {
      const res = await reorder(rep, clubId, photos)
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: 'The club\'s photos changed after you opened this page. Reload the page to see the latest photos.' })
    }
    expect((await rows(clubId)).map((r) => r.caption)).toEqual(['Made up photo 1', 'Made up photo 2'])
  })
})

describe('delete removes the object', () => {
  it('takes the photo\'s row and its picture out, leaves the others, and its address then answers 404', async () => {
    const { clubId, rep } = await club()
    const [one] = await photosOf(await add(rep, clubId, 'Made up photo 1', jpeg(1)))
    await add(rep, clubId, 'Made up photo 2', jpeg(2))
    const keyOf = async (id: number) => (await rows(clubId)).find((r) => r.id === id)!.r2_key
    const key = await keyOf(one.id)

    const res = await remove(rep, clubId, one.id)
    expect(res.status).toBe(200)
    expect((await photosOf(res)).map((p) => p.caption)).toEqual(['Made up photo 2'])
    expect(await env.CLUB_LOGOS.get(key)).toBeNull()
    expect(await stored(clubId)).toHaveLength(1)
    expect((await serve(clubId, keyIdOf(one))).status).toBe(404)

    const again = await remove(rep, clubId, one.id)
    expect(again.status).toBe(404)
    expect(await again.json()).toEqual({ error: 'Photo not found' })
  })

  it('never takes down another club\'s photo', async () => {
    const one = await club()
    const two = await club()
    const [photo] = await photosOf(await add(two.rep, two.clubId, 'Made up photo'))
    expect((await remove(one.rep, one.clubId, photo.id)).status).toBe(404)
    expect(await rows(two.clubId)).toHaveLength(1)
  })
})

describe('another club\'s rep gets 403: role safety (criterion 9)', () => {
  it('refuses another club\'s rep, another region\'s representative, a one-event director, a member and an observer on every change, and a visitor 401', async () => {
    const { clubId, rep } = await club()
    const [kept] = await photosOf(await add(rep, clubId, 'Made up photo'))
    const otherRep = (await club()).rep
    const elsewhere = await seedMember({ fullName: 'Player Three', email: 'player.three.photos@example.org' })
    await regionalSeat(elsewhere, ['North Louisiana'])
    const director = await seedMember({ role: 'tournament_director', fullName: 'Player Four', email: 'player.four.photos@example.org' })
    await seedTournamentDirector(await seedTournament({ name: 'Example Fall Open', date: '2026-10-24', clubId }), director)
    const member = await seedMember({ fullName: 'Player Five', email: 'player.five.photos@example.org' })
    const observer = await seedMember({ role: 'lca_observer', fullName: 'Player Six', email: 'player.six.photos@example.org' })

    for (const [who, as] of [['another club\'s rep', otherRep], ['another region\'s representative', elsewhere], ['a one-event director', director], ['a member', member], ['an observer', observer]] as const) {
      expect((await add(as, clubId, 'Made up photo')).status, who).toBe(403)
      expect((await reorder(as, clubId, [{ id: kept.id, caption: 'Changed' }])).status, who).toBe(403)
      expect((await remove(as, clubId, kept.id)).status, who).toBe(403)
    }
    for (const as of [otherRep, elsewhere, director, member]) expect((await list(as, clubId)).status).toBe(403)
    // An observer reads the editor shut, so may read the list.
    expect((await list(observer, clubId)).status).toBe(200)
    for (const res of [await add(undefined, clubId, 'Made up photo'), await list(undefined, clubId), await remove(undefined, clubId, kept.id)]) expect(res.status).toBe(401)

    expect((await rows(clubId)).map((r) => r.caption)).toEqual(['Made up photo'])
    expect(await stored(clubId)).toHaveLength(1)
  })

  it('answers an LCA admin 404 for a club that is not there', async () => {
    const admin = await seedAdmin()
    const res = await add(admin, 'no-such-club', 'Made up photo')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Club not found' })
    expect(await stored('no-such-club')).toEqual([])
  })
})

describe('403 with the constant unset', () => {
  it('answers every method 403 in words with CLUB_PHOTOS_ON unset, to an LCA admin too, and stores nothing', async () => {
    const { clubId, rep } = await club()
    const [kept] = await photosOf(await add(rep, clubId, 'Made up photo'))
    flags.photosOn = false
    const admin = await seedAdmin()
    for (const as of [admin, rep, undefined]) {
      for (const res of [await list(as, clubId), await add(as, clubId, 'Made up photo 2'), await reorder(as, clubId, [{ id: kept.id, caption: 'Changed' }]), await remove(as, clubId, kept.id)]) {
        expect(res.status).toBe(403)
        expect(await res.json()).toEqual({ error: 'Club photos cannot be added yet.' })
      }
    }
    expect((await rows(clubId)).map((r) => r.caption)).toEqual(['Made up photo'])
    // The photo's address answers 404 while neither the photos nor the club pages are on.
    expect((await serve(clubId, keyIdOf(kept))).status).toBe(404)
    flags.pagesOn = true
    const served = await serve(clubId, keyIdOf(kept))
    expect(served.status).toBe(200)
    // Public once the club pages are on: a shared cache may keep it for a day, no longer, and not for good.
    expect(served.response.headers.get('Cache-Control')).toBe('public, max-age=86400')
  })

  it('answers every method 403 with CLUB_KEEPERS_ON unset, even with CLUB_PHOTOS_ON set', async () => {
    const { clubId, rep } = await club()
    flags.keepersOn = false
    for (const res of [await list(rep, clubId), await add(rep, clubId, 'Made up photo'), await remove(rep, clubId, 1)]) {
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: CLUB_PHOTO_WORDS.closed })
    }
    expect(await stored(clubId)).toEqual([])
  })
})

describe('the club page\'s answer names the photos', () => {
  it('gives the keepers\' preview the photos, photo 1 first, and Photos among its sections, while the photos are on', async () => {
    const { clubId, rep } = await club()
    await add(rep, clubId, 'Made up cover', jpeg(1))
    await add(rep, clubId, 'Made up photo 2', jpeg(2))
    const res = await invoke(pageGet, { as: rep, params: { id: clubId } })
    expect(res.status).toBe(200)
    const answer = await res.json<{ sections: string[]; photos: Photo[] }>()
    expect(answer.photos.map((p) => p.caption)).toEqual(['Made up cover', 'Made up photo 2'])
    expect(answer.sections).toContain('photos')

    flags.photosOn = false
    const off = await (await invoke(pageGet, { as: rep, params: { id: clubId } })).json<Record<string, unknown>>()
    expect(off).not.toHaveProperty('photos')
    expect(off.sections).not.toContain('photos')
  })
})

describe('the edges of a change that meets a failure', () => {
  it('answers a photo taken down as a success when the bucket fails after its row is gone, with one log line naming no club or key', async () => {
    const { clubId, rep } = await club()
    const [photo] = await photosOf(await add(rep, clubId, 'Made up photo'))
    const key = (await rows(clubId))[0].r2_key
    const failing = new Proxy(env.CLUB_LOGOS, {
      get(target, name) {
        if (name === 'delete') return async () => { throw new Error('bucket unavailable') }
        const value = Reflect.get(target, name) as unknown
        return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
      },
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await invoke(photoDelete, { method: 'DELETE', as: rep, params: { id: clubId }, path: PATH(clubId), body: { id: photo.id }, env: { CLUB_LOGOS: failing } as unknown as Partial<Env> })
    expect(res.status).toBe(200)
    expect(await photosOf(res)).toEqual([])
    expect(warn.mock.calls).toEqual([[PHOTO_FILE_LEFT_LOG]])
    expect(JSON.stringify(warn.mock.calls)).not.toContain(clubId)
    expect(JSON.stringify(warn.mock.calls)).not.toContain(key)
    expect(await rows(clubId)).toEqual([])
  })

  it('answers 404 when the club is deleted while its photo uploads, and takes the picture back out', async () => {
    const { clubId } = await club()
    const admin = await seedAdmin()
    // The club goes in the moment between the checks and the photo's row, as another admin's delete would make it.
    const db = env.DB
    const racing = {
      prepare: (sql: string) => {
        const real = db.prepare(sql)
        if (!sql.includes('INSERT INTO club_photos')) return real
        return { bind: (...values: unknown[]) => ({ first: async () => {
          await db.prepare('UPDATE members SET club_id = NULL WHERE club_id = ?').bind(clubId).run()
          await db.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId).run()
          return real.bind(...values).first()
        } }) }
      },
      batch: (s: D1PreparedStatement[]) => db.batch(s),
    } as unknown as D1Database
    const res = await invoke(photoPost, {
      method: 'POST', as: admin, params: { id: clubId }, path: `${PATH(clubId)}?caption=${encodeURIComponent('Made up photo')}`,
      headers: { 'Content-Type': 'image/jpeg' }, rawBody: jpeg() as unknown as string, env: { DB: racing } as unknown as Partial<Env>,
    })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Club not found' })
    expect(await stored(clubId)).toEqual([])
  })
})
