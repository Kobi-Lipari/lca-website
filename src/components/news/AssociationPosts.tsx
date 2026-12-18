// src/components/news/AssociationPosts.tsx
//
// "From the association" on the News page (the newsLead switch): the posts LCA wrote on this site, written in Admin under
// News posts. The first post is a card with its date, title, summary, picture when it has one and a "Read the post" link;
// the rest are rows, a date and a title each. The caller leaves this out when there are no posts.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Pin } from 'lucide-react'
import { formatPostDate } from '@/lib/posts'
import type { ApiPost } from '@/lib/api'

/** The post's picture, taken out with its frame when its address stops working, so the card is then its words alone. */
function LeadPicture({ src }: { src: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) return null
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className="aspect-[1.91/1] w-full bg-muted object-cover" />
}

/** A pinned post says so in a word beside the pin; the icon is hidden from screen readers so the word is read once. */
function PostDate({ post }: { post: ApiPost }) {
  return (
    <p className="flex items-center gap-2 text-sm text-ink-muted">
      {post.pinned === 1 && (
        <span className="inline-flex items-center gap-1 font-semibold text-ink">
          <Pin className="size-3.5" aria-hidden="true" />
          Pinned
        </span>
      )}
      {formatPostDate(post.published_at)}
    </p>
  )
}

export function AssociationPosts({ posts }: { posts: ApiPost[] }) {
  const [lead, ...older] = posts
  if (!lead) return null
  return (
    <div data-slot="from-association" className="mb-12">
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">From the association</h2>
      <article data-slot="lead-post" className="relative overflow-hidden rounded-xl border border-hairline bg-surface shadow-sm transition-shadow focus-within:shadow-md hover:shadow-md">
        {lead.image_url && <LeadPicture src={lead.image_url} />}
        <div className="p-5">
          <PostDate post={lead} />
          <h3 className="mt-1 font-serif text-2xl font-semibold leading-snug text-ink">{lead.title}</h3>
          {lead.summary && <p className="mt-2 text-base leading-relaxed text-ink-muted">{lead.summary}</p>}
          <Link
            to={`/news/${lead.slug}`}
            className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-ink underline underline-offset-4 after:absolute after:inset-0"
          >
            Read the post
            <span className="sr-only">: {lead.title}</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </article>
      {older.length > 0 && (
        <ul className="mt-2">
          {older.map((post) => (
            <li key={post.id} className="border-b border-hairline">
              <Link to={`/news/${post.slug}`} className="group flex min-h-11 items-center justify-between gap-3 py-3 text-ink">
                <span className="min-w-0">
                  <PostDate post={post} />
                  <span className="block font-semibold leading-snug group-hover:underline group-hover:underline-offset-4">{post.title}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
