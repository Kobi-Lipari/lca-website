// src/lib/instagram.ts
//
// Words for the home page's Instagram section (src/components/InstagramFeed.tsx).
import type { InstagramPost } from '@domain/contracts'

/** The words a photo is read out by: its caption's first line with words, cut at a word near 120 letters, or a plain stand-in. */
export function photoName(post: Pick<InstagramPost, 'caption' | 'kind'>): string {
  const first = post.caption.split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).find(Boolean) ?? ''
  if (!first) return post.kind === 'video' ? 'A video on LCA’s Instagram' : 'A photo on LCA’s Instagram'
  if (first.length <= 120) return first
  const cut = first.slice(0, 120)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 60 ? cut.lastIndexOf(' ') : 120)}…`
}
