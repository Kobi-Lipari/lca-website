// functions/utils/news/admin.ts
//
// Content › News's reads and the three actions on a mirrored Facebook post.
// A post is a Facebook post (mirrored, no page of its own), a story (written
// here, or a mirrored post that was promoted) or hidden (off the site; Facebook
// is untouched and a later sync leaves it hidden).
import { NEWS_CATEGORIES, type NewsCategory } from '../../../domain/news/categories'
import { recordAdminAction } from '../admin/audit'
import type { MemberRow } from '../../types'
import { slugify, uniqueSlug } from '../posts'

export interface AdminNewsRow {
  id: string
  slug: string
  title: string
  summary: string
  image_url: string | null
  category: NewsCategory | null
  source: 'lca' | 'facebook'
  state: 'facebook' | 'story' | 'hidden'
  status: 'draft' | 'published'
  pinned: 0 | 1
  pinned_until: string | null
  published_at: string | null
  facebook_url: string | null
}

interface Row {
  id: string
  slug: string
  title: string
  summary: string
  image_url: string | null
  category: string | null
  source: string
  status: string
  pinned: number
  pinned_until: string | null
  published_at: string | null
  facebook_url: string | null
  promoted_at: string | null
  hidden_at: string | null
}

const COLUMNS = `id, slug, title, summary, image_url, category, source, status, pinned, pinned_until, published_at,
                 facebook_url, promoted_at, hidden_at`

function shape(row: Row): AdminNewsRow {
  const mirrored = row.source === 'facebook'
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    image_url: row.image_url,
    category: (NEWS_CATEGORIES as readonly string[]).includes(row.category ?? '') ? (row.category as NewsCategory) : null,
    source: mirrored ? 'facebook' : 'lca',
    state: row.hidden_at ? 'hidden' : mirrored && !row.promoted_at ? 'facebook' : 'story',
    status: row.status === 'published' ? 'published' : 'draft',
    pinned: row.pinned ? 1 : 0,
    pinned_until: row.pinned_until,
    published_at: row.published_at,
    facebook_url: row.facebook_url,
  }
}

/** Every post, newest first, drafts first, with its source and state. */
export async function listAdminNews(db: D1Database): Promise<AdminNewsRow[]> {
  const { results } = await db.prepare(
    `SELECT ${COLUMNS} FROM lca_posts
      ORDER BY (status = 'draft') DESC, COALESCE(published_at, created_at) DESC, id DESC`,
  ).all<Row>()
  return (results ?? []).map(shape)
}

async function readOne(db: D1Database, id: string): Promise<Row | null> {
  return db.prepare(`SELECT ${COLUMNS} FROM lca_posts WHERE id = ?`).bind(id).first<Row>()
}

export type ActionResult = { ok: true; post: AdminNewsRow } | { ok: false; status: 400 | 404 | 409; error: string }

const NOT_MIRRORED: ActionResult = { ok: false, status: 409, error: 'Only a post from the Facebook page can be changed here.' }

/** A picture's address: one of this site's own paths, or an https address. */
function validImage(image: string): boolean {
  return image.startsWith('/') && !image.startsWith('//') ? true : /^https:\/\/[^\s]+$/.test(image)
}

export async function promotePost(
  db: D1Database,
  actor: MemberRow,
  id: string,
  input: { title: string; category: NewsCategory; image?: string | null },
): Promise<ActionResult> {
  const row = await readOne(db, id)
  if (!row) return { ok: false, status: 404, error: 'Post not found' }
  if (row.source !== 'facebook') return NOT_MIRRORED
  if (row.hidden_at) return { ok: false, status: 409, error: 'Put the post back on the site before giving it a page.' }
  if (row.promoted_at) return { ok: false, status: 409, error: 'This post already has its own page.' }
  const title = input.title.trim()
  if (!title) return { ok: false, status: 400, error: 'A headline is required' }
  if (input.image && !validImage(input.image)) return { ok: false, status: 400, error: 'The picture needs a web address or one of the site’s own paths.' }
  const slug = await uniqueSlug(db, slugify(title), id)
  await db.prepare(
    `UPDATE lca_posts
        SET title = ?, slug = ?, category = ?, image_url = COALESCE(?, image_url), promoted_at = datetime('now'),
            promoted_by = ?, updated_by = ?, updated_at = datetime('now')
      WHERE id = ? AND source = 'facebook' AND promoted_at IS NULL`,
  ).bind(title, slug, input.category, input.image ?? null, actor.id, actor.id, id).run()
  await recordAdminAction(db, actor, { action: 'news_promote', targetLabel: title.slice(0, 80), detail: { postId: id } })
  return { ok: true, post: shape((await readOne(db, id))!) }
}

export async function setHidden(db: D1Database, actor: MemberRow, id: string, hidden: boolean): Promise<ActionResult> {
  const row = await readOne(db, id)
  if (!row) return { ok: false, status: 404, error: 'Post not found' }
  if (row.source !== 'facebook') return NOT_MIRRORED
  if (hidden) {
    await db.prepare(
      `UPDATE lca_posts SET hidden_at = COALESCE(hidden_at, datetime('now')), hidden_by = COALESCE(hidden_by, ?),
              updated_at = datetime('now') WHERE id = ?`,
    ).bind(actor.id, id).run()
  } else {
    await db.prepare(
      `UPDATE lca_posts SET hidden_at = NULL, hidden_by = NULL, updated_at = datetime('now') WHERE id = ?`,
    ).bind(id).run()
  }
  if ((row.hidden_at !== null) !== hidden) {
    await recordAdminAction(db, actor, { action: hidden ? 'news_hide' : 'news_unhide', targetLabel: row.title.slice(0, 80), detail: { postId: id } })
  }
  return { ok: true, post: shape((await readOne(db, id))!) }
}
