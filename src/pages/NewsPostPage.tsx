// src/pages/NewsPostPage.tsx — one LCA news post at /news/:slug.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Calendar, Pin } from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { getPost, getPosts, type ApiPost } from '@/lib/api'
import { formatPostDate } from '@/lib/posts'
import { shownSummary } from '@domain/news/mirrorDisplay'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ACTION_SIZE, GOLD_BUTTON as GOLD } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { safeHtml } from '@/lib/safeHtml'
import { FEATURES } from '@/lib/features'
import { NotFoundBody } from '@/components/NotFoundBody'
import { PagePlaceholder } from '@/components/layout/PagePlaceholder'

/**
 * The post's own words, from the editor's HTML: paragraphs apart, headings
 * in the site's ink, lists marked, links underlined and quotes set in. The
 * site carries no typography plugin, so these are the reading styles.
 */
const BODY = [
  '[&_p]:mt-4 [&_p:first-child]:mt-0',
  '[&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink',
  '[&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink',
  '[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mt-1.5',
  '[&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4',
  '[&_blockquote]:mt-6 [&_blockquote]:border-l-[3px] [&_blockquote]:border-lca-gold [&_blockquote]:pl-4 [&_blockquote]:italic',
  '[&_strong]:font-semibold [&_strong]:text-ink',
].join(' ')

/** The latest posts but this one, beside the post from 1024 pixels and under it on a smaller screen; nothing while they load or when there are none. */
function MorePosts({ current }: { current: string }) {
  const [posts, setPosts] = useState<ApiPost[]>([])
  useEffect(() => {
    let cancelled = false
    getPosts(4)
      .then((list) => { if (!cancelled) setPosts(list) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])
  const others = posts.filter((p) => p.slug !== current).slice(0, 3)
  if (others.length === 0) return null
  return (
    <aside aria-labelledby="more-news-heading" className="lg:border-l lg:pl-8">
      <h2 id="more-news-heading" className="text-sm font-semibold text-ink">More news</h2>
      <ul className="mt-3 divide-y">
        {others.map((p) => (
          <li key={p.id}>
            <Link to={`/news/${p.slug}`} className="group block py-3">
              {p.published_at && <span className="block text-xs text-muted-foreground">{formatPostDate(p.published_at)}</span>}
              <span className="mt-0.5 block font-medium leading-snug text-ink group-hover:underline">{p.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  )
}

export function NewsPostPage() {
  const { slug } = useParams<{ slug: string }>()
  const [post, setPost] = useState<ApiPost | null>(null)
  const [missing, setMissing] = useState(false)
  usePageTitle(post?.title ?? (missing && !FEATURES.orgNews ? 'Page not found' : 'News'))

  useEffect(() => {
    if (!slug) return
    let cancelled = false
    getPost(slug)
      .then((p) => { if (!cancelled) setPost(p) })
      .catch(() => { if (!cancelled) setMissing(true) })
    return () => { cancelled = true }
  }, [slug])

  // With orgNews off the association's own posts have no pages: the server answers 404 for each, and the address reads as any other missing page.
  if (missing && !FEATURES.orgNews) {
    return <NotFoundBody title="Page not found" line="This news post is not here. It may have moved, or the address may have a typo." back={{ to: '/news', label: 'News' }} />
  }
  if (missing) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 text-center">
        <p className="font-medium text-ink">This post isn't available.</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/news">All news</Link></Button>
      </div>
    )
  }
  if (!post) {
    if (FEATURES.loadingShapes) return <PagePlaceholder />
    return <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 text-muted-foreground" role="status">Loading…</div>
  }

  const external = post.link_url && !post.link_url.startsWith('/')
  // A short post's headline, summary and body are often the same words: each is shown once.
  const bodyWords = (post.body_html ?? '').replace(/<br\s*\/?>|<\/p>/g, ' ')
  const bodyText = (new DOMParser().parseFromString(bodyWords, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim()
  const bodyRepeats = bodyText === post.title.trim() && !/<(a|img)\b/i.test(bodyWords)
  const summary = post.summary && !bodyText.startsWith(post.summary.replace(/\s+/g, ' ').trim()) ? shownSummary(post.title, post.summary) : ''

  return (
    <div>
      <PageHero
        size="compact"
        eyebrow={null}
        backTo={{ to: '/news', label: 'All news' }} trail={[{ label: 'Home', to: '/' }, { label: 'News', to: '/news' }, { label: post.title }]}
        title={post.title}
        meta={
          <span className="inline-flex items-center gap-3 text-sm text-white/70">
            {post.published_at && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-4 text-lca-gold" /> {formatPostDate(post.published_at)}
              </span>
            )}
            {post.pinned === 1 && (
              <span className="inline-flex items-center gap-1.5"><Pin className="size-3.5 text-lca-gold" /> Pinned</span>
            )}
          </span>
        }
      />

      {/* The reading column starts where the title does, at the hero's left edge, with the latest posts beside it from 1024 pixels (decision 119). */}
      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 py-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <article className="min-w-0 max-w-3xl">
          {post.image_url && (
            <img src={post.image_url} alt="" className="mb-8 aspect-[1.91/1] w-full rounded-xl border bg-muted object-cover" />
          )}
          {summary && <p className="text-lg leading-relaxed text-ink sm:text-xl">{summary}</p>}
          {post.body_html && !bodyRepeats && (
            <div
              className={cn('text-base leading-7 text-foreground sm:text-[17px] sm:leading-8', summary && 'mt-6 border-t pt-6', BODY)}
              // Sanitised server-side on save (functions/utils/posts.ts) and again here.
              dangerouslySetInnerHTML={{ __html: safeHtml(post.body_html) }}
            />
          )}
          {post.facebook_url && (
            <p className="mt-6 text-sm text-muted-foreground">
              <a href={post.facebook_url} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
                First posted on our Facebook page ↗<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          )}
          {post.link_url && (
            <Button asChild className={cn('mt-8', ACTION_SIZE, GOLD)}>
              {external ? (
                <a href={post.link_url} target="_blank" rel="noopener noreferrer">
                  {post.link_label ?? 'Learn more'} <ArrowRight className="size-4" />
                </a>
              ) : (
                <Link to={post.link_url}>
                  {post.link_label ?? 'Learn more'} <ArrowRight className="size-4" />
                </Link>
              )}
            </Button>
          )}
          <div className="mt-10 border-t pt-6">
            <Link to="/news" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" /> All news
            </Link>
          </div>
        </article>

        <MorePosts current={post.slug} />
      </div>
    </div>
  )
}
