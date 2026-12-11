// src/components/InstagramFeed.tsx
//
// The home page's Instagram section, drawn while the instagram switch is on:
// a band under the Tournaments, Facebook and Clubs columns with the latest
// photos from /api/instagram-posts, each opening its post on Instagram in a
// new tab, and a "Follow us" link to the account. It draws nothing while the
// posts load, when there are none, and when the answer is an error (no key,
// or Instagram failing with nothing kept), and a picture that fails to load
// takes its post out, so the page never shows an empty or broken band. The
// Instagram links in the header, menus and footer show either way.

import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { InstagramIcon } from '@/components/ui/SocialIcons'
import type { InstagramPost } from '@domain/contracts'
import { StaleFeedDot } from '@/components/StaleFeedDot'
import { FEATURES } from '@/lib/features'
import { photoName } from '@/lib/instagram'
import { INSTAGRAM_URL } from '@/lib/nav'

/** The posts, null while they load, and, when they are the saved copy (stale: true), the time it was saved. */
export function useInstagramPosts(limit: number): { posts: InstagramPost[] | null; savedAt: string | null } {
  const [posts, setPosts] = useState<InstagramPost[] | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    fetch(`/api/instagram-posts?limit=${limit}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`instagram-posts ${res.status}`)
        const data = (await res.json()) as { posts?: unknown; stale?: unknown; cachedAt?: unknown }
        if (cancelled) return
        const list = Array.isArray(data.posts) ? (data.posts as InstagramPost[]) : []
        setPosts(list.filter((p) => p && typeof p.imageUrl === 'string' && typeof p.permalinkUrl === 'string').slice(0, limit))
        setSavedAt(data.stale === true && typeof data.cachedAt === 'string' ? data.cachedAt : null)
      })
      .catch(() => {
        if (!cancelled) setPosts([])
      })
    return () => {
      cancelled = true
    }
  }, [limit])
  return { posts, savedAt }
}

export function InstagramFeed({ limit = 6 }: { limit?: number }) {
  const { posts: loaded, savedAt } = useInstagramPosts(limit)
  // A picture that does not load (an old address Instagram no longer serves) takes its post out, and with none
  // left the section draws nothing, so the page never shows a row of broken pictures.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const posts = loaded?.filter((post) => !broken.has(post.id)) ?? null
  if (!posts || posts.length === 0) return null

  return (
    <section aria-labelledby="home-instagram" className="border-b border-border">
      <div className="flex items-center justify-between border-b border-border bg-muted/30 px-4 py-2">
        <div className="flex items-center gap-2">
          <InstagramIcon className="size-3.5 text-foreground" />
          <h2 id="home-instagram" className="text-[13px] font-semibold text-foreground">Instagram</h2>
        </div>
        <div className="flex items-center gap-1">
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-xs text-ink hover:underline">
            Follow us<span className="sr-only"> on Instagram</span> <ArrowRight className="size-3" />
          </a>
          {/* The dot, while the section shows its saved posts (feedStaleNote). */}
          {FEATURES.feedStaleNote && savedAt && <StaleFeedDot feed="instagram" cachedAt={savedAt} />}
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-1 p-1 sm:grid-cols-6">
        {posts.map((post) => (
          <li key={post.id}>
            <a
              href={post.permalinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group block aspect-square overflow-hidden bg-muted"
            >
              <img
                src={post.imageUrl}
                alt={photoName(post)}
                loading="lazy"
                decoding="async"
                onError={() => setBroken((before) => new Set(before).add(post.id))}
                className="size-full object-cover transition-opacity group-hover:opacity-85"
              />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
