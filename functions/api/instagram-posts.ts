// functions/api/instagram-posts.ts
//
// GET /api/instagram-posts?limit=6
//
// LCA's latest Instagram posts, for the news feed beside Facebook's
// (src/components/SocialFeed.tsx). It answers 404 until INSTAGRAM_ON
// (functions/utils/instagram.ts) is set.
//
// Instagram has its own two secrets, set in Cloudflare and never sent to a
// visitor: INSTAGRAM_ACCESS_TOKEN, a key with Instagram's read permission
// (instagram_basic) for the Instagram professional account linked to the LCA
// Facebook page, and INSTAGRAM_ACCOUNT_ID, that account's id. The posts are
// read with the Instagram Graph API, server-side, and the answer is the
// site's own small shape. The Facebook feed's key is not used here, so a
// change to one never stops the other.
//
// Every good read is kept in instagram_feed_cache (migration 0089). When
// Instagram refuses or does not answer, the kept posts are sent with
// stale: true and the time they were kept, as the Facebook feed does. With no
// key and nothing kept the answer is an empty list, not an error: Instagram
// is simply not set up yet, and the feed shows Facebook alone. With a key
// that fails and nothing kept it answers 424 (decision 84's pattern), and the
// feed again shows Facebook alone.

import type { InstagramPost } from "../../domain/contracts/instagram";
import { INSTAGRAM_ON } from "../utils/instagram";
import { settingOn } from "../utils/siteSettings";

interface Env {
  DB: D1Database
  INSTAGRAM_ACCESS_TOKEN?: string
  INSTAGRAM_ACCOUNT_ID?: string
}

interface GraphChild {
  media_type?: string
  media_url?: string
  thumbnail_url?: string
}

interface GraphMedia {
  id: string
  caption?: string
  media_type?: string
  media_url?: string
  thumbnail_url?: string
  permalink?: string
  timestamp?: string
  /** An album's items, each a photo or a video. */
  children?: { data?: GraphChild[] }
}

interface GraphMediaResponse {
  data?: GraphMedia[]
  error?: { message: string; code: number }
}

const GRAPH_VERSION = "v27.0";
const CACHE_MAX_AGE_SECONDS = 1800;
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 12;
/**
 * Instagram is always asked for this many, and every usable one is kept, so
 * the kept copy never depends on the number one visitor asked for, and a
 * post that cannot be shown still leaves enough to fill the row.
 */
const ASKED_FROM_INSTAGRAM = 20;
/** The most pictures of one album that are kept, as many as a gallery card shows. */
const ALBUM_PICTURES = 4;
/** How long a kept copy is answered without asking Instagram again. */
const FRESH_MINUTES = 10;

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!INSTAGRAM_ON) return jsonError("Not found", 404);
  const { env, request } = context;
  if (!(await settingOn(env.DB, "instagram"))) return jsonError("Not found", 404);

  if (!env.INSTAGRAM_ACCESS_TOKEN || !env.INSTAGRAM_ACCOUNT_ID) {
    return await servedFromCacheOrError(env, request, null);
  }

  const limit = clampLimit(new URL(request.url).searchParams.get("limit"));

  // A kept copy a few minutes old is answered as it is, and Instagram is not asked: anyone can ask this address as
  // often as they like, and each ask once went to Instagram with the account's key.
  try {
    const row = await env.DB.prepare(
      `SELECT posts_json FROM instagram_feed_cache WHERE id = 1 AND cached_at >= datetime('now', ?)`
    ).bind(`-${FRESH_MINUTES} minutes`).first<{ posts_json: string }>();
    const fresh = row ? (JSON.parse(row.posts_json) as InstagramPost[]) : [];
    if (Array.isArray(fresh) && fresh.length > 0) {
      return new Response(JSON.stringify({ posts: fresh.slice(0, limit) }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_MAX_AGE_SECONDS}` },
      });
    }
  } catch {
    // No copy to read: Instagram is asked, as before.
  }

  const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}";
  const graphUrl =
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(env.INSTAGRAM_ACCOUNT_ID)}/media` +
    `?fields=${encodeURIComponent(fields)}&limit=${ASKED_FROM_INSTAGRAM}&access_token=${encodeURIComponent(env.INSTAGRAM_ACCESS_TOKEN)}`;

  let response: Response;
  let body: GraphMediaResponse;
  try {
    response = await fetch(graphUrl);
    body = await response.json();
  } catch (err) {
    console.error("instagram-posts: could not read a response from Instagram", err);
    return await servedFromCacheOrError(env, request, "Could not reach Instagram");
  }

  if (!response.ok || body.error || !Array.isArray(body.data)) {
    // An expired key, a key without Instagram's permission, a wrong account id, or a refusal for too many requests.
    console.error("instagram-posts: Instagram did not give posts, falling back to the kept copy:", body.error?.code ?? response.status);
    return await servedFromCacheOrError(env, request, "Could not load Instagram posts");
  }

  const kept = toPosts(body.data).slice(0, MAX_LIMIT);
  // An answer with nothing to show is not kept, so it never replaces a good copy.
  if (kept.length === 0) return await servedFromCacheOrError(env, request, "Could not load Instagram posts");
  const posts = kept.slice(0, limit);

  try {
    await env.DB.prepare(
      `INSERT INTO instagram_feed_cache (id, posts_json, cached_at) VALUES (1, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET posts_json = excluded.posts_json, cached_at = excluded.cached_at`
    ).bind(JSON.stringify(kept)).run();
  } catch (err) {
    console.error("instagram-posts: failed to keep a copy", err);
  }

  return new Response(JSON.stringify({ posts }), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_MAX_AGE_SECONDS}` },
  });
};

/** Instagram's media in the site's shape: posts with a picture and an address only, newest first as Instagram gives them. */
export function toPosts(media: GraphMedia[]): InstagramPost[] {
  const posts: InstagramPost[] = [];
  for (const m of media) {
    const kind = m.media_type === "VIDEO" ? "video" : m.media_type === "CAROUSEL_ALBUM" ? "album" : "image";
    // A video shows its cover picture. An album shows its first item's picture: a photo, or a video's cover;
    // its own media_url can be a video file, so it is not used.
    const first = m.children?.data?.[0];
    const imageUrl =
      kind === "video" ? m.thumbnail_url
      : kind === "album" ? (first?.media_type === "VIDEO" ? first.thumbnail_url : first?.media_url)
      : m.media_url;
    if (!m.id || !imageUrl || !isHttps(imageUrl) || !m.permalink || !isHttps(m.permalink)) continue;
    const post: InstagramPost = {
      id: m.id,
      caption: (m.caption ?? "").trim(),
      createdAt: m.timestamp ?? "",
      permalinkUrl: m.permalink,
      imageUrl,
      kind,
    };
    // An album's other pictures, for the feed's gallery card: each item's photo or a video's cover, four at most.
    if (kind === "album") {
      const images = (m.children?.data ?? [])
        .map((c) => (c.media_type === "VIDEO" ? c.thumbnail_url : c.media_url))
        .filter((u): u is string => typeof u === "string" && isHttps(u))
        .slice(0, ALBUM_PICTURES);
      if (images.length > 1) post.images = images;
    }
    posts.push(post);
  }
  return posts;
}

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The kept copy, marked stale; or, with none, the error, 424 with its words.
 * failureReason null means no key is set: then, with nothing kept, an empty
 * list, since there is nothing wrong to say.
 */
async function servedFromCacheOrError(env: Env, request: Request, failureReason: string | null): Promise<Response> {
  const limit = clampLimit(new URL(request.url).searchParams.get("limit"));
  try {
    const row = await env.DB.prepare(
      `SELECT posts_json, cached_at FROM instagram_feed_cache WHERE id = 1`
    ).first<{ posts_json: string; cached_at: string | null }>();
    if (row && row.cached_at) {
      const posts = (JSON.parse(row.posts_json) as InstagramPost[]).slice(0, limit);
      if (posts.length > 0) {
        return new Response(JSON.stringify({ posts, stale: true, cachedAt: row.cached_at }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
        });
      }
    }
  } catch (err) {
    console.error("instagram-posts: reading the kept copy failed too", err);
  }
  if (failureReason === null) {
    return new Response(JSON.stringify({ posts: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
  }
  // 424, not 502: on the live domain the host puts its own page in place of a 502 (decision 84).
  return jsonError(failureReason, 424);
}

function clampLimit(raw: string | null): number {
  const n = raw ? parseInt(raw, 10) : DEFAULT_LIMIT;
  if (Number.isNaN(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
