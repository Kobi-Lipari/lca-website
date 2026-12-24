// test/integration/posts-mail-tools.test.ts
//
// The mail tools' News posts and site banners (decision 107, decision 17's
// scope): the eleven methods of functions/api/admin/posts.ts, posts/[id].ts,
// posts/[id]/image.ts, announcement.ts and announcement/[id].ts, through the
// real handlers, the real guards (requirePostReader and requirePostWriter in
// functions/utils/auth.ts) and the real seat read, on the database every
// integration test builds from the migrations. MAIL_TOOLS_ON is read through
// a getter on the mocked functions/utils/mail/switches, set before every
// case, so no value the code ships with decides one.
//
// - Off: each kind of caller gets today's answer from every method: an LCA
//   admin with a second factor writes, one without it gets the 403 with
//   mfaRequired, an LCA Observer or officer reads and is refused each change,
//   the holder of the Media manager seat whose role Admin does not let in is
//   refused even the reads, a member is refused, and a person signed out gets
//   401; and no change writes an Admin activity row.
// - On: an LCA admin and the seat's holder, whatever their role, create,
//   edit, publish, picture and delete posts and banners, with no second
//   factor asked of the holder (decision 82), and each creation, publishing
//   and deletion writes one Admin activity row in the name of whoever made
//   it; an LCA Observer or officer without the seat still reads and is still
//   refused each change; a member, a club rep and a director without the seat
//   are refused; an LCA admin without a second factor is still asked for one;
//   and a seat whose term has ended counts for nothing at the next request.
// Every name, title and word here is made up but the seat's own, "Media
// manager", whose link name the code keys on.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as bannersGet, onRequestPost as bannerPost } from '../../functions/api/admin/announcement'
import { onRequestDelete as bannerDelete, onRequestPatch as bannerPatch } from '../../functions/api/admin/announcement/[id]'
import { onRequestGet as postsGet, onRequestPost as postPost } from '../../functions/api/admin/posts'
import { onRequestDelete as postDelete, onRequestGet as postGet, onRequestPatch as postPatch } from '../../functions/api/admin/posts/[id]'
import { onRequestDelete as imageDelete, onRequestPost as imagePost } from '../../functions/api/admin/posts/[id]/image'
import { BANNER_LINK_REFUSAL } from '../../functions/api/admin/announcement'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { POSTS_SECOND_FACTOR } from '../../functions/utils/auth'
import { seedAdmin, seedClub, seedMember, seedSeat } from './factories'
import { invoke, resetHarness, type Aal } from './harness'
import { countingDb } from './mailRuns'

const flags = vi.hoisted(() => ({ toolsOn: false }))
/** The media manager's second-factor constant: null reads the real one (it ships unset); one case sets it. */
const turned = vi.hoisted(() => ({ mediaManager: null as boolean | null }))
vi.mock('../../domain/mail/senders', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../domain/mail/senders')>()
  return {
    ...real,
    get MEDIA_MANAGER_NEEDS_SECOND_FACTOR() {
      return turned.mediaManager ?? real.MEDIA_MANAGER_NEEDS_SECOND_FACTOR
    },
  }
})
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_TOOLS_ON() {
      return flags.toolsOn
    },
  }
})

type Handler = Parameters<typeof invoke>[0]
const ADMIN_SECOND_FACTOR = 'Two-factor authentication is required for admin access. Set it up in your account security settings.'
const FORBIDDEN = { error: 'Forbidden' }
const POST_ACTIONS = ['post_create', 'post_publish', 'post_delete', 'banner_create', 'banner_publish', 'banner_delete']

let seq = 0
const address = (name: string) => `${name}-${++seq}@tools.test.lca`
const member = (role?: string, clubId?: string) => seedMember({ fullName: 'Player One', email: address(role ?? 'member'), role, clubId })

/** A member who holds the Media manager seat now, with the role given; the seat is made once a case, and a term added for each holder. */
async function holder(role?: string, clubId?: string): Promise<string> {
  const id = await member(role, clubId)
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(MEDIA_MANAGER_SEAT).first<{ id: string }>()
  if (!seat) {
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
    return id
  }
  await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
    .bind(`term-sample-${++seq}`, seat.id, id).run()
  return id
}

/** A post written straight into its table, as an admin's draft would stand. */
async function seedPost(status: 'draft' | 'published' = 'draft'): Promise<string> {
  const id = `post-sample-${++seq}`
  await env.DB.prepare(
    `INSERT INTO lca_posts (id, slug, title, summary, status, published_at) VALUES (?, ?, 'Sample post', 'Example words.', ?, ?)`,
  ).bind(id, `sample-post-${seq}`, status, status === 'published' ? '2026-11-30' : null).run()
  return id
}

/** A banner written straight into its table, turned off. */
async function seedBanner(): Promise<string> {
  const id = `ann-sample-${++seq}`
  await env.DB.prepare(`INSERT INTO site_announcements (id, enabled, message) VALUES (?, 0, 'Sample banner words.')`).bind(id).run()
  return id
}

/** The Admin activity rows for posts and banners, oldest first. */
async function postRows() {
  const { results } = await env.DB.prepare(
    `SELECT actor_id, action, target_label, detail FROM admin_audit_log WHERE action IN (${POST_ACTIONS.map(() => '?').join(', ')}) ORDER BY rowid`,
  ).bind(...POST_ACTIONS).all<{ actor_id: string; action: string; target_label: string; detail: string }>()
  return results
}

/** Every one of the eleven methods, each against its own fresh post or banner, with the caller and level given. */
async function everyMethod(as: string | undefined, aal: Aal = 'aal2') {
  const call = async (handler: Handler, options: Parameters<typeof invoke>[1]) => {
    const res = await invoke(handler, { ...options, as, aal })
    return { status: res.status, body: await res.json<Record<string, unknown>>() }
  }
  const image = { method: 'POST', rawBody: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) as unknown as string, headers: { 'Content-Type': 'image/jpeg' } }
  return {
    'GET posts': await call(postsGet, {}),
    'POST posts': await call(postPost, { method: 'POST', body: { title: 'Sample news post' } }),
    'GET posts/[id]': await call(postGet, { params: { id: await seedPost() } }),
    'PATCH posts/[id]': await call(postPatch, { method: 'PATCH', params: { id: await seedPost() }, body: { title: 'Sample post again' } }),
    'DELETE posts/[id]': await call(postDelete, { method: 'DELETE', params: { id: await seedPost() } }),
    'POST posts/[id]/image': await call(imagePost, { ...image, params: { id: await seedPost() } }),
    'DELETE posts/[id]/image': await call(imageDelete, { method: 'DELETE', params: { id: await seedPost() } }),
    'GET announcement': await call(bannersGet, {}),
    'POST announcement': await call(bannerPost, { method: 'POST', body: { message: 'Sample banner words.' } }),
    'PATCH announcement/[id]': await call(bannerPatch, { method: 'PATCH', params: { id: await seedBanner() }, body: { message: 'Other sample words.' } }),
    'DELETE announcement/[id]': await call(bannerDelete, { method: 'DELETE', params: { id: await seedBanner() } }),
  }
}

const READS = ['GET posts', 'GET posts/[id]', 'GET announcement'] as const
const WRITES = [
  'POST posts', 'PATCH posts/[id]', 'DELETE posts/[id]', 'POST posts/[id]/image', 'DELETE posts/[id]/image',
  'POST announcement', 'PATCH announcement/[id]', 'DELETE announcement/[id]',
] as const
const ADMITTED: Record<(typeof READS | typeof WRITES)[number], number> = {
  'GET posts': 200, 'POST posts': 201, 'GET posts/[id]': 200, 'PATCH posts/[id]': 200, 'DELETE posts/[id]': 200,
  'POST posts/[id]/image': 200, 'DELETE posts/[id]/image': 200, 'GET announcement': 200, 'POST announcement': 201,
  'PATCH announcement/[id]': 200, 'DELETE announcement/[id]': 200,
}

type Answers = Awaited<ReturnType<typeof everyMethod>>
function expectAdmitted(answers: Answers, names: readonly (keyof Answers)[], who: string) {
  for (const name of names) expect(answers[name].status, `${who}: ${name}`).toBe(ADMITTED[name])
}
function expectRefused(answers: Answers, names: readonly (keyof Answers)[], who: string, body: Record<string, unknown> = FORBIDDEN, status = 403) {
  for (const name of names) expect(answers[name], `${who}: ${name}`).toEqual({ status, body })
}

beforeEach(async () => {
  resetHarness()
  flags.toolsOn = false
  turned.mediaManager = null
  await env.DB.prepare('DELETE FROM admin_audit_log').run()
})

describe('with the mail tools off, every method answers as before', () => {
  it('lets an LCA admin with a second factor do everything, and asks one without it for a second factor', async () => {
    const admin = await seedAdmin()
    expectAdmitted(await everyMethod(admin), [...READS, ...WRITES], 'admin')
    expectRefused(await everyMethod(admin, 'aal1'), [...READS, ...WRITES], 'admin without a second factor', { error: ADMIN_SECOND_FACTOR, mfaRequired: true })
  })

  it('lets an LCA Observer and an LCA officer read and refuses them each change', async () => {
    for (const role of ['lca_observer', 'lca_officer']) {
      const answers = await everyMethod(await member(role))
      expectAdmitted(answers, READS, role)
      expectRefused(answers, WRITES, role)
    }
  })

  it('refuses the Media manager seat\'s holder whose role Admin does not let in, even the reads, and lets one who is an LCA Observer read only', async () => {
    expectRefused(await everyMethod(await holder()), [...READS, ...WRITES], 'seat holder')
    const observer = await everyMethod(await holder('lca_observer'))
    expectAdmitted(observer, READS, 'observer holding the seat')
    expectRefused(observer, WRITES, 'observer holding the seat')
  })

  it('refuses a member and answers 401 to a person signed out', async () => {
    expectRefused(await everyMethod(await member()), [...READS, ...WRITES], 'member')
    expectRefused(await everyMethod(undefined), [...READS, ...WRITES], 'signed out', { error: 'Unauthorized' }, 401)
  })

  it('reads nothing more than before: an edit and a delete each run the statements they ran', async () => {
    const admin = await seedAdmin()
    const counted = async (handler: Handler, options: Parameters<typeof invoke>[1]) => {
      const { db, ran } = countingDb()
      await invoke(handler, { ...options, as: admin, env: { DB: db } })
      return ran.map((r) => r.sql.replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' '))
    }
    const edit = await counted(postPatch, { method: 'PATCH', params: { id: await seedPost() }, body: { status: 'published' } })
    expect(edit.filter((sql) => sql.startsWith('SELECT status'))).toEqual([])
    const gone = await counted(postDelete, { method: 'DELETE', params: { id: await seedPost() } })
    expect(gone.filter((sql) => sql.startsWith('SELECT title'))).toEqual([])
    const banner = await counted(bannerDelete, { method: 'DELETE', params: { id: await seedBanner() } })
    expect(banner.filter((sql) => sql.startsWith('SELECT message'))).toEqual([])
    expect(banner.filter((sql) => !sql.startsWith('SELECT * FROM'))).toEqual(['DELETE FROM site_announcements'])
  })

  it('takes a banner link of any kind, as before', async () => {
    const admin = await seedAdmin()
    const made = await invoke(bannerPost, { method: 'POST', as: admin, body: { message: 'Sample banner words.', linkLabel: 'Sample', linkUrl: '//other.example' } })
    expect(made.status).toBe(201)
  })

  it('writes no Admin activity row for any creation, publishing or deletion', async () => {
    const admin = await seedAdmin()
    await everyMethod(admin)
    const made = await invoke(postPost, { method: 'POST', as: admin, body: { title: 'Sample news post', summary: 'Example words.', status: 'published' } })
    expect(made.status).toBe(201)
    expect(await postRows()).toEqual([])
  })
})

describe('with the mail tools on', () => {
  beforeEach(() => {
    flags.toolsOn = true
  })

  it('lets the Media manager seat\'s holder do everything, whatever their role, with no second factor asked', async () => {
    const club = await seedClub({ name: 'Example Chess Club' })
    for (const role of ['member', 'lca_observer', 'lca_officer', 'tournament_director']) {
      const id = await holder(role)
      expectAdmitted(await everyMethod(id), [...READS, ...WRITES], `seat holder, ${role}`)
      expectAdmitted(await everyMethod(id, 'aal1'), [...READS, ...WRITES], `seat holder, ${role}, without a second factor`)
    }
    const rep = await holder('club_rep', club)
    expectAdmitted(await everyMethod(rep), [...READS, ...WRITES], 'seat holder, club_rep')
  })

  it('still lets an LCA admin do everything, and still asks one without a second factor for it', async () => {
    const admin = await seedAdmin()
    expectAdmitted(await everyMethod(admin), [...READS, ...WRITES], 'admin')
    expectRefused(await everyMethod(admin, 'aal1'), [...READS, ...WRITES], 'admin without a second factor', { error: ADMIN_SECOND_FACTOR, mfaRequired: true })
  })

  it('keeps everyone else where they were: an observer or officer reads only, a member, rep and director are refused, signed out is 401', async () => {
    for (const role of ['lca_observer', 'lca_officer']) {
      const answers = await everyMethod(await member(role))
      expectAdmitted(answers, READS, role)
      expectRefused(answers, WRITES, role)
    }
    const club = await seedClub({ name: 'Example Chess Club' })
    for (const id of [await member(), await member('club_rep', club), await member('tournament_director')]) {
      expectRefused(await everyMethod(id), [...READS, ...WRITES], 'no seat')
    }
    expectRefused(await everyMethod(undefined), [...READS, ...WRITES], 'signed out', { error: 'Unauthorized' }, 401)
  })

  it('reads the seat at each request: a term ended between two calls counts for nothing', async () => {
    const id = await holder()
    expect((await invoke(postsGet, { as: id })).status).toBe(200)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(id).run()
    const after = await invoke(postPost, { method: 'POST', as: id, body: { title: 'Sample news post' } })
    expect(after.status).toBe(403)
    expect(await after.json()).toEqual(FORBIDDEN)
  })

  it('writes one Admin activity row for each creation, publishing and deletion of a post, by the seat\'s holder and by an LCA admin', async () => {
    for (const actor of [await holder(), await seedAdmin()]) {
      await env.DB.prepare('DELETE FROM admin_audit_log').run()
      const made = await invoke(postPost, { method: 'POST', as: actor, body: { title: 'Sample news post', summary: 'Example words.' } })
      const { id } = (await made.json<{ post: { id: string } }>()).post
      await invoke(postPatch, { method: 'PATCH', as: actor, params: { id }, body: { summary: 'Other example words.' } })
      await invoke(postPatch, { method: 'PATCH', as: actor, params: { id }, body: { status: 'published' } })
      await invoke(postPatch, { method: 'PATCH', as: actor, params: { id }, body: { title: 'Sample news post, changed' } })
      await invoke(postDelete, { method: 'DELETE', as: actor, params: { id } })
      expect(await postRows()).toEqual([
        { actor_id: actor, action: 'post_create', target_label: 'Sample news post', detail: JSON.stringify({ postId: id }) },
        { actor_id: actor, action: 'post_publish', target_label: 'Sample news post', detail: JSON.stringify({ postId: id }) },
        { actor_id: actor, action: 'post_delete', target_label: 'Sample news post, changed', detail: JSON.stringify({ postId: id }) },
      ])
    }
  })

  it('writes both rows for a post created published, and none for a refused change', async () => {
    const id = await holder()
    const made = await invoke(postPost, { method: 'POST', as: id, body: { title: 'Sample notice', summary: 'Example words.', status: 'published' } })
    expect(made.status).toBe(201)
    expect((await postRows()).map((r) => r.action)).toEqual(['post_create', 'post_publish'])
    const refused = await invoke(postPost, { method: 'POST', as: await member(), body: { title: 'Sample notice two' } })
    expect(refused.status).toBe(403)
    const missing = await invoke(postDelete, { method: 'DELETE', as: id, params: { id: 'post-not-there' } })
    expect(missing.status).toBe(404)
    expect((await postRows()).map((r) => r.action)).toEqual(['post_create', 'post_publish'])
  })

  it('writes one row for each creation, turning on and deletion of a banner, by the seat\'s holder and by an LCA admin', async () => {
    for (const actor of [await holder(), await seedAdmin()]) {
      await env.DB.prepare('DELETE FROM admin_audit_log').run()
      const made = await invoke(bannerPost, { method: 'POST', as: actor, body: { message: 'Sample banner words.', enabled: false } })
      const { id } = (await made.json<{ announcement: { id: string } }>()).announcement
      await invoke(bannerPatch, { method: 'PATCH', as: actor, params: { id }, body: { enabled: true } })
      await invoke(bannerPatch, { method: 'PATCH', as: actor, params: { id }, body: { message: 'Other sample words.' } })
      await invoke(bannerDelete, { method: 'DELETE', as: actor, params: { id } })
      expect(await postRows()).toEqual([
        { actor_id: actor, action: 'banner_create', target_label: 'Sample banner words.', detail: JSON.stringify({ bannerId: id }) },
        { actor_id: actor, action: 'banner_publish', target_label: 'Sample banner words.', detail: JSON.stringify({ bannerId: id }) },
        { actor_id: actor, action: 'banner_delete', target_label: 'Other sample words.', detail: JSON.stringify({ bannerId: id }) },
      ])
    }
  })

  it('holds a banner\'s link to a page on this site or an http, https or mailto address, for the seat holder and an LCA admin alike', async () => {
    for (const actor of [await holder(), await seedAdmin()]) {
      for (const linkUrl of ['javascript:alert(1)', '//other.example', '/\\other.example', 'data:text/html,sample']) {
        const made = await invoke(bannerPost, { method: 'POST', as: actor, body: { message: 'Sample banner words.', linkLabel: 'Sample', linkUrl } })
        expect({ linkUrl, status: made.status, body: await made.json() }).toEqual({ linkUrl, status: 400, body: { error: BANNER_LINK_REFUSAL } })
      }
      const id = await seedBanner()
      const patched = await invoke(bannerPatch, { method: 'PATCH', as: actor, params: { id }, body: { linkUrl: 'javascript:alert(1)' } })
      expect(patched.status).toBe(400)
      for (const linkUrl of ['/membership', 'https://example.org/page', 'mailto:sample@example.org']) {
        const made = await invoke(bannerPost, { method: 'POST', as: actor, body: { message: 'Sample banner words.', linkLabel: 'Sample', linkUrl } })
        expect(made.status, linkUrl).toBe(201)
      }
    }
  })

  it('asks the seat holder for a second factor, in words of its own, only while the media manager\'s constant is set', async () => {
    turned.mediaManager = true
    const id = await holder()
    const refused = await invoke(postPost, { method: 'POST', as: id, aal: 'aal1', body: { title: 'Sample news post' } })
    expect({ status: refused.status, body: await refused.json() }).toEqual({ status: 403, body: { error: POSTS_SECOND_FACTOR, mfaRequired: true } })
    expect((await invoke(postsGet, { as: id, aal: 'aal1' })).status).toBe(403)
    expect((await invoke(postPost, { method: 'POST', as: id, aal: 'aal2', body: { title: 'Sample news post' } })).status).toBe(201)
  })

  it('writes both rows for a banner created turned on', async () => {
    const id = await holder()
    expect((await invoke(bannerPost, { method: 'POST', as: id, body: { message: 'Sample banner words.' } })).status).toBe(201)
    expect((await postRows()).map((r) => r.action)).toEqual(['banner_create', 'banner_publish'])
  })
})
