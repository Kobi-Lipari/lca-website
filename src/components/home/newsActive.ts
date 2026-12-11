// src/components/home/newsActive.ts
//
// Which posts the homepage's News section shows, and how it lays them out.
//
// A post is active for 30 days from the day it was published. isNewsActive is
// the one place that rule lives: the news work that gives each post its own
// end date replaces its body and nothing else needs to change. With no active
// post the section draws nothing at all.
import type { ApiPost } from '@/areas/events/api'
import { navEntry } from '@/lib/nav'

/** How many days a post stays in the section after it was published. */
export const NEWS_ACTIVE_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** A post's publish time in milliseconds, or null for a post with no readable date. A stored time with no zone is UTC. */
export function publishedMs(post: Pick<ApiPost, 'published_at'>): number | null {
  const raw = post.published_at
  if (!raw) return null
  const text = /[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw.replace(' ', 'T')}Z`
  const ms = Date.parse(text)
  return Number.isNaN(ms) ? null : ms
}

/**
 * Whether the post still belongs in the section: published, not in the future, and no more than 30 days old.
 * Today the end is the publish date plus 30 days; the end-date field of the news work replaces this function.
 */
export function isNewsActive(post: Pick<ApiPost, 'published_at'>, now: Date = new Date()): boolean {
  const ms = publishedMs(post)
  if (ms === null) return false
  const age = now.getTime() - ms
  return age >= 0 && age <= NEWS_ACTIVE_DAYS * DAY_MS
}

/** The active posts, newest first. */
export function activeNews(posts: readonly ApiPost[], now: Date = new Date()): ApiPost[] {
  return posts
    .filter((p) => isNewsActive(p, now))
    .sort((a, b) => (publishedMs(b) ?? 0) - (publishedMs(a) ?? 0))
}

/** The section's two parts: the lead (the newest active post with a photo) and the rest, as In brief. */
export interface NewsLayout {
  lead: ApiPost | null
  brief: ApiPost[]
}

/** The most posts In brief lists. */
export const BRIEF_MAX = 4

/** Null when there is nothing to show, so the section is not drawn. */
export function layoutNews(posts: readonly ApiPost[], now: Date = new Date()): NewsLayout | null {
  const active = activeNews(posts, now)
  if (active.length === 0) return null
  const lead = active.find((p) => !!p.image_url) ?? null
  const brief = active.filter((p) => p !== lead).slice(0, BRIEF_MAX)
  return { lead, brief }
}

/** Where a post is first posted: Facebook for a story promoted from a Facebook post, otherwise LCA. */
export function sourceOf(post: Pick<ApiPost, 'facebook_url'>): 'Facebook' | 'LCA' {
  return post.facebook_url ? 'Facebook' : 'LCA'
}

/** A summary this long is cut to three lines, with a way to read the rest. */
export const LONG_SUMMARY = 160

export function isLongPost(post: Pick<ApiPost, 'summary'>): boolean {
  return (post.summary ?? '').trim().length > LONG_SUMMARY
}

/** The address of a post's own page, from the News entry. */
export function postPath(post: Pick<ApiPost, 'slug'>): string {
  return `${navEntry('news').href ?? '/news'}/${encodeURIComponent(post.slug)}`
}
