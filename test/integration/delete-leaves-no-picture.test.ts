// test/integration/delete-leaves-no-picture.test.ts
//
// A deleted member's Board portrait and a deleted club's logo leave the bucket. Both are served from the bucket alone,
// by an address that was public (/api/officer-photos/member-<id>, /api/clubs/<id>/logo), so a file left behind went
// on being served, for a year at a time, after the person or the club was gone. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestDelete as clubDelete } from '../../functions/api/admin/clubs/[id]'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { onRequestGet as logoGet } from '../../functions/api/clubs/[id]/logo'
import { onRequestGet as portraitGet } from '../../functions/api/officer-photos/[key]'
import { seedAdmin, seedClub, seedMember } from './factories'
import { invoke, resetHarness } from './harness'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])

beforeEach(resetHarness)

describe('a delete takes the picture out of the bucket', () => {
  it('a member\'s portrait is no longer served once the member is deleted', async () => {
    const admin = await seedAdmin()
    const member = await seedMember({ fullName: 'Olive Officer' })
    await env.CLUB_LOGOS.put(`officers/member-${member}.jpg`, JPEG, { httpMetadata: { contentType: 'image/jpeg' } })
    expect((await invoke(portraitGet, { params: { key: `member-${member}` } })).status).toBe(200)

    const gone = await invoke(memberDelete, { method: 'DELETE', as: admin, params: { id: member } })
    expect(gone.status, await gone.response.clone().text()).toBe(200)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(member).first()).toBeNull()

    expect(await env.CLUB_LOGOS.head(`officers/member-${member}.jpg`)).toBeNull()
    expect((await invoke(portraitGet, { params: { key: `member-${member}` } })).status).toBe(404)
  })

  it('a club\'s logo is no longer served once the club is deleted, photographs or none', async () => {
    const admin = await seedAdmin()
    const clubId = await seedClub({ name: 'Sample Knights' })
    await env.CLUB_LOGOS.put(`clubs/${clubId}/logo.jpg`, JPEG, { httpMetadata: { contentType: 'image/jpeg' } })
    expect((await invoke(logoGet, { params: { id: clubId } })).status).toBe(200)

    expect((await invoke(clubDelete, { method: 'DELETE', as: admin, params: { id: clubId } })).status).toBe(200)
    expect(await env.CLUB_LOGOS.head(`clubs/${clubId}/logo.jpg`)).toBeNull()
    expect((await invoke(logoGet, { params: { id: clubId } })).status).toBe(404)
  })
})
