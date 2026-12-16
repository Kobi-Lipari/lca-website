// test/integration/member-delete-news.test.ts
// DELETE /api/admin/members/[id] for a member who gave a Facebook post its own page or hid one (WS10): the account goes,
// the story keeps its date and loses the name, and a post the admin hid stays hidden, now in the name of the admin who
// deleted, so a later sync never mistakes it for one the site took off by itself. Every name and post here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { syncFacebookPosts } from '../../functions/utils/news/sync'
import { seedAdmin, seedMember } from './factories'
import { invoke, resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

beforeEach(async () => {
  resetHarness()
  await clearPosts()
})

describe('deleting an admin who promoted or hid a Facebook post', () => {
  it('clears promoted_by, keeps the story and its date, and gives the hide to the admin who deletes', async () => {
    const deleter = await seedAdmin()
    const gone = await seedMember({ role: 'lca_admin', fullName: 'Player Five', email: 'player.five@example.org' })
    const promoted = await seedPost({ slug: 'a-story', source: 'facebook', facebookId: '501', promoted: true, title: 'A story' })
    const hidden = await seedPost({ slug: 'fb-502', source: 'facebook', facebookId: '502', hidden: true, hiddenBy: gone })
    await env.DB.prepare('UPDATE lca_posts SET promoted_by = ? WHERE id = ?').bind(gone, promoted).run()

    const res = await invoke(memberDelete, { method: 'DELETE', as: deleter, params: { id: gone } })
    expect(res.status).toBe(200)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(gone).first()).toBeNull()
    expect(await env.DB.prepare('SELECT title, promoted_by, promoted_at IS NOT NULL AS page FROM lca_posts WHERE id = ?').bind(promoted).first())
      .toEqual({ title: 'A story', promoted_by: null, page: 1 })
    expect(await env.DB.prepare('SELECT hidden_by, hidden_at IS NOT NULL AS off FROM lca_posts WHERE id = ?').bind(hidden).first())
      .toEqual({ hidden_by: deleter, off: 1 })

    // The post comes back from Facebook; it stays hidden, as an admin's hide does.
    await syncFacebookPosts({
      db: env.DB, on: true, window: { since: '2026-01-01T00:00:00Z', until: '2026-12-31T00:00:00Z' }, copyPhoto: async () => null,
      posts: [{ id: '502', message: 'Still here.', createdTime: '2026-10-01T12:00:00Z', permalinkUrl: 'https://example.org/p/502', fullPicture: null }],
    })
    expect(await env.DB.prepare('SELECT hidden_at IS NOT NULL AS off FROM lca_posts WHERE id = ?').bind(hidden).first()).toEqual({ off: 1 })
  })
})
