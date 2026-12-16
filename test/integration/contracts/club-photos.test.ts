// test/integration/contracts/club-photos.test.ts
//
// A club's photos (WS09 step 36): GET, POST, PATCH and DELETE on
// /api/admin/clubs/[id]/photos, each answer to its contract in
// domain/contracts/clubPhotos.ts, with CLUB_KEEPERS_ON and CLUB_PHOTOS_ON set
// through getters on the mocked modules. POST's caption comes in the query,
// which its query contract reads; PATCH and DELETE take JSON through
// parseBody, which refuses a malformed body with { error, fields }. The
// club page's answer, with the photos read, keeps its own contract. Every
// club, person and picture here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { fieldErrorBodySchema } from '../../../domain/contracts/common'
import {
  onRequestDelete as photoDelete,
  onRequestGet as photosGet,
  onRequestPatch as photosPatch,
  onRequestPost as photoPost,
} from '../../../functions/api/admin/clubs/[id]/photos'
import { onRequestGet as pageGet } from '../../../functions/api/clubs/[id]/page'
import { seedClub, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_KEEPERS_ON() {
      return flags.on
    },
  }
})
vi.mock('../../../functions/utils/clubs/photoSwitch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/clubs/photoSwitch')>()
  return {
    ...real,
    get CLUB_PHOTOS_ON() {
      return flags.on
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.on = true
})

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9])
let seq = 0

async function club(): Promise<{ clubId: string; rep: string }> {
  const n = ++seq
  const clubId = await seedClub({ id: `example-contract-photo-club-${n}`, name: `Example Contract Photo Club ${n}` })
  const rep = await seedMember({ role: 'club_rep', clubId, fullName: 'Club Rep One', email: `club.rep.contract.${n}@example.org` })
  return { clubId, rep }
}

const PATH = (clubId: string) => `/api/admin/clubs/${clubId}/photos`
const add = (as: string, clubId: string, caption: string) => invoke(photoPost, {
  method: 'POST', as, params: { id: clubId }, path: `${PATH(clubId)}?caption=${encodeURIComponent(caption)}`,
  headers: { 'Content-Type': 'image/jpeg' }, rawBody: jpeg as unknown as string,
})

describe('/api/admin/clubs/[id]/photos, to its contracts', () => {
  it('GET answers the club\'s photos, none at first', async () => {
    const { clubId, rep } = await club()
    const res = await invoke(photosGet, { as: rep, params: { id: clubId }, path: PATH(clubId) })
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['admin/clubs/[id]/photos'].GET.response)).toEqual({ photos: [] })
  })

  it('POST takes the caption in the query its contract reads, and answers the photos', async () => {
    const { clubId, rep } = await club()
    const caption = 'Two players at a board'
    expect(contracts['admin/clubs/[id]/photos'].POST.query.safeParse({ caption }).success).toBe(true)
    expect(contracts['admin/clubs/[id]/photos'].POST.query.safeParse({}).success).toBe(false)
    const res = await add(rep, clubId, caption)
    expect(res.status).toBe(200)
    const { photos } = await expectContract(res, contracts['admin/clubs/[id]/photos'].POST.response)
    expect(photos.map((p) => p.caption)).toEqual([caption])
  })

  it('PATCH takes its request and answers the photos in the new order', async () => {
    const { clubId, rep } = await club()
    await add(rep, clubId, 'Made up photo 1')
    const two = (await (await add(rep, clubId, 'Made up photo 2')).json<{ photos: Array<{ id: number }> }>()).photos
    const body = { photos: [{ id: two[1].id, caption: 'Made up cover' }, { id: two[0].id, caption: 'Made up photo 1' }] }
    expect(contracts['admin/clubs/[id]/photos'].PATCH.request.safeParse(body).success).toBe(true)
    const res = await invoke(photosPatch, { method: 'PATCH', as: rep, params: { id: clubId }, path: PATH(clubId), body })
    expect(res.status).toBe(200)
    const { photos } = await expectContract(res, contracts['admin/clubs/[id]/photos'].PATCH.response)
    expect(photos.map((p) => p.caption)).toEqual(['Made up cover', 'Made up photo 1'])

    const malformed = await invoke(photosPatch, { method: 'PATCH', as: rep, params: { id: clubId }, path: PATH(clubId), body: { photos: [] } })
    expect(malformed.status).toBe(400)
    await expectContract(malformed, fieldErrorBodySchema)
  })

  it('DELETE takes its request and answers the photos left', async () => {
    const { clubId, rep } = await club()
    const [photo] = (await (await add(rep, clubId, 'Made up photo')).json<{ photos: Array<{ id: number }> }>()).photos
    const body = { id: photo.id }
    expect(contracts['admin/clubs/[id]/photos'].DELETE.request.safeParse(body).success).toBe(true)
    const res = await invoke(photoDelete, { method: 'DELETE', as: rep, params: { id: clubId }, path: PATH(clubId), body })
    expect(res.status).toBe(200)
    expect(await expectContract(res, contracts['admin/clubs/[id]/photos'].DELETE.response)).toEqual({ photos: [] })
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM club_photos WHERE club_id = ?').bind(clubId).first()).toEqual({ n: 0 })

    const malformed = await invoke(photoDelete, { method: 'DELETE', as: rep, params: { id: clubId }, path: PATH(clubId), body: { id: 'one' } })
    expect(malformed.status).toBe(400)
    await expectContract(malformed, fieldErrorBodySchema)
  })

  it('leaves the club page\'s answer to its own contract with the photos in it', async () => {
    const { clubId, rep } = await club()
    await add(rep, clubId, 'Made up cover')
    const res = await invoke(pageGet, { as: rep, params: { id: clubId } })
    expect(res.status).toBe(200)
    const answer = await expectContract(res, contracts['clubs/[id]/page'].GET.response)
    expect(answer.photos?.map((p) => p.caption)).toEqual(['Made up cover'])
  })
})
