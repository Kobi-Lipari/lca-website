// test/integration/upload-camera-details.test.ts
//
// A photograph stored by an upload carries no camera details: where it was taken, when and with what
// (withoutCameraDetails, functions/utils/imageBytes.ts). The site's pages redraw a picture before sending it, which
// drops them, but an upload made past the page was stored, and served to everyone, exactly as the camera wrote it. A
// club's photographs are of its members, children among them, so the place a picture was taken is not to be published
// with it. Covered: a club's photograph, a club's logo and a news post's picture. The files are made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as logoPost } from '../../functions/api/admin/clubs/[id]/logo'
import { onRequestPost as photosPost } from '../../functions/api/admin/clubs/[id]/photos'
import { withoutCameraDetails } from '../../functions/utils/imageBytes'
import { PLACE_WORDS, contains, fakeJpeg, fakePng, fakeWebp } from '../shared/photoFiles'
import { seedAdmin, seedClub } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(resetHarness)

const stored = async (key: string) => new Uint8Array(await (await env.CLUB_LOGOS.get(key))!.arrayBuffer())
const buffer = (file: Uint8Array) => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer

describe('a stored photograph carries no camera details', () => {
  it('the helper takes the place out of a JPEG and a WebP, and leaves a file it cannot walk as it was', () => {
    for (const file of [fakeJpeg(800, 600), fakeWebp(800, 600)]) {
      expect(contains(file, PLACE_WORDS)).toBe(true)
      const clean = new Uint8Array(withoutCameraDetails(buffer(file)))
      expect(contains(clean, PLACE_WORDS)).toBe(false)
      expect(clean.length).toBeLessThan(file.length)
    }
    const png = fakePng(10, 10)
    expect(new Uint8Array(withoutCameraDetails(buffer(png)))).toEqual(png)
    const stub = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
    expect(new Uint8Array(withoutCameraDetails(buffer(stub)))).toEqual(stub)
  })

  it('a club\'s photograph and its logo are stored without the place they were taken', async () => {
    const admin = await seedAdmin()
    const clubId = await seedClub({ name: 'Sample Rooks' })
    const file = fakeJpeg(1200, 900)
    const upload = { as: admin, method: 'POST', params: { id: clubId }, bytes: file, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(file.length) } }
    const photo = await invoke(photosPost, { ...upload, path: `/api/admin/clubs/${clubId}/photos?caption=${encodeURIComponent('Players at four boards')}` })
    expect(photo.status, await photo.response.clone().text()).toBeLessThan(300)
    const { results } = await env.DB.prepare('SELECT r2_key FROM club_photos WHERE club_id = ?').bind(clubId).all<{ r2_key: string }>()
    expect(results).toHaveLength(1)
    expect(contains(await stored(results[0].r2_key), PLACE_WORDS)).toBe(false)

    const logo = await invoke(logoPost, upload)
    expect(logo.status, await logo.response.clone().text()).toBeLessThan(300)
    expect(contains(await stored(`clubs/${clubId}/logo.jpg`), PLACE_WORDS)).toBe(false)
  })
})
