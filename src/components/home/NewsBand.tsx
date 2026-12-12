// src/components/home/NewsBand.tsx
//
// The homepage's news. While LCA has news posts showing (each post shows
// until its end date, migration 0110), the three latest sit beside the
// compact Facebook and Instagram feed, side by side from a tablet up. With
// none showing, which is most weeks, there is no empty news box: the band is
// the social feed itself, its cards drawn by what each post has. A failed
// news list is taken as none.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { SocialFeed } from '@/components/SocialFeed'
import { formatDate } from '@/lib/format'
import { FEATURES } from '@/lib/features'
import { isLive, navEntry } from '@/lib/nav'
import { DISPLAY } from '@/components/home/homeType'
import { isLongPost, layoutNews, postPath, sourceOf } from '@/components/home/newsActive'
import { photoName } from '@/lib/instagram'
import { cn } from '@/lib/utils'
import { useInstagramPosts } from '@/components/useInstagramPosts'
import type { InstagramPost } from '@domain/contracts'
import type { ApiPost } from '@/areas/events/api'

/**
 * News. With homeNewsV2 on it is the spec's layout (section 5.6) and draws nothing at all when no post is from
 * the last 30 days; otherwise the band as it was.
 */
export function NewsBand({ posts, loading, now, instagram }: { posts: ApiPost[]; loading: boolean; now?: Date; instagram?: InstagramPost[] }) {
  return FEATURES.homeNewsV2 ? <NewsBandV2 posts={posts} loading={loading} now={now} instagram={instagram} /> : <NewsBandOld posts={posts} loading={loading} />
}

const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const
const CAPS = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted'
const GOLD_LINK = 'inline-flex min-h-11 items-center text-[13px] font-semibold text-gold-ink hover:underline hover:underline-offset-4'

/** "Sat, Dec 5" for a post, or nothing for one with no date. */
const dayOf = (p: ApiPost) => (p.published_at ? formatDate(p.published_at) : '')

/** The line above a post: where it was posted, then the day. Shown in capitals by the style, never typed that way. */
function Meta({ post, className }: { post: ApiPost; className?: string }) {
  return <p className={cn(CAPS, className)}>{[sourceOf(post), dayOf(post)].filter(Boolean).join(' · ')}</p>
}

/** The line that sends a reader to the post where it was first posted, or to its page here when it was not on Facebook. */
function ReadMore({ post, words }: { post: ApiPost; words: { facebook: string; site: string } }) {
  return post.facebook_url
    ? <a href={post.facebook_url} {...EXTERNAL} className={GOLD_LINK}>{words.facebook}<span className="sr-only"> (opens in a new tab)</span></a>
    : <Link to={postPath(post)} className={GOLD_LINK}>{words.site}</Link>
}

/** The title of a brief. A post that links out takes the reader there, with a ↗ in front. */
function BriefTitle({ post }: { post: ApiPost }) {
  const cls = cn(DISPLAY, '-my-2.5 block py-2.5 text-[19px] leading-[1.3] text-ink hover:underline hover:underline-offset-4')
  if (post.link_url) {
    return (
      <a href={post.link_url} {...EXTERNAL} className={cls}>
        <span aria-hidden="true">↗ </span>{post.title}<span className="sr-only"> (opens in a new tab)</span>
      </a>
    )
  }
  return <Link to={postPath(post)} className={cls}>{post.title}</Link>
}

/** The lead's photo. One that fails to load (an expired address) is taken out, frame and all, leaving the story's words. */
function LeadPicture({ src }: { src: string }) {
  const [broken, setBroken] = useState(false)
  if (!src || broken) return null
  return <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className="aspect-video w-full rounded-[10px] object-cover" />
}

function Brief({ post }: { post: ApiPost }) {
  const long = isLongPost(post)
  return (
    <li className="border-b border-hairline py-3.5">
      <Meta post={post} />
      <div className="mt-1"><BriefTitle post={post} /></div>
      {long && (
        <>
          <p className="mt-1 line-clamp-3 text-[15px] leading-normal text-ink-muted">{post.summary}</p>
          <ReadMore post={post} words={{ facebook: 'Read the rest on Facebook →', site: 'Read the rest →' }} />
        </>
      )}
    </li>
  )
}

/** The Instagram photo row. Drawn only while the instagram switch is on, and with no photo it draws nothing. */
function InstagramRow({ photos }: { photos?: InstagramPost[] }) {
  return photos ? <InstagramPhotos list={photos} /> : <InstagramFetched />
}

function InstagramFetched() {
  const { posts } = useInstagramPosts(6)
  return <InstagramPhotos list={posts ?? []} />
}

function InstagramPhotos({ list: all }: { list: InstagramPost[] }) {
  const list = all.slice(0, 6)
  if (list.length === 0) return null
  const account = navEntry('instagram')
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className={CAPS}>From Instagram</h3>
        <a href={account.href ?? ''} {...EXTERNAL} className={GOLD_LINK}>Follow on Instagram →<span className="sr-only"> (opens in a new tab)</span></a>
      </div>
      <ul className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {list.map((post) => (
          <li key={post.id}>
            <a href={post.permalinkUrl} {...EXTERNAL} className="block aspect-square overflow-hidden rounded-md bg-surface-2">
              <img src={post.imageUrl} alt={photoName(post)} loading="lazy" className="size-full object-cover" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * News, A2: the newest post with a photo as the lead and the other recent posts In brief. While the instagram
 * switch is on a row of photos follows. With no post from the last 30 days nothing is drawn, not even the heading.
 */
export function NewsBandV2({ posts, loading, now, instagram, instagramLive }: { posts: ApiPost[]; loading: boolean; now?: Date; instagram?: InstagramPost[]; instagramLive?: boolean }) {
  const layout = loading ? null : layoutNews(posts, now)
  if (!layout) return null
  const { lead, brief } = layout
  const facebook = navEntry('facebook')
  // instagramLive lets a test page draw the row without the switch; the page itself passes nothing.
  const instagramOn = instagramLive ?? isLive('instagram')
  return (
    <section aria-labelledby="news-heading" className="px-4 py-7 sm:px-7 lg:px-10 lg:py-11">
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t-[3px] border-double border-ink pt-3">
          <h2 id="news-heading" className={cn(DISPLAY, 'text-[23px] text-ink sm:text-[28px]')}>News</h2>
          <p className="flex items-center gap-x-3 text-sm">
            <span className="text-ink-muted">Follow</span>
            <a href={facebook.href ?? ''} {...EXTERNAL} className="inline-flex min-h-11 items-center font-semibold text-gold-ink hover:underline hover:underline-offset-4">Facebook<span className="sr-only"> (opens in a new tab)</span></a>
            {instagramOn && <a href={navEntry('instagram').href ?? ''} {...EXTERNAL} className="inline-flex min-h-11 items-center font-semibold text-gold-ink hover:underline hover:underline-offset-4">Instagram<span className="sr-only"> (opens in a new tab)</span></a>}
          </p>
        </div>
        <div className={cn('mt-4 grid gap-8', lead && brief.length > 0 && 'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8')}>
          {lead && (
            <article>
              <LeadPicture src={lead.image_url ?? ''} />
              <Meta post={lead} className="mt-3.5" />
              <h3 className={cn(DISPLAY, 'mt-1.5 text-[26px] sm:text-[30px]')}>
                <Link to={postPath(lead)} className="-my-2.5 block py-2.5 text-ink hover:underline hover:underline-offset-4">{lead.title}</Link>
              </h3>
              <p className="text-sm text-ink-muted">
                Photo post · <ReadMore post={lead} words={{ facebook: 'View on Facebook →', site: 'Read the story →' }} />
              </p>
            </article>
          )}
          {brief.length > 0 && (
            <div>
              <h3 className={cn(CAPS, 'border-b border-ink pb-1.5 text-ink')}>In brief</h3>
              <ul>{brief.map((p) => <Brief key={p.id} post={p} />)}</ul>
            </div>
          )}
        </div>
        {instagramOn && <InstagramRow photos={instagram} />}
      </div>
    </section>
  )
}

function NewsBandOld({ posts, loading }: { posts: ApiPost[]; loading: boolean }) {
  if (!loading && posts.length === 0) {
    return (
      <section aria-labelledby="news-heading" className="border-b border-border px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-end justify-between gap-4">
            <h2 id="news-heading" className="text-xl font-bold text-ink sm:text-2xl">News</h2>
            <Link to="/news" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink hover:underline">All news <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
          </div>
          <div className="mt-5">
            <SocialFeed variant="full" limit={6} />
          </div>
        </div>
      </section>
    )
  }
  return (
    <section aria-labelledby="news-heading" className="border-b border-border px-4 py-10 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[3fr_2fr]">
        <div>
          <div className="flex items-end justify-between gap-4">
            <h2 id="news-heading" className="text-xl font-bold text-ink sm:text-2xl">News</h2>
            <Link to="/news" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink hover:underline">All news <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
          </div>
          <div className="mt-5 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
            {loading ? (
              Array.from({ length: 3 }, (_, i) => <div key={i} aria-hidden="true" className="h-[5.5rem] bg-muted/40" />)
            ) : (
              posts.map((p) => (
                <Link key={p.id} to={`/news/${p.slug}`} className="block px-5 py-4 transition-colors hover:bg-muted/40">
                  {p.published_at && <span className="block text-sm text-ink-muted">{formatDate(p.published_at, { year: true })}</span>}
                  <span className="mt-0.5 block text-base font-semibold text-ink">{p.title}</span>
                  {p.summary && <span className="mt-1 line-clamp-2 block text-sm text-ink-muted">{p.summary}</span>}
                </Link>
              ))
            )}
          </div>
        </div>
        <div className="self-start overflow-hidden rounded-xl border border-hairline bg-surface">
          <SocialFeed variant="compact" limit={4} tallLink />
        </div>
      </div>
    </section>
  )
}
