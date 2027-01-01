// functions/utils/news/sync.ts
//
// The Facebook mirror's database half (WS10). It takes the page's recent posts
// as already fetched (the Graph API call is the caller's, so nothing here
// reaches a network) and brings lca_posts into line:
//   - a new post is inserted, source 'facebook', published, slug 'fb-<id>', its
//     first sentence as the title, its text as the summary, its first photo
//     copied to the site's bucket by `copyPhoto` (Graph API picture addresses
//     expire, so the site keeps its own copy);
//   - an edited post's text is updated;
//   - a post is taken off the site only when this fetch's window covered its
//     time, a post older than it came back, and it did not; one older than the
//     window or than the oldest post returned is left alone, since an answer can
//     be short for other reasons than the page having no more posts;
//   - an answer with no posts changes nothing;
//   - a post an admin hid stays hidden, and one promoted keeps its headline;
//   - a second run with the same posts changes nothing.
// With NEWS_MIRROR_ON unset it writes no row at all.
import { NEWS_MIRROR_ON } from './mirror'
import { louisianaToday } from './dates'
import { escapeHtmlText } from '../../../domain/format/html'

export interface MirroredPost {
  /** The Facebook post's id. */
  id: string
  /** What the post says; may be empty for a photo or a shared link. */
  message: string
  /** An ISO time, UTC. */
  createdTime: string
  permalinkUrl: string
  /** The Graph API's picture address, which expires. */
  fullPicture: string | null
}

export interface SyncWindow {
  /** The earliest and latest created_time the fetch asked for, inclusive. */
  since: string
  until: string
}

export interface SyncSummary {
  inserted: number
  updated: number
  removed: number
  restored: number
}

export interface SyncDeps {
  db: D1Database
  posts: readonly MirroredPost[]
  window: SyncWindow
  /** Copies a picture to the site's bucket and answers its own address, or null if it could not. */
  copyPhoto: (url: string, postId: string) => Promise<string | null>
  /** Overrides the constant, for a test of the switch; the worker never sets it. */
  on?: boolean
}

const TITLE_MAX = 120
const SUMMARY_MAX = 500

/**
 * The post's first sentence, cut to a headline's length. A post with no words is "Photo post" when it has a picture and
 * "Post from our Facebook page" when it has none (a shared link or a video).
 */
export function mirroredTitle(message: string, hasPhoto = false): string {
  const flat = message.replace(/\s+/g, ' ').trim()
  if (!flat) return hasPhoto ? 'Photo post' : 'Post from our Facebook page'
  const sentence = /^.{1,}?[.!?](?=\s|$)/.exec(flat)?.[0] ?? flat
  return sentence.length <= TITLE_MAX ? sentence : `${sentence.slice(0, TITLE_MAX - 1).trimEnd()}…`
}

function summaryOf(message: string): string {
  const flat = message.replace(/\s+/g, ' ').trim()
  return flat.length <= SUMMARY_MAX ? flat : `${flat.slice(0, SUMMARY_MAX - 1).trimEnd()}…`
}

/** The text as paragraphs, escaped: a mirrored post's body never carries markup from Facebook. */
function bodyHtml(message: string): string {
  return message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${escapeHtmlText(p).replace(/\n/g, '<br>')}</p>`).join('')
}

export async function syncFacebookPosts(deps: SyncDeps): Promise<SyncSummary> {
  const summary: SyncSummary = { inserted: 0, updated: 0, removed: 0, restored: 0 }
  if (!(deps.on ?? NEWS_MIRROR_ON)) return summary
  if (deps.posts.length === 0) return summary
  const { db } = deps

  const { results: existing } = await db.prepare(
    `SELECT id, facebook_post_id, facebook_created_at, summary, body_html, hidden_at, hidden_by
       FROM lca_posts WHERE source = 'facebook' AND facebook_post_id IS NOT NULL`,
  ).all<{ id: string; facebook_post_id: string; facebook_created_at: string | null; summary: string; body_html: string; hidden_at: string | null; hidden_by: string | null }>()
  const byFacebookId = new Map((existing ?? []).map((r) => [r.facebook_post_id, r]))
  const returned = new Set(deps.posts.map((p) => p.id))

  for (const post of deps.posts) {
    const row = byFacebookId.get(post.id)
    const text = post.message.trim()
    if (!row) {
      const photo = post.fullPicture ? await deps.copyPhoto(post.fullPicture, post.id) : null
      const day = louisianaToday(new Date(post.createdTime))
      await db.prepare(
        `INSERT OR IGNORE INTO lca_posts
           (id, slug, title, summary, body_html, image_url, status, pinned, published_at, source, facebook_post_id, facebook_url, facebook_created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'published', 0, ?, 'facebook', ?, ?, ?)`,
      ).bind(`fb-${post.id}`, `fb-${post.id}`, mirroredTitle(text, post.fullPicture !== null), summaryOf(text), bodyHtml(text), photo, day, post.id, post.permalinkUrl, post.createdTime).run()
      summary.inserted += 1
      continue
    }
    // Edited text updates the row; the headline of a promoted post and the hidden state are an admin's and stay.
    const nextSummary = summaryOf(text)
    const nextBody = bodyHtml(text)
    if (row.summary !== nextSummary || row.body_html !== nextBody) {
      await db.prepare(
        `UPDATE lca_posts SET summary = ?, body_html = ?, updated_at = datetime('now')
          WHERE id = ? AND source = 'facebook'`,
      ).bind(nextSummary, nextBody, row.id).run()
      // A post whose title is still its first sentence follows an edit; a promoted one has an admin's headline.
      await db.prepare(
        `UPDATE lca_posts SET title = ? WHERE id = ? AND promoted_at IS NULL AND title <> ?`,
      ).bind(mirroredTitle(text, post.fullPicture !== null), row.id, mirroredTitle(text, post.fullPicture !== null)).run()
      summary.updated += 1
    }
    // Back on the page after the site had taken it off for being gone: put it back, unless an admin hid it.
    if (row.hidden_at !== null && row.hidden_by === null) {
      await db.prepare(`UPDATE lca_posts SET hidden_at = NULL, updated_at = datetime('now') WHERE id = ?`).bind(row.id).run()
      summary.restored += 1
    }
  }

  // Gone from the page: only a post whose time the fetch covered, and that did not come back. The site takes it off
  // as the system (no hidden_by), so that an admin's own hide is never undone and a post that returns is put back.
  // Nothing older than the oldest post returned is judged, whatever the window asked for.
  const sinceMs = Math.max(Date.parse(deps.window.since), ...deps.posts.map((p) => Date.parse(p.createdTime)).filter(Number.isFinite).sort((a, b) => a - b).slice(0, 1))
  const untilMs = Date.parse(deps.window.until)
  for (const row of existing ?? []) {
    if (returned.has(row.facebook_post_id) || row.hidden_at !== null) continue
    const created = Date.parse(row.facebook_created_at ?? '')
    if (Number.isNaN(created) || Number.isNaN(sinceMs) || Number.isNaN(untilMs) || created < sinceMs || created > untilMs) continue
    await db.prepare(`UPDATE lca_posts SET hidden_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).bind(row.id).run()
    summary.removed += 1
  }
  return summary
}
