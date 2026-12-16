// src/components/useInstagramPosts.ts
//
// The Instagram posts of /api/instagram-posts, for the home page's Instagram section (InstagramFeed.tsx) and
// the News section's photo row (home/NewsBand.tsx).
import { useEffect, useState } from 'react'
import type { InstagramPost } from '@domain/contracts'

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

