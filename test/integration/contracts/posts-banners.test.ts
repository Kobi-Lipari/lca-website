// test/integration/contracts/posts-banners.test.ts
// The eleven methods of Admin's News posts and site banners keep their
// contracts (domain/contracts/posts.ts), through the real handlers, for an
// LCA admin with the mail tools' switch unset and for the holder of the Media
// manager seat with it set (decision 107), and a refusal keeps the error
// body's. MAIL_TOOLS_ON is read through a getter on the mocked switches
// module. Every title, word and name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet as bannersGet, onRequestPost as bannerPost } from '../../../functions/api/admin/announcement'
import { onRequestDelete as bannerDelete, onRequestPatch as bannerPatch } from '../../../functions/api/admin/announcement/[id]'
import { onRequestGet as postsGet, onRequestPost as postPost } from '../../../functions/api/admin/posts'
import { onRequestDelete as postDelete, onRequestGet as postGet, onRequestPatch as postPatch } from '../../../functions/api/admin/posts/[id]'
import { onRequestDelete as imageDelete, onRequestPost as imagePost } from '../../../functions/api/admin/posts/[id]/image'
import { MEDIA_MANAGER_SEAT } from '../../../functions/utils/admin/mediaManager'
import { seedAdmin, seedMember, seedSeat } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ toolsOn: false }))
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_TOOLS_ON() {
      return flags.toolsOn
    },
  }
})

beforeEach(() => {
  resetHarness()
  flags.toolsOn = false
})

/** The holder of the Media manager seat, a member's role; the seat is made the first time and a term added after. */
async function seatHolder(): Promise<string> {
  const id = await seedMember({ fullName: 'Player One' })
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(MEDIA_MANAGER_SEAT).first<{ id: string }>()
  if (!seat) await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
  else {
    await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
      .bind(`term-${crypto.randomUUID()}`, seat.id, id).run()
  }
  return id
}

/** Every method in turn, each answer held to its contract. */
async function holdsEveryContract(as: string) {
  const list = await invoke(postsGet, { as })
  expect(list.status).toBe(200)
  await expectContract(list, contracts['admin/posts'].GET.response)

  const made = await invoke(postPost, { method: 'POST', as, body: { title: 'Sample news post', summary: 'Example words.' } })
  expect(made.status).toBe(201)
  const { post } = await expectContract(made, contracts['admin/posts'].POST.response)
  expect(contracts['admin/posts'].POST.request.safeParse({ title: 'Sample news post' }).success).toBe(true)

  const one = await invoke(postGet, { as, params: { id: post.id } })
  await expectContract(one, contracts['admin/posts/[id]'].GET.response)

  const body = { status: 'published', pinned: true, publishedAt: '2026-12-01' }
  expect(contracts['admin/posts/[id]'].PATCH.request.safeParse(body).success).toBe(true)
  const edited = await invoke(postPatch, { method: 'PATCH', as, params: { id: post.id }, body })
  const saved = await expectContract(edited, contracts['admin/posts/[id]'].PATCH.response)
  expect(saved.post.status).toBe('published')

  const picture = await invoke(imagePost, { method: 'POST', as, params: { id: post.id }, rawBody: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) as unknown as string, headers: { 'Content-Type': 'image/jpeg' } })
  expect(picture.status).toBe(200)
  await expectContract(picture, contracts['admin/posts/[id]/image'].POST.response)
  await expectContract(await invoke(imageDelete, { method: 'DELETE', as, params: { id: post.id } }), contracts['admin/posts/[id]/image'].DELETE.response)
  await expectContract(await invoke(postDelete, { method: 'DELETE', as, params: { id: post.id } }), contracts['admin/posts/[id]'].DELETE.response)

  const banners = await invoke(bannersGet, { as })
  await expectContract(banners, contracts['admin/announcement'].GET.response)
  const bannerBody = { message: 'Sample banner words.', tone: 'navy', size: 'compact' }
  expect(contracts['admin/announcement'].POST.request.safeParse(bannerBody).success).toBe(true)
  const banner = await invoke(bannerPost, { method: 'POST', as, body: bannerBody })
  expect(banner.status).toBe(201)
  const { announcement } = await expectContract(banner, contracts['admin/announcement'].POST.response)
  const patched = await invoke(bannerPatch, { method: 'PATCH', as, params: { id: announcement.id }, body: { enabled: false } })
  expect(contracts['admin/announcement/[id]'].PATCH.request.safeParse({ enabled: false }).success).toBe(true)
  await expectContract(patched, contracts['admin/announcement/[id]'].PATCH.response)
  await expectContract(await invoke(bannerDelete, { method: 'DELETE', as, params: { id: announcement.id } }), contracts['admin/announcement/[id]'].DELETE.response)
}

describe('Admin\'s News posts and site banners keep their contracts', () => {
  it('for an LCA admin with the switch unset', async () => {
    await holdsEveryContract(await seedAdmin())
  })

  it('for the holder of the Media manager seat with the switch set', async () => {
    flags.toolsOn = true
    await holdsEveryContract(await seatHolder())
  })

  it('answers a refusal and a missing post with the error body', async () => {
    const holder = await seatHolder()
    const refused = await invoke(postPost, { method: 'POST', as: holder, body: { title: 'Sample news post' } })
    expect(refused.status).toBe(403)
    await expectContract(refused, errorBodySchema)
    flags.toolsOn = true
    const missing = await invoke(postGet, { as: holder, params: { id: 'post-not-there' } })
    expect(missing.status).toBe(404)
    await expectContract(missing, errorBodySchema)
  })

  it('the contract is strict: a key it does not name and a wrong type are refused', () => {
    const post = {
      id: 'post-1', slug: 'sample', title: 'Sample', summary: '', image_url: null, link_url: null, link_label: null,
      status: 'draft', pinned: 0, published_at: null, created_at: '2026-12-01 12:00:00', updated_at: '2026-12-01 12:00:00',
      active_until: null, expired: false,
    }
    const answer = contracts['admin/posts'].GET.response
    expect(answer.safeParse({ posts: [post] }).success).toBe(true)
    // The last day to show is a day, and whether the post expired is true or false (migration 0110).
    expect(answer.safeParse({ posts: [{ ...post, active_until: 'soon' }] }).success).toBe(false)
    expect(answer.safeParse({ posts: [{ ...post, expired: 0 }] }).success).toBe(false)
    expect(answer.safeParse({ posts: [{ ...post, created_by: 'someone' }] }).success).toBe(false)
    expect(answer.safeParse({ posts: [{ ...post, pinned: true }] }).success).toBe(false)
    expect(contracts['admin/posts/[id]'].DELETE.response.safeParse({ success: true, id: 'post-1' }).success).toBe(false)
  })
})
