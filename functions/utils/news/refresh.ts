// functions/utils/news/refresh.ts
//
// The Facebook mirror's caller (WS10). syncFacebookPosts (sync.ts) brings lca_posts into line with posts it is handed;
// this reads the Page's recent posts from the Graph API and hands them over, copying each new post's photo to the
// site's own bucket (Graph picture addresses expire).
//
// Nothing here runs on a schedule of its own. GET /api/news starts it after it has answered, when the mirror is on, and
// at most once every MIRROR_EVERY_SECONDS in a place: a marker in the edge cache says a run was started lately, and is put
// down before the run begins so that a burst of visitors starts one run, not many. Every write the sync makes is safe to
// repeat, so a second place starting a run of its own at the same time changes nothing. A run that cannot read Facebook
// (no token, an expired token, Facebook down), or that reads no posts at all, leaves the rows as they are, and the page
// shows what it had.
//
// The Page's token stays in the function's secrets and is never written to a log or an answer.
import { syncFacebookPosts, type MirroredPost, type SyncSummary } from './sync'
import { NEWS_MIRROR_ON } from './mirror'

export interface MirrorEnv {
  DB: D1Database
  CLUB_LOGOS: R2Bucket
  FACEBOOK_PAGE_TOKEN?: string
  FACEBOOK_PAGE_ID?: string
}

/** How long a place waits before it starts another run. */
export const MIRROR_EVERY_SECONDS = 15 * 60

/** The most posts one run reads: the Page's newest. */
export const MIRROR_LIMIT = 20

/** The longest a picture may be, in bytes, to be copied. */
const MAX_PICTURE_BYTES = 4 * 1024 * 1024

/** How long one picture may take to copy, in milliseconds. */
const PICTURE_TIMEOUT_MS = 5000

const GRAPH_VERSION = 'v27.0'

/** The hosts Facebook serves a post's picture from. */
const PICTURE_HOST = /(^|\.)(fbcdn\.net|fbsbx\.com|facebook\.com|akamaihd\.net)$/i

interface GraphPost {
  id: string
  message?: string
  created_time: string
  permalink_url: string
  full_picture?: string
}

export interface RefreshDeps {
  fetch?: typeof fetch
  cache?: Pick<Cache, 'match' | 'put'>
  now?: number
}

export const MIRROR_MARKER = 'https://news-mirror.invalid/ran'

/** A picture's address as the one the site may fetch: https, and one of Facebook's own hosts. */
export function copyablePicture(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && PICTURE_HOST.test(u.hostname)
  } catch {
    return false
  }
}

/** The key part of a mirrored post's own picture: letters, digits and hyphens, as the picture route accepts. */
export function pictureId(postId: string): string {
  return `fb-${postId.replace(/[^A-Za-z0-9]+/g, '-')}`
}

async function copyPicture(env: MirrorEnv, get: typeof fetch, url: string, postId: string, now: number): Promise<string | null> {
  if (!copyablePicture(url)) return null
  try {
    const res = await get(url, { signal: AbortSignal.timeout(PICTURE_TIMEOUT_MS), redirect: 'manual' })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !type.startsWith('image/')) return null
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PICTURE_BYTES) return null
    const id = pictureId(postId)
    await env.CLUB_LOGOS.put(`posts/${id}.jpg`, bytes, { httpMetadata: { contentType: type } })
    return `/api/post-images/${id}?v=${now}`
  } catch {
    return null
  }
}

/**
 * Reads the Page's newest posts and syncs them. Answers null when it did nothing: the mirror is off, no token is set, a
 * run was started lately in this place, or Facebook could not be read.
 */
export async function refreshMirror(env: MirrorEnv, deps: RefreshDeps = {}): Promise<SyncSummary | null> {
  if (!NEWS_MIRROR_ON) return null
  const token = env.FACEBOOK_PAGE_TOKEN
  const page = env.FACEBOOK_PAGE_ID
  if (!token || !page) return null
  const get = deps.fetch ?? fetch
  const now = deps.now ?? Date.now()
  const cache = deps.cache ?? (typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : undefined)

  if (cache) {
    try {
      if (await cache.match(MIRROR_MARKER)) return null
      await cache.put(MIRROR_MARKER, new Response('1', { headers: { 'Cache-Control': `max-age=${MIRROR_EVERY_SECONDS}` } }))
    } catch {
      // No edge cache here: the run goes ahead, and the sync is safe to repeat.
    }
  }

  let body: { data?: GraphPost[]; error?: unknown }
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(page)}/posts?fields=id,message,created_time,permalink_url,full_picture&limit=${MIRROR_LIMIT}&access_token=${encodeURIComponent(token)}`
    const res = await get(url)
    body = (await res.json()) as typeof body
    if (!res.ok || body.error || !Array.isArray(body.data)) {
      console.error('news mirror: Facebook did not give the posts, status', res.status)
      return null
    }
  } catch {
    console.error('news mirror: could not read a response from Facebook')
    return null
  }

  const posts: MirroredPost[] = body.data!.map((p) => ({
    id: p.id,
    message: p.message ?? '',
    createdTime: p.created_time,
    permalinkUrl: p.permalink_url,
    fullPicture: p.full_picture ?? null,
  }))
  // An answer with no posts is not news that the Page has none: nothing is changed.
  if (posts.length === 0) {
    console.warn('news mirror: Facebook answered with no posts; nothing was changed')
    return null
  }
  // The answer, full or short, says nothing of the posts older than its oldest: a short one may only be missing some.
  const since = posts.map((p) => p.createdTime).sort()[0]
  try {
    return await syncFacebookPosts({
      db: env.DB,
      posts,
      window: { since, until: new Date(now).toISOString() },
      copyPhoto: (url, postId) => copyPicture(env, get, url, postId, now),
    })
  } catch (err) {
    console.error('news mirror: the sync failed', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}
