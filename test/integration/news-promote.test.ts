// test/integration/news-promote.test.ts
// Content › News (WS10): the list with each post's source and state, and Promote
// to story, Hide and Put back on a mirrored Facebook post. LCA admins only, each
// action audited, Facebook never touched, a refusal for a post that is not a
// mirrored one. Every title and name here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { onRequestGet as listGet } from '../../functions/api/admin/news'
import { onRequestPost as hidePost } from '../../functions/api/admin/news/[id]/hide'
import { onRequestPost as promotePost } from '../../functions/api/admin/news/[id]/promote'
import { onRequestPost as unhidePost } from '../../functions/api/admin/news/[id]/unhide'
import { seedAdmin, seedMember } from './factories'
import { invoke, resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

beforeEach(async () => {
  resetHarness()
  await clearPosts()
  await env.DB.prepare('DELETE FROM admin_audit_log').run()
})

interface Row { id: string; slug: string; title: string; state: string; category: string | null; facebook_url: string | null }
const audit = async () => (await env.DB.prepare(`SELECT action, target_label FROM admin_audit_log ORDER BY created_at, rowid`).all<{ action: string; target_label: string }>()).results ?? []

describe('the list', () => {
  it('names each post a Facebook post, a story or hidden', async () => {
    const admin = await seedAdmin()
    await seedPost({ slug: 'written', title: 'Written here' })
    await seedPost({ slug: 'fb-1', source: 'facebook', facebookId: '1' })
    await seedPost({ slug: 'told', source: 'facebook', facebookId: '2', promoted: true })
    await seedPost({ slug: 'fb-3', source: 'facebook', facebookId: '3', hidden: true })
    const res = await invoke(listGet, { as: admin })
    const rows = (await res.json<{ posts: Row[] }>()).posts
    expect(Object.fromEntries(rows.map((r) => [r.slug, r.state]))).toEqual({ written: 'story', 'fb-1': 'facebook', told: 'story', 'fb-3': 'hidden' })
  })

  it('is closed to a visitor and a plain member', async () => {
    expect((await invoke(listGet)).status).toBe(401)
    expect((await invoke(listGet, { as: await seedMember() })).status).toBe(403)
  })
})

describe('Promote to story', () => {
  it('gives a mirrored post a headline, a category, a page of its own and a record', async () => {
    const admin = await seedAdmin()
    const id = await seedPost({ slug: 'fb-10', source: 'facebook', facebookId: '10', title: 'Open Saturday!' })
    const res = await invoke(promotePost, { method: 'POST', as: admin, params: { id }, body: { title: 'The Fall Open is Saturday', category: 'announcements' } })
    expect(res.status).toBe(200)
    const { post } = await res.json<{ post: Row }>()
    expect(post).toMatchObject({ slug: 'the-fall-open-is-saturday', title: 'The Fall Open is Saturday', category: 'announcements', state: 'story' })
    expect(post.facebook_url).toBe('https://www.facebook.com/example/posts/10')
    const row = await env.DB.prepare('SELECT promoted_at, promoted_by FROM lca_posts WHERE id = ?').bind(id).first<{ promoted_at: string; promoted_by: string }>()
    expect(row?.promoted_by).toBe(admin)
    expect(row?.promoted_at).toBeTruthy()
    expect(await audit()).toEqual([{ action: 'news_promote', target_label: 'The Fall Open is Saturday' }])
  })

  it('is for LCA admins alone, with nothing changed for anyone else', async () => {
    const id = await seedPost({ slug: 'fb-11', source: 'facebook', facebookId: '11', title: 'Keep me' })
    const body = { title: 'A headline', category: 'board' }
    for (const as of [undefined, await seedMember(), await seedMember({ role: 'tournament_director' }), await seedMember({ role: 'lca_observer' })]) {
      const res = await invoke(promotePost, { method: 'POST', params: { id }, body, ...(as ? { as } : {}) })
      expect([401, 403]).toContain(res.status)
    }
    const row = await env.DB.prepare('SELECT title, promoted_at FROM lca_posts WHERE id = ?').bind(id).first<{ title: string; promoted_at: string | null }>()
    expect(row).toEqual({ title: 'Keep me', promoted_at: null })
    expect(await audit()).toEqual([])
  })

  it('refuses a post written here, one already promoted, one hidden, a missing one, and a bad body', async () => {
    const admin = await seedAdmin()
    const written = await seedPost({ slug: 'mine' })
    const told = await seedPost({ slug: 'told-2', source: 'facebook', facebookId: '12', promoted: true })
    const hidden = await seedPost({ slug: 'fb-13', source: 'facebook', facebookId: '13', hidden: true })
    const ok = { title: 'A headline', category: 'results' }
    for (const id of [written, told, hidden]) expect((await invoke(promotePost, { method: 'POST', as: admin, params: { id }, body: ok })).status).toBe(409)
    expect((await invoke(promotePost, { method: 'POST', as: admin, params: { id: 'nope' }, body: ok })).status).toBe(404)
    const open = await seedPost({ slug: 'fb-14', source: 'facebook', facebookId: '14' })
    expect((await invoke(promotePost, { method: 'POST', as: admin, params: { id: open }, body: { title: ' ', category: 'results' } })).status).toBe(400)
    expect((await invoke(promotePost, { method: 'POST', as: admin, params: { id: open }, body: { title: 'x', category: 'weather' } })).status).toBe(400)
    expect((await invoke(promotePost, { method: 'POST', as: admin, params: { id: open }, body: { ...ok, image: 'javascript:alert(1)' } })).status).toBe(400)
  })

  it('gives a second post with the same headline a slug of its own', async () => {
    const admin = await seedAdmin()
    const a = await seedPost({ slug: 'fb-20', source: 'facebook', facebookId: '20' })
    const b = await seedPost({ slug: 'fb-21', source: 'facebook', facebookId: '21' })
    const first = (await (await invoke(promotePost, { method: 'POST', as: admin, params: { id: a }, body: { title: 'Same words', category: 'clubs' } })).json<{ post: Row }>()).post
    const second = (await (await invoke(promotePost, { method: 'POST', as: admin, params: { id: b }, body: { title: 'Same words', category: 'clubs' } })).json<{ post: Row }>()).post
    expect(first.slug).toBe('same-words')
    expect(second.slug).toBe('same-words-2')
  })
})

describe('Hide and Put back', () => {
  it('takes a post off the site and puts it back, once each in the record, and Facebook\'s own row fields stay', async () => {
    const admin = await seedAdmin()
    const id = await seedPost({ slug: 'fb-30', source: 'facebook', facebookId: '30', title: 'A Facebook post' })
    const hid = await invoke(hidePost, { method: 'POST', as: admin, params: { id } })
    expect((await hid.json<{ post: Row }>()).post.state).toBe('hidden')
    const twice = await invoke(hidePost, { method: 'POST', as: admin, params: { id } })
    expect(twice.status).toBe(200)
    expect((await invoke(unhidePost, { method: 'POST', as: admin, params: { id } })).status).toBe(200)
    const back = await env.DB.prepare('SELECT hidden_at, hidden_by, facebook_url FROM lca_posts WHERE id = ?').bind(id).first()
    expect(back).toEqual({ hidden_at: null, hidden_by: null, facebook_url: 'https://www.facebook.com/example/posts/30' })
    expect((await audit()).map((a) => a.action)).toEqual(['news_hide', 'news_unhide'])
  })

  it('is for LCA admins alone and for mirrored posts alone', async () => {
    const id = await seedPost({ slug: 'fb-31', source: 'facebook', facebookId: '31' })
    expect((await invoke(hidePost, { method: 'POST', params: { id } })).status).toBe(401)
    expect((await invoke(hidePost, { method: 'POST', as: await seedMember(), params: { id } })).status).toBe(403)
    const admin = await seedAdmin()
    expect((await invoke(hidePost, { method: 'POST', as: admin, params: { id: await seedPost({ slug: 'mine-2' }) } })).status).toBe(409)
    expect((await invoke(unhidePost, { method: 'POST', as: admin, params: { id: 'nope' } })).status).toBe(404)
    const untouched = await env.DB.prepare('SELECT hidden_at FROM lca_posts WHERE id = ?').bind(id).first<{ hidden_at: string | null }>()
    expect(untouched?.hidden_at).toBeNull()
  })
})
