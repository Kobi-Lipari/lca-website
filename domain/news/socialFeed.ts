// domain/news/socialFeed.ts
//
// One news feed from LCA's Facebook page and its Instagram account, for the
// News page and the homepage's news band (src/components/SocialFeed.tsx).
//
// The two feeds come in their own shapes (GET /api/facebook-posts and GET
// /api/instagram-posts). Here each post becomes one SocialPost, the posts
// with nothing to show are dropped, a post that went up on both is shown
// once, and the two are mixed by date so a busy week on one does not push
// the other off the page. Each post is then given the card that suits what
// it has: its photos, a video's cover, a shared link, or words alone, long
// or short.
//
// Pure: nothing here fetches or draws, so every case is held by
// test/unit/social-feed.test.ts.

import { pictureExpired } from './pictureExpiry'

export type SocialSource = 'facebook' | 'instagram'

/** One post, from either feed. */
export interface SocialPost {
  /** The source's own id with the source in front, so ids from the two never meet. */
  key: string
  source: SocialSource
  /** The post's words, links taken out and spaces made single; may be empty. */
  text: string
  /** When it went up, an ISO time. */
  createdAt: string
  /** The post itself on Facebook or Instagram. */
  permalinkUrl: string
  /** Its pictures, the first one first: a photo, an album's photos, or a video's cover. Four at most. */
  images: string[]
  video: boolean
  /** A shared link's title and address, when the post shares one (Facebook only). */
  linkTitle: string | null
  linkUrl: string | null
  /** The post had a picture whose address has stopped working: the card says so with a neutral tile, not a broken frame. */
  pictureGone?: boolean
}

/** The Facebook feed's post, as GET /api/facebook-posts sends it. */
export interface FacebookFeedItem {
  id: string
  message: string
  createdAt: string
  permalinkUrl: string
  imageUrl: string | null
  linkTitle?: string | null
  linkUrl?: string | null
  /** An album's pictures, when the post has more than one. */
  images?: string[] | null
  video?: boolean | null
}

/** The Instagram feed's post, as GET /api/instagram-posts sends it. */
export interface InstagramFeedItem {
  id: string
  caption: string
  createdAt: string
  permalinkUrl: string
  imageUrl: string
  kind: 'image' | 'video' | 'album'
  /** An album's pictures, when there are more than one. */
  images?: string[]
}

/** The most pictures one card shows. */
export const MAX_CARD_IMAGES = 4

const URL_RE = /https?:\/\/\S+/g

/** The title Facebook gives a share it will not show to apps; such a title says nothing. */
const UNAVAILABLE_TITLE = /^(this )?content (isn.t|is not|not) available/i

function isHttps(url: unknown): url is string {
  if (typeof url !== 'string') return false
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

/** Words without their links, on one line. Line breaks are kept as single spaces so a long post trims cleanly. */
export function cleanText(raw: string | null | undefined): string {
  return (raw ?? '').replace(URL_RE, '').replace(/\s+/g, ' ').trim()
}

function pictures(first: string | null | undefined, more: readonly string[] | null | undefined): string[] {
  // An address past the time it stops working (oe=) is never asked for: it would only answer 403.
  const all = [first, ...(more ?? [])].filter(isHttps).filter((src) => !pictureExpired(src))
  return [...new Set(all)].slice(0, MAX_CARD_IMAGES)
}

/** Whether the post was sent with a picture, working or not. */
function sentPicture(first: string | null | undefined, more: readonly string[] | null | undefined): boolean {
  return [first, ...(more ?? [])].some(isHttps)
}

export function fromFacebook(post: FacebookFeedItem): SocialPost {
  const title = post.linkTitle && !UNAVAILABLE_TITLE.test(post.linkTitle) ? post.linkTitle.trim() : null
  return {
    key: `facebook:${post.id}`,
    source: 'facebook',
    text: cleanText(post.message),
    createdAt: post.createdAt,
    permalinkUrl: post.permalinkUrl,
    images: pictures(post.imageUrl, post.images),
    video: post.video === true,
    linkTitle: title,
    linkUrl: isHttps(post.linkUrl) ? post.linkUrl : null,
    ...(sentPicture(post.imageUrl, post.images) && pictures(post.imageUrl, post.images).length === 0 ? { pictureGone: true } : {}),
  }
}

export function fromInstagram(post: InstagramFeedItem): SocialPost {
  return {
    key: `instagram:${post.id}`,
    source: 'instagram',
    text: cleanText(post.caption),
    createdAt: post.createdAt,
    permalinkUrl: post.permalinkUrl,
    images: pictures(post.imageUrl, post.images),
    video: post.kind === 'video',
    linkTitle: null,
    linkUrl: null,
    ...(sentPicture(post.imageUrl, post.images) && pictures(post.imageUrl, post.images).length === 0 ? { pictureGone: true } : {}),
  }
}

/** A post with something to show: words, a picture, or a link with a title or an address. And a place to open it. */
export function isUsable(post: SocialPost): boolean {
  if (!isHttps(post.permalinkUrl)) return false
  if (Number.isNaN(Date.parse(post.createdAt))) return false
  return post.text.length > 0 || post.images.length > 0 || post.linkTitle !== null || post.linkUrl !== null
}

/**
 * The feed with the pictures that failed to load taken out: a post keeps its words and its other pictures, a post
 * left with nothing to show (a photo with no words whose picture is gone) is dropped, and a post none of whose
 * pictures failed is the same object, so nothing is redrawn for it.
 */
export function withoutBroken(posts: readonly SocialPost[], broken: ReadonlySet<string>): SocialPost[] {
  if (broken.size === 0) return [...posts]
  const out: SocialPost[] = []
  for (const post of posts) {
    const images = post.images.filter((src) => !broken.has(src))
    const next = images.length === post.images.length ? post : { ...post, images, ...(images.length === 0 ? { pictureGone: true } : {}) }
    if (isUsable(next)) out.push(next)
  }
  return out
}

/** Words to compare by: lower case, letters and digits only, the first 80. */
function fingerprint(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 80)
}

/** How far apart the same post may go up on Facebook and on Instagram and still be taken as one. */
const SAME_POST_HOURS = 48

/**
 * The same post put on both: words that start the same (40 letters or more
 * of them, so a short "Results are up!" on two different days is not taken
 * for one), posted within two days of each other.
 */
export function isSamePost(a: SocialPost, b: SocialPost): boolean {
  if (a.source === b.source) return false
  const fa = fingerprint(a.text)
  const fb = fingerprint(b.text)
  const shorter = Math.min(fa.length, fb.length)
  if (shorter < 40) return false
  if (fa.slice(0, shorter) !== fb.slice(0, shorter)) return false
  const hours = Math.abs(Date.parse(a.createdAt) - Date.parse(b.createdAt)) / 3_600_000
  return hours <= SAME_POST_HOURS
}

/** Of two copies of one post, the one to keep: more pictures, then more words, then Facebook's (it opens without the app). */
function betterCopy(a: SocialPost, b: SocialPost): SocialPost {
  if (a.images.length !== b.images.length) return a.images.length > b.images.length ? a : b
  if (a.text.length !== b.text.length) return a.text.length > b.text.length ? a : b
  return a.source === 'facebook' ? a : b
}

const newestFirst = (a: SocialPost, b: SocialPost) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.key.localeCompare(b.key)

/** Every usable post once, newest first: a post on both feeds is kept as its better copy. */
export function dedupe(posts: readonly SocialPost[]): SocialPost[] {
  const kept: SocialPost[] = []
  for (const post of [...posts].filter(isUsable).sort(newestFirst)) {
    if (kept.some((k) => k.key === post.key)) continue
    const twin = kept.findIndex((k) => isSamePost(k, post))
    if (twin === -1) kept.push(post)
    else kept[twin] = betterCopy(kept[twin], post)
  }
  return kept.sort(newestFirst)
}

/**
 * The feed: the posts of both sources, each once, newest first, `limit` of
 * them. Each source that has posts is held a share of the places, a third
 * of them, so a run of posts on one does not leave the other out; the rest
 * go to the newest posts of either. With one source alone, it fills them all.
 */
export function mixFeeds(facebook: readonly SocialPost[], instagram: readonly SocialPost[], limit: number): SocialPost[] {
  if (limit <= 0) return []
  const all = dedupe([...facebook, ...instagram])
  const share = Math.floor(limit / 3)
  const chosen = new Set<string>()
  for (const source of ['facebook', 'instagram'] as const) {
    for (const post of all.filter((p) => p.source === source).slice(0, share)) chosen.add(post.key)
  }
  for (const post of all) {
    if (chosen.size >= limit) break
    chosen.add(post.key)
  }
  return all.filter((p) => chosen.has(p.key)).slice(0, limit)
}

/**
 * The card a post is drawn as:
 *   gallery    two or more pictures, side by side
 *   photo      one picture (a photo, or a video's cover with a play mark)
 *   link       no picture, a shared link with its title or site
 *   long-text  no picture, more words than a card holds: cut, with Read more
 *   text       no picture, words that fit: a short card, as tall as its words
 */
export type CardLayout = 'gallery' | 'photo' | 'link' | 'long-text' | 'text'

/** Words past this many letters are cut on a card with no picture. */
export const TEXT_CARD_LIMIT = 280
/** Words past this many letters are cut under a picture. */
export const CAPTION_LIMIT = 140
/** A post this short with no picture is drawn as a quote, not a full card. */
export const SHORT_TEXT = 90

export function cardLayout(post: SocialPost): CardLayout {
  if (post.images.length >= 2) return 'gallery'
  if (post.images.length === 1) return 'photo'
  if (post.linkTitle || (post.linkUrl && !post.text)) return 'link'
  if (post.text.length > TEXT_CARD_LIMIT) return 'long-text'
  return 'text'
}

/** Whether a text card's words are short enough to stand as a quote. */
export function isShortText(post: SocialPost): boolean {
  return cardLayout(post) === 'text' && post.text.length <= SHORT_TEXT
}

/**
 * Words cut to at most `max` letters at the last whole word (never in the
 * middle of one, unless the first word is longer than that), with an
 * ellipsis; `cut` says whether anything was left out, which is when the
 * card adds Read more.
 */
export function trimText(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false }
  const room = text.slice(0, max)
  const space = room.lastIndexOf(' ')
  const kept = (space > max / 2 ? room.slice(0, space) : room).replace(/[\s,;:.\-–—]+$/, '')
  return { text: `${kept}…`, cut: true }
}

/** The words a card shows, and whether they were cut, by its layout. */
export function cardText(post: SocialPost): { text: string; cut: boolean } {
  const layout = cardLayout(post)
  if (layout === 'photo' || layout === 'gallery') return trimText(post.text, CAPTION_LIMIT)
  if (layout === 'link') return trimText(post.text, CAPTION_LIMIT)
  return trimText(post.text, TEXT_CARD_LIMIT)
}

/** The site a shared link goes to, without www. */
export function linkHost(post: SocialPost): string | null {
  if (!post.linkUrl) return null
  try {
    return new URL(post.linkUrl).hostname.replace(/^(www|m)\./, '')
  } catch {
    return null
  }
}

/** The source's name, as a card's Read more and its label say it. */
export function sourceName(source: SocialSource): string {
  return source === 'facebook' ? 'Facebook' : 'Instagram'
}
