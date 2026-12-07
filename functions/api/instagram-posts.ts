// functions/api/instagram-posts.ts
//
// GET /api/instagram-posts?limit=6
//
// LCA's latest Instagram posts, for the home page's Instagram section. It
// answers 404 until INSTAGRAM_ON (functions/utils/instagram.ts) is set.
//
// One key serves both feeds: the Facebook page's key, FACEBOOK_PAGE_TOKEN,
// with FACEBOOK_PAGE_ID. Instagram's posts are read through the page, from the
// Instagram professional account linked to it, so the key must carry
// Instagram's read permission (instagram_basic) as well as the page's. The key
// never leaves the server, and the answer is the site's own small shape.
//
// Every good read is kept in instagram_feed_cache (migration 0089). When the
// key is missing, or Instagram refuses or does not answer, the kept posts are
// sent with stale: true and the time they were kept, as the Facebook feed
// does. With nothing kept, the answer is a 502, and the section hides itself.

import type { InstagramPost } from "../../domain/contracts/instagram";
import { INSTAGRAM_ON } from "../utils/instagram";

interface Env {
  DB: D1Database
  FACEBOOK_PAGE_TOKEN?: string
  FACEBOOK_PAGE_ID?: string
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
  children?: { data?: Array<{ media_type?: string; media_url?: string; thumbnail_url?: string }> }
}

interface GraphPageResponse {
  instagram_business_account?: { id: string; media?: { data?: GraphMedia[] } }
  error?: { message: string; code: number }
}

const GRAPH_VERSION = "v19.0";
const CACHE_MAX_AGE_SECONDS = 1800;
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 12;
/**
 * Instagram is always asked for this many, and every usable one is kept, so
 * the kept copy never depends on the number one visitor asked for, and a
 * post that cannot be shown still leaves enough to fill the row.
 */
const ASKED_FROM_INSTAGRAM = 20;

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!INSTAGRAM_ON) return jsonError("Not found", 404);
  const { env, request } = context;

  if (!env.FACEBOOK_PAGE_TOKEN || !env.FACEBOOK_PAGE_ID) {
    return await servedFromCacheOrError(env, request, "Instagram feed is not configured");
  }

  const limit = clampLimit(new URL(request.url).searchParams.get("limit"));
  const fields = `instagram_business_account{media.limit(${ASKED_FROM_INSTAGRAM}){id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}}}`;
  const graphUrl =
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(env.FACEBOOK_PAGE_ID)}` +
    `?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(env.FACEBOOK_PAGE_TOKEN)}`;

  let response: Response;
  let body: GraphPageResponse;
  try {
    response = await fetch(graphUrl);
    body = await response.json();
  } catch (err) {
    console.error("instagram-posts: could not read a response from Instagram", err);
    return await servedFromCacheOrError(env, request, "Could not reach Instagram");
  }

  if (!response.ok || body.error || !body.instagram_business_account) {
    // An expired key, a key without Instagram's permission, no Instagram
    // account linked to the page, or a refusal for too many requests.
    console.error("instagram-posts: Instagram did not give posts, falling back to the kept copy:", body.error?.code ?? response.status);
    return await servedFromCacheOrError(env, request, "Could not load Instagram posts");
  }

  const kept = toPosts(body.instagram_business_account.media?.data ?? []).slice(0, MAX_LIMIT);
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
    posts.push({
      id: m.id,
      caption: (m.caption ?? "").trim(),
      createdAt: m.timestamp ?? "",
      permalinkUrl: m.permalink,
      imageUrl,
      kind,
    });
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

async function servedFromCacheOrError(env: Env, request: Request, failureReason: string): Promise<Response> {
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
  return jsonError(failureReason, 502);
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
