// src/components/FacebookFeed.tsx
//
// Replaces FacebookPanel (HomePage.tsx) and the raw Facebook iframe
// (NewsPage.tsx). Pulls posts from our own /api/facebook-posts
// endpoint — no Facebook chrome, no cross-origin iframe.
//
// variant="compact" fully replaces the HomePage grid column (renders its
//   own header + scrollable list + bottom fade, matching the Tournaments/
//   Clubs columns exactly).
// variant="full" fully replaces the NewsPage Facebook card (renders its
//   own bordered card + post grid + "See all posts" footer link).

import { useEffect, useState } from 'react'
import { FacebookIcon } from '@/components/ui/FacebookIcon'
import { StaleFeedDot } from '@/components/StaleFeedDot'
import { FEATURES } from '@/lib/features'
import { ArrowRight, Link2, MessageSquareText, PlayCircle } from 'lucide-react'
import { formatDate as formatSiteDate } from '@/lib/format'
import { PREVIEW_HEAD, PREVIEW_ROW } from '@/components/previewRows'

const FACEBOOK_PAGE_URL = 'https://www.facebook.com/LouisianaChessAssociation'

interface FacebookFeedPost {
  id: string
  message: string
  createdAt: string
  permalinkUrl: string
  imageUrl: string | null
  linkTitle?: string | null
  linkUrl?: string | null
}

const URL_RE = /https?:\/\/\S+/g

function hostOf(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^(www|m)\./, '')
  } catch {
    return null
  }
}

/**
 * What to show as a post's text. Posts that are only a pasted link used to
 * render the raw URL (e.g. a long youtube.com/shorts/… string). URLs are
 * dropped from the text; if nothing is left, the shared link's title is
 * used, and failing that a plain "Shared a link from youtube.com".
 */
const UNAVAILABLE_TITLE = /^(this )?content (isn.t|is not|not) available/i

/**
 * Posts Facebook won't show to apps (shares of personal or group posts).
 * The server skips these now; this also drops any still sitting in the
 * fallback cache from before that change.
 */
function isUsablePost(post: FacebookFeedPost): boolean {
  const text = post.message.replace(URL_RE, '').trim()
  const title = post.linkTitle && !UNAVAILABLE_TITLE.test(post.linkTitle) ? post.linkTitle : null
  return !!(text || title || post.linkUrl || post.imageUrl)
}

function postText(post: FacebookFeedPost): string {
  const text = post.message.replace(URL_RE, '').replace(/\s+/g, ' ').trim()
  if (text) return text
  if (post.linkTitle && !UNAVAILABLE_TITLE.test(post.linkTitle)) return post.linkTitle
  if (post.imageUrl && !post.linkUrl && !/https?:\/\//.test(post.message)) return 'Shared a photo'
  const host = hostOf(post.linkUrl) ?? hostOf(post.message.match(URL_RE)?.[0])
  if (host === 'youtube.com' || host === 'youtu.be') return 'Shared a video on YouTube'
  return host ? `Shared a link from ${host}` : 'Shared a link'
}

function formatDate(iso: string): string {
  return formatSiteDate(iso, { year: true })
}

function useFacebookPosts(limit: number) {
  const [posts, setPosts] = useState<FacebookFeedPost[] | null>(null)
  const [error, setError] = useState(false)
  /** When the answer is the saved copy (stale: true), the time it was saved; null while the feed is live. */
  const [savedAt, setSavedAt] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/facebook-posts?limit=${limit}`)
      .then(async (res) => {
        const data = await res.json()
        if (cancelled) return
        if (!res.ok) throw new Error(data.error)
        setPosts((data.posts as FacebookFeedPost[]).filter(isUsablePost).slice(0, limit))
        setSavedAt(data.stale === true && typeof data.cachedAt === 'string' ? data.cachedAt : null)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [limit])

  return { posts, error, savedAt }
}

interface FacebookFeedProps {
  variant: 'compact' | 'full'
  limit?: number
  /** Draws the Follow us link as a 44 pixel high target (the new home page); today's home keeps its small link. */
  tallLink?: boolean
}

export function FacebookFeed({ variant, limit = variant === 'compact' ? 5 : 6, tallLink = false }: FacebookFeedProps) {
  const { posts, error, savedAt } = useFacebookPosts(limit)

  if (variant === 'compact') {
    // The dot sits beside "Follow us" while the feed shows its saved posts (feedStaleNote).
    const followLink = (
      <a
        href={FACEBOOK_PAGE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`flex items-center gap-0.5 text-xs text-ink hover:underline${tallLink ? ' min-h-11' : ''}`}
      >
        Follow us <ArrowRight className="size-3" />
      </a>
    )
    return (
      <>
        <div className={PREVIEW_HEAD}>
          <div className="flex items-center gap-2">
            <FacebookIcon className="size-3.5 text-gold-ink" />
            <span className="text-[13px] font-semibold text-foreground">Facebook</span>
          </div>
          {FEATURES.feedStaleNote && savedAt && posts && posts.length > 0 ? (
            <div className="flex items-center gap-1">
              {followLink}
              <StaleFeedDot feed="facebook" cachedAt={savedAt} />
            </div>
          ) : (
            followLink
          )}
        </div>
        <div>
          <div>
            {error ? (
              <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
                <p className="text-xs text-muted-foreground">Couldn't load posts right now.</p>
                <a href={FACEBOOK_PAGE_URL} target="_blank" rel="noopener noreferrer" className="text-xs text-ink hover:underline">
                  Visit our Facebook page
                </a>
              </div>
            ) : posts === null ? (
              <div className="px-4 py-6 text-xs text-muted-foreground">Loading…</div>
            ) : posts.length === 0 ? (
              <div className="px-4 py-6 text-xs text-muted-foreground">No recent posts.</div>
            ) : (
              posts.map((post) => (
                <a
                  key={post.id}
                  href={post.permalinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={PREVIEW_ROW}
                >
                  <p className="line-clamp-2 text-[13px] font-medium text-foreground">{postText(post)}</p>
                  <p className="text-[11px] text-muted-foreground">{formatDate(post.createdAt)}</p>
                </a>
              ))
            )}
          </div>
        </div>
      </>
    )
  }

  // variant === 'full' — NewsPage card
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="p-5">
        {error ? (
          <p className="text-sm text-muted-foreground">
            Couldn't load Facebook posts right now. You can still{' '}
            <a href={FACEBOOK_PAGE_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
              visit the page directly
            </a>
            .
          </p>
        ) : posts === null ? (
          <p className="text-sm text-muted-foreground">Loading Facebook posts…</p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recent posts.</p>
        ) : (
          <FullFeed posts={posts} />
        )}
      </div>

      {/* The site's own link style, as every View all on the site (decision 119). */}
      <div className="border-t border-border px-5 py-2 text-center">
        <a
          href={FACEBOOK_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline"
        >
          See all posts on Facebook <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}
// ── News page layout ────────────────────────────────────────────────────────
//
// One even grid: every post is a card of the same shape, four across from
// 1024 pixels, two from 640 and one on a phone, so eight posts fill two full
// rows. A photo post shows its photo; a post with no photo shows a navy panel
// of the same size with a mark for its kind (a video, a link or words), so no
// card stands shorter than the one beside it and no gap is left under a
// short list (decision 119). Newest first.

function FullFeed({ posts }: { posts: FacebookFeedPost[] }) {
  // A picture that fails to load (an expired address) is taken out: its card is words alone, and a photo with no words is dropped.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const sorted = posts
    .map((p) => (p.imageUrl && broken.has(p.imageUrl) ? { ...p, imageUrl: null } : p))
    .filter(isUsablePost)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {sorted.map((post) => {
        const Icon = kindIcon(post)
        return (
          <li key={post.id} className="flex">
            <a
              href={post.permalinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex w-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md"
            >
              {post.imageUrl ? (
                <img
                  src={post.imageUrl}
                  alt=""
                  loading="lazy"
                  onError={() => setBroken((before) => new Set(before).add(post.imageUrl as string))}
                  className="aspect-[4/3] w-full bg-muted object-cover"
                />
              ) : (
                <span aria-hidden="true" className="flex aspect-[4/3] w-full items-center justify-center bg-brand-navy text-white">
                  <Icon className="size-8" />
                </span>
              )}
              <span className="flex flex-1 flex-col border-t-2 border-lca-gold p-4">
                <span className="text-[11px] text-muted-foreground">{formatDate(post.createdAt)}</span>
                <span className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-ink group-hover:underline">{postText(post)}</span>
              </span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

function kindIcon(post: FacebookFeedPost) {
  const host = hostOf(post.linkUrl) ?? hostOf(post.message.match(URL_RE)?.[0])
  if (host === 'youtube.com' || host === 'youtu.be') return PlayCircle
  if (host) return Link2
  return MessageSquareText
}
