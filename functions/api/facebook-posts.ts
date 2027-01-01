// functions/api/facebook-posts.ts
//
// GET /api/facebook-posts?limit=6
//
// Server-side proxy to the Facebook Graph API. The Page Access Token
// never touches the client — it's read here from a Cloudflare secret
// and the response is our own clean JSON shape.
//
// FALLBACK BEHAVIOR: every successful fetch that holds a post is saved into
// the facebook_feed_cache D1 table. If the live Graph API call ever fails —
// token expired, rate limited, Facebook down, network error — we serve
// the last known-good cached posts instead of an error, so the feed
// never goes visibly blank just because of a transient (or token-expiry)
// hiccup. Only returns an actual error if there's also nothing cached yet.

import { pictureExpired } from "../../domain/news/pictureExpiry";

interface Env {
  DB: D1Database
  FACEBOOK_PAGE_TOKEN: string
  FACEBOOK_PAGE_ID: string
}

interface GraphPost {
  id: string
  message?: string
  created_time: string
  permalink_url: string
  full_picture?: string
  /** A shared link / video: its title and where it points; an album's photos are its subattachments. */
  attachments?: { data?: GraphAttachment[] }
}

interface GraphAttachment {
  title?: string
  url?: string
  unshimmed_url?: string
  type?: string
  media?: { image?: { src?: string } }
  subattachments?: { data?: Array<{ type?: string; media?: { image?: { src?: string } } }> }
}

interface GraphPostsResponse {
  data: GraphPost[]
  error?: { message: string; code: number }
}

export interface FacebookFeedPost {
  id: string
  message: string
  createdAt: string
  permalinkUrl: string
  imageUrl: string | null
  /** Title of the shared link or video, when the post shares one. */
  linkTitle?: string | null
  /** Where the shared link points (not the Facebook permalink). */
  linkUrl?: string | null
  /** An album's pictures over https, the first first, when the post has two or more (four at most): the feed's gallery card. */
  images?: string[]
  /** The post is a video, so its card marks the picture as one. */
  video?: boolean
}

/** The most pictures of one album that are kept, as many as a gallery card shows. */
const ALBUM_PICTURES = 4;

function isHttps(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** An album's pictures (each item's own, or a video item's cover), over https, four at most. */
export function albumPictures(attachments: GraphAttachment[] | undefined): string[] {
  const items = attachments?.flatMap((a) => a.subattachments?.data ?? []) ?? [];
  const found = items.map((i) => i.media?.image?.src).filter(isHttps);
  return [...new Set(found)].slice(0, ALBUM_PICTURES);
}

/** A post Facebook calls a video: its own upload or a live video, not a shared link to one. */
export function isVideoPost(attachments: GraphAttachment[] | undefined): boolean {
  return (attachments ?? []).some((a) => typeof a.type === "string" && /^(video|animated_image_video)/.test(a.type));
}

/**
 * A saved post with the pictures whose addresses have stopped working taken out (Facebook's picture addresses carry
 * the time they expire, and a saved copy can be older than that), so the page never asks for one and gets a 403.
 */
export function withoutExpiredPictures(post: FacebookFeedPost, now: number = Date.now()): FacebookFeedPost {
  const live = (src: string) => !pictureExpired(src, now);
  const next: FacebookFeedPost = { ...post, imageUrl: post.imageUrl && live(post.imageUrl) ? post.imageUrl : null };
  if (post.images) {
    const images = post.images.filter(live);
    if (images.length > 1) next.images = images;
    else delete next.images;
  }
  return next;
}

const GRAPH_VERSION = "v27.0";

/**
 * The title Facebook gives a shared post it will not show to apps — a share
 * of a personal profile's post, a group post, or something since deleted.
 * Such a post has no text or picture we can use, only this placeholder.
 */
const UNAVAILABLE_TITLE = /^(this )?content (isn.t|is not|not) available/i;
const URL_RE = /https?:\/\/\S+/g;

/** Asked for extra so that skipping unusable posts still fills the feed. */
const OVERFETCH = 3;
// Edge cache (Cloudflare CDN) — short-lived, just avoids hitting Facebook
// on every page load under normal conditions.
const CACHE_MAX_AGE_SECONDS = 1800;

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;

  if (!env.FACEBOOK_PAGE_TOKEN || !env.FACEBOOK_PAGE_ID) {
    return await servedFromCacheOrError(env, "Facebook feed is not configured");
  }

  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get("limit"));

  // A kept copy a few minutes old is answered as it is, and Facebook is not asked. Anyone can ask this address as
  // often as they like, with any query, and each ask once went to Facebook with the page's key: enough of them use
  // up what Facebook allows the page in an hour, and the feed then stays old for every visitor.
  const fresh = await freshCopy(env);
  if (fresh) {
    return new Response(JSON.stringify({ posts: fresh.slice(0, limit) }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_MAX_AGE_SECONDS}` },
    });
  }

  // attachments gives a shared link's title, so a post that is only a URL
  // can show "Watch: <video title>" instead of the raw URL. If Facebook ever
  // refuses that field, the request is retried without it rather than
  // losing the whole feed.
  const baseFields = "id,message,created_time,permalink_url,full_picture";
  const graphUrl = (fields: string) =>
    `https://graph.facebook.com/${GRAPH_VERSION}/${env.FACEBOOK_PAGE_ID}/posts` +
    `?fields=${fields}&limit=${Math.min(MAX_LIMIT * OVERFETCH, 100)}&access_token=${env.FACEBOOK_PAGE_TOKEN}`;

  let graphResponse: Response;
  let body: GraphPostsResponse;
  try {
    graphResponse = await fetch(graphUrl(`${baseFields},attachments{title,url,unshimmed_url,type,subattachments.limit(${ALBUM_PICTURES}){type,media}}`));
    body = await graphResponse.json();
    if (!graphResponse.ok || body.error) {
      graphResponse = await fetch(graphUrl(baseFields));
      body = await graphResponse.json();
    }
  } catch (err) {
    console.error("facebook-posts: could not read a response from Facebook", err);
    return await servedFromCacheOrError(env, "Could not reach Facebook");
  }

  if (!graphResponse.ok || body.error) {
    // Covers rate limiting, an expired/invalid token, permission errors, etc.
    console.error("facebook-posts: Graph API error, falling back to cache:", body.error);
    return await servedFromCacheOrError(env, "Could not load Facebook posts");
  }

  const kept: FacebookFeedPost[] = (body.data || [])
    .map((p) => {
      const link = p.attachments?.data?.find(
        (a) => (a.title && !UNAVAILABLE_TITLE.test(a.title)) || a.unshimmed_url || a.url,
      )
      const post: FacebookFeedPost = {
        id: p.id,
        message: p.message ?? "",
        createdAt: p.created_time,
        permalinkUrl: p.permalink_url,
        imageUrl: p.full_picture ?? null,
        linkTitle: link?.title ?? null,
        linkUrl: link?.unshimmed_url ?? link?.url ?? null,
      }
      // An album's pictures, sent only when there are two or more; a video, marked. Neither is sent otherwise, so a
      // post's answer is as it was before them.
      const images = albumPictures(p.attachments?.data)
      if (images.length > 1) post.images = images
      if (isVideoPost(p.attachments?.data)) post.video = true
      return post
    })
    // Skip posts with nothing to show: a share Facebook won't reveal has no
    // text, no picture and only a placeholder title. Photo posts (with or
    // without a caption) and shared links we can name all stay.
    .filter((p) => p.message.replace(URL_RE, "").trim() || p.linkTitle || p.linkUrl || p.imageUrl)
    .slice(0, MAX_LIMIT);
  // Facebook is always asked for the most, and the most is kept: the copy every visitor falls back on never
  // depends on the number one visitor asked for (?limit=1 once left a kept copy of one post).
  const posts = kept.slice(0, limit);

  // An answer with nothing to show never takes the place of the kept copy: the kept one is answered, as when Facebook
  // cannot be read, and Facebook is asked again soon. With no kept copy there is nothing to lose, and the answer is empty.
  if (kept.length === 0) {
    console.warn("facebook-posts: Facebook answered with no posts to show; the kept copy was left as it is");
    const fallback = await servedFromCacheOrError(env, "Could not load Facebook posts");
    if (fallback.ok) return fallback;
    return new Response(JSON.stringify({ posts }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
    });
  }

  // Live fetch succeeded — persist it as the new fallback for next time.
  try {
    await env.DB.prepare(
      `UPDATE facebook_feed_cache SET posts_json = ?, cached_at = datetime('now') WHERE id = 1`
    ).bind(JSON.stringify(kept)).run();
  } catch (err) {
    // Don't fail the request just because the cache write failed — the
    // user still gets fresh, correct data this time either way.
    console.error("facebook-posts: failed to update cache", err);
  }

  return new Response(JSON.stringify({ posts }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": `public, max-age=${CACHE_MAX_AGE_SECONDS}`,
    },
  });
};

async function servedFromCacheOrError(env: Env, failureReason: string): Promise<Response> {
  try {
    const row = await env.DB.prepare(
      `SELECT posts_json, cached_at FROM facebook_feed_cache WHERE id = 1`
    ).first<{ posts_json: string; cached_at: string | null }>();

    if (row && row.cached_at) {
      const posts = (JSON.parse(row.posts_json) as FacebookFeedPost[]).map((p) => withoutExpiredPictures(p));
      if (posts.length > 0) {
        // Short cache header here — we don't want the CDN holding onto a
        // stale-fallback response for a full 30 min if the live API
        // recovers moments later.
        return new Response(JSON.stringify({ posts, stale: true, cachedAt: row.cached_at }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=60",
          },
        });
      }
    }
  } catch (err) {
    console.error("facebook-posts: cache read failed too", err);
  }

  // No cache to fall back on (e.g. very first request ever, or the cache
  // table is genuinely empty) — only now do we actually return an error.
  // 424, not 502: on the live domain the host puts its own page in place of a 502, and these words would be lost (decision 84).
  return jsonError(failureReason, 424);
}

/** The most posts one answer holds, and the number kept. */
const MAX_LIMIT = 25;
/** How long a kept copy is answered without asking Facebook again. */
const FRESH_MINUTES = 10;

/** The kept copy when it was written in the last FRESH_MINUTES and holds a post, else null. Never throws. */
async function freshCopy(env: Env): Promise<FacebookFeedPost[] | null> {
  try {
    const row = await env.DB.prepare(
      `SELECT posts_json FROM facebook_feed_cache WHERE id = 1 AND cached_at >= datetime('now', ?)`
    ).bind(`-${FRESH_MINUTES} minutes`).first<{ posts_json: string }>();
    if (!row) return null;
    const posts = (JSON.parse(row.posts_json) as FacebookFeedPost[]).map((p) => withoutExpiredPictures(p));
    return Array.isArray(posts) && posts.length > 0 ? posts : null;
  } catch {
    return null;
  }
}

function clampLimit(raw: string | null): number {
  const n = raw ? parseInt(raw, 10) : 6;
  if (Number.isNaN(n) || n < 1) return 6;
  return Math.min(n, MAX_LIMIT);
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}