// src/components/SocialFeed.tsx
//
// LCA's news from Facebook, and from Instagram while the instagram switch is
// on, as one feed: the main news on the News page and in the homepage's news
// band. The posts come from /api/facebook-posts and /api/instagram-posts and
// are mixed, newest first, by domain/news/socialFeed.ts, which also drops a
// post with nothing to show and shows a post put on both feeds once.
//
// Each post is drawn by what it has (cardLayout):
//   gallery    two to four pictures, side by side, its words under them
//   photo      its picture, a video's cover with a play mark, its words cut short under it
//   link       a shared link's title and site in a small panel, no picture box
//   long-text  words alone, cut at a whole word, with Read more
//   text       a few words alone: a short quote card, as tall as its words
// Cut words end with "Read more on Facebook" (or Instagram); the whole card
// opens the post there, in a new tab.
//
// variant="full" lays the cards out, each card as tall as its own content, so a
// short post is never stretched to the height of a photo beside it. A post
// with fewer than 12 words of its own is not drawn as a card; one line under
// the cards says how many there are and where they are.
// variant="compact" is the narrow column beside the site's own news: one row
// a post, with a small picture when it has one.
//
// Either feed failing leaves the other; Instagram without a key answers an
// empty list, so the feed shows Facebook alone. Only when both fail does the
// feed say so, with a link to the Facebook page.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { FacebookIcon } from '@/components/ui/FacebookIcon'
import { PageHold } from '@/components/layout/PageHold'
import { InstagramIcon } from '@/components/ui/SocialIcons'
import { StaleFeedDot } from '@/components/StaleFeedDot'
import { PREVIEW_HEAD, PREVIEW_ROW } from '@/components/previewRows'
import { FEATURES } from '@/lib/features'
import { formatEventDate } from '@/lib/format'
import { INSTAGRAM_URL } from '@/lib/nav'
import {
  CAPTION_LIMIT,
  cardLayout,
  cardText,
  TEXT_CARD_LIMIT,
  trimText,
  fromFacebook,
  fromInstagram,
  isShortText,
  linkHost,
  mixFeeds,
  sourceName,
  type FacebookFeedItem,
  type InstagramFeedItem,
  type SocialPost,
  withoutBroken,
} from '@domain/news/socialFeed'
import { cardTitle, plainDay, sourceTag, splitThin, thinLine, tidyFeed } from '@domain/news/newsTidy'
import { useSiteSwitch } from '@/lib/siteSettings'
import { withoutEmoji } from '@/lib/utils'
import { LoadingList } from '@/components/layout/LoadingRows'

export const FACEBOOK_PAGE_URL = 'https://www.facebook.com/LouisianaChessAssociation'

interface FeedState {
  posts: SocialPost[] | null
  /** Both feeds failed: nothing to show and something to say. */
  failed: boolean
  /** When a feed's answer is its saved copy (stale: true), the time it was saved. */
  savedAt: { facebook: string | null; instagram: string | null }
}

type Answer<T> = { posts: T[]; savedAt: string | null } | null

async function read<T>(url: string): Promise<Answer<T>> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const data = (await res.json()) as { posts?: unknown; stale?: unknown; cachedAt?: unknown }
    const posts = Array.isArray(data.posts) ? (data.posts as T[]) : []
    return { posts, savedAt: data.stale === true && typeof data.cachedAt === 'string' ? data.cachedAt : null }
  } catch {
    return null
  }
}

/** Both feeds, mixed. Instagram is asked only while its switch is on. */
function useSocialFeed(limit: number): FeedState {
  // Admin's Site settings can take Instagram away while its switch is on.
  const instagramOn = useSiteSwitch('instagram')
  const [state, setState] = useState<FeedState>({ posts: null, failed: false, savedAt: { facebook: null, instagram: null } })
  useEffect(() => {
    let cancelled = false
    Promise.all([
      read<FacebookFeedItem>(`/api/facebook-posts?limit=${limit}`),
      instagramOn ? read<InstagramFeedItem>(`/api/instagram-posts?limit=${Math.min(limit, 12)}`) : Promise.resolve(null),
    ]).then(([facebook, instagram]) => {
      if (cancelled) return
      const fb = (facebook?.posts ?? []).filter((p) => p && typeof p.id === 'string').map(fromFacebook)
      const ig = (instagram?.posts ?? []).filter((p) => p && typeof p.id === 'string').map(fromInstagram)
      // With newsTidy on, posts with no words of their own are left out before the places are shared out, and LCA's own
      // posts come first.
      const tidy = FEATURES.newsTidy
      setState({
        posts: tidy ? tidyFeed(mixFeeds(tidyFeed(fb), tidyFeed(ig), limit)) : mixFeeds(fb, ig, limit),
        failed: facebook === null && (instagram === null || ig.length === 0),
        savedAt: { facebook: facebook?.savedAt ?? null, instagram: instagram?.savedAt ?? null },
      })
    })
    return () => {
      cancelled = true
    }
  }, [limit, instagramOn])
  return state
}

// The play and link marks are drawn here rather than taken from the icon library: each library icon used on the
// homepage and on a page opened later becomes a file of its own on the first load (scripts/check-chunks.ts).

/** A play triangle, over a video's cover. */
function PlayMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 translate-x-px" fill="currentColor">
      <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z" />
    </svg>
  )
}

/** Two chain links, beside a shared link's title. */
function LinkMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 17H7A5 5 0 0 1 7 7h2" />
      <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
      <line x1="8" x2="16" y1="12" y2="12" />
    </svg>
  )
}

function SourceMark({ post, className }: { post: SocialPost; className?: string }) {
  return post.source === 'facebook' ? <FacebookIcon className={className} /> : <InstagramIcon className={className} />
}

/**
 * The line over a card's words. With newsTidy on it is a small source tag (the source's mark and its name in words) and a plain date; otherwise where it was posted, in words, and the date.
 */
function CardHead({ post }: { post: SocialPost }) {
  if (FEATURES.newsTidy) {
    return (
      <span className="flex items-center gap-2 text-[11px] text-ink-muted">
        <span data-slot="source-tag" className="inline-flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 font-medium text-ink-muted">
          <SourceMark post={post} className="size-3" />
          <span>{sourceTag(post.source)}</span>
        </span>
        <span>{plainDay(post.createdAt)}</span>
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
      {post.source === 'facebook' ? <FacebookIcon className="size-3.5 text-gold-ink" /> : <InstagramIcon className="size-3.5 text-gold-ink" />}
      <span>{sourceName(post.source)}</span>
      <span aria-hidden="true">·</span>
      <span>{formatEventDate(post.createdAt)}</span>
    </span>
  )
}

function ReadMore({ post }: { post: SocialPost }) {
  return (
    <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ink underline-offset-4 group-hover:underline">
      Read more on {sourceName(post.source)} <ArrowRight aria-hidden="true" className="size-3" />
    </span>
  )
}

/** One, two, three or four pictures: one fills the box; two sit side by side; three put one across the top; four make a square. */
function Pictures({ post, onBroken }: { post: SocialPost; onBroken?: (src: string) => void }) {
  const [first, ...rest] = post.images
  if (rest.length === 0) {
    return (
      <span className="relative block">
        <img src={first} alt="" loading="lazy" decoding="async" onError={() => onBroken?.(first)} className="aspect-[4/3] w-full bg-muted object-cover" />
        {post.video && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-brand-navy/90 text-white">
              <PlayMark />
              <span className="sr-only">Video</span>
            </span>
          </span>
        )}
      </span>
    )
  }
  const three = post.images.length === 3
  return (
    <span className="grid grid-cols-2 gap-0.5 bg-muted" data-pictures={post.images.length}>
      {post.images.map((src, i) => (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => onBroken?.(src)}
          className={three && i === 0 ? 'col-span-2 aspect-[2/1] w-full object-cover' : 'aspect-square w-full object-cover'}
        />
      ))}
      <span className="sr-only">{post.images.length} photos</span>
    </span>
  )
}

/** A neutral tile where a picture has stopped loading (newsTidy): no broken frame, and the post still opens. */
function PictureTile({ post }: { post: SocialPost }) {
  return (
    <span data-slot="picture-tile" className="flex h-20 items-center justify-center bg-surface-2 text-ink-muted">
      <SourceMark post={post} className="size-6" />
      <span className="sr-only">{post.video ? 'A video' : 'A photo'} on {sourceTag(post.source)}</span>
    </span>
  )
}

/** The words of a card with newsTidy on: its own first sentence as the title, and what follows it, cut to fit the card. */
function tidyWords(post: SocialPost): { title: string; text: string; cut: boolean } {
  const layout = cardLayout(post)
  const { title, rest } = cardTitle(post.text)
  const limit = layout === 'photo' || layout === 'gallery' || layout === 'link' ? CAPTION_LIMIT : TEXT_CARD_LIMIT
  return { title, ...trimText(rest, limit) }
}

const CARD_LOOK = 'group block scroll-mt-2 overflow-hidden rounded-xl border border-hairline bg-surface shadow-sm transition-shadow hover:shadow-md'
/** Today's feed is laid out in columns, each card its own height; with newsTidy the cards stand in rows of equal height (the grid gives the gap), so no column ends short of its neighbours. */
const card = () => (FEATURES.newsTidy ? CARD_LOOK : `${CARD_LOOK} mb-4 break-inside-avoid`)

/** A post's title for the lead-and-list layout: its own first sentence, or its link's title, with no emoji. */
function leadTitle(post: SocialPost): string {
  return withoutEmoji(cardTitle(post.text).title) || withoutEmoji(post.linkTitle ?? '') || `${sourceName(post.source)} post`
}

/** The newest post as one wide card (newsLeadCard). Its footer says where to read it and, when these are saved posts, that. */
function LeadCard({ post, onBroken, note }: { post: SocialPost; onBroken: (src: string) => void; note: ReactNode }) {
  const { text } = tidyWords(post)
  const picture = post.images[0]
  const link = { href: post.permalinkUrl, target: '_blank', rel: 'noopener noreferrer' } as const
  return (
    <article data-slot="news-lead" className="rounded-2xl border border-hairline bg-surface shadow-sm">
      <div className={picture ? 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]' : undefined}>
        {picture && (
          <img src={picture} alt="" width={640} height={400} decoding="async" onError={() => onBroken(picture)}
            className="aspect-[16/10] size-full rounded-t-2xl bg-muted object-cover md:rounded-l-2xl md:rounded-tr-none" />
        )}
        <div className="min-w-0 p-5 sm:p-6">
          <CardHead post={post} />
          <h3 className="mt-2 break-words text-2xl font-bold leading-tight text-ink sm:text-3xl">
            <a {...link} className="hover:underline">{leadTitle(post)}<span className="sr-only"> (on {sourceName(post.source)}, opens in a new tab)</span></a>
          </h3>
          {text && <p className="mt-3 line-clamp-4 text-[15px] leading-relaxed text-ink">{text}</p>}
        </div>
      </div>
      <footer className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-t border-hairline px-5 py-1 sm:px-6">
        <a {...link} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink underline underline-offset-4">
          Read more on {sourceName(post.source)} <ArrowRight aria-hidden="true" className="size-3" />
        </a>
        {note}
      </footer>
    </article>
  )
}

/** The posts before the lead, a date and a title each (newsLeadCard). */
function OlderPosts({ posts }: { posts: readonly SocialPost[] }) {
  return (
    <ul aria-label="Older posts" className="mt-4 divide-y divide-hairline border-y border-hairline">
      {posts.map((post) => (
        <li key={post.key} className="flex flex-col gap-x-4 py-1 sm:flex-row sm:items-center">
          <span className="shrink-0 pt-2 text-sm text-ink-muted sm:w-48 sm:pt-0">{FEATURES.newsTidy ? plainDay(post.createdAt) : formatEventDate(post.createdAt)}</span>
          <a href={post.permalinkUrl} target="_blank" rel="noopener noreferrer"
            className="flex min-h-11 min-w-0 flex-1 items-start gap-2 py-2.5 font-semibold text-ink [overflow-wrap:anywhere] hover:underline">
            <SourceMark post={post} className="mt-1 size-4 shrink-0 text-ink-muted" />
            <span className="min-w-0">{leadTitle(post)}<span className="sr-only"> (on {sourceName(post.source)}, opens in a new tab)</span></span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/** One post as a card, drawn by what it has. */
export function SocialCard({ post, onBroken }: { post: SocialPost; onBroken?: (src: string) => void }) {
  const layout = cardLayout(post)
  const tidy = FEATURES.newsTidy
  const words = tidy ? tidyWords(post) : { title: '', ...cardText(post) }
  const link = { href: post.permalinkUrl, target: '_blank', rel: 'noopener noreferrer', 'data-layout': layout } as const
  // With newsTidy on, the card's own first sentence is its title and the rest follows in the body style.
  const title = (cls: string) => (words.title ? <span data-slot="card-title" className={cls}>{words.title}</span> : null)
  const body = (cls: string) => (words.text ? <span className={cls}>{words.text}</span> : null)
  // A post whose picture has stopped loading shows a neutral tile with newsTidy on, never a broken frame.
  const tile = tidy && post.pictureGone && post.images.length === 0 ? <PictureTile post={post} /> : null

  if (layout === 'photo' || layout === 'gallery') {
    return (
      <a {...link} className={card()}>
        <Pictures post={post} onBroken={onBroken} />
        <span className="block border-t-2 border-lca-gold p-4">
          <CardHead post={post} />
          {tidy ? (
            <>
              {title('mt-1.5 block text-base font-semibold leading-snug text-ink')}
              {body('mt-1 block text-sm leading-relaxed text-ink')}
            </>
          ) : words.text ? (
            <span className="mt-1.5 block text-sm leading-relaxed text-ink">{words.text}</span>
          ) : (
            <span className="sr-only">{post.video ? 'A video' : layout === 'gallery' ? 'Photos' : 'A photo'}</span>
          )}
          {words.cut && <ReadMore post={post} />}
        </span>
      </a>
    )
  }

  if (layout === 'link') {
    const host = linkHost(post)
    return (
      <a {...link} className={card()}>
        <span className="block p-4">
          <CardHead post={post} />
          {tidy ? (
            <>
              {title('mt-1.5 block text-base font-semibold leading-snug text-ink')}
              {body('mt-1 block text-sm leading-relaxed text-ink')}
            </>
          ) : (
            words.text && <span className="mt-1.5 block text-sm leading-relaxed text-ink">{words.text}</span>
          )}
          <span className="mt-3 flex items-start gap-3 rounded-lg bg-brand-navy p-3 text-white">
            <LinkMark />
            <span className="min-w-0">
              {post.linkTitle && <span className="block text-sm font-semibold leading-snug">{post.linkTitle}</span>}
              {host && <span className="block text-xs text-white/80">{host}</span>}
            </span>
          </span>
          {words.cut && <ReadMore post={post} />}
        </span>
      </a>
    )
  }

  // Words alone. A short post is a quote: larger words, a gold rule, no empty space under them.
  const short = isShortText(post)
  return (
    <a {...link} className={`${card()} border-l-[3px] border-l-lca-gold`}>
      {tile}
      <span className="block p-4">
        <CardHead post={post} />
        {tidy ? (
          <>
            {title(short ? 'mt-1.5 block text-lg font-semibold leading-snug text-ink' : 'mt-1.5 block text-base font-semibold leading-snug text-ink')}
            {body('mt-1 block text-sm leading-relaxed text-ink')}
          </>
        ) : (
          <span className={short ? 'mt-1.5 block text-lg font-semibold leading-snug text-ink' : 'mt-1.5 block text-sm leading-relaxed text-ink'}>
            {words.text}
          </span>
        )}
        {words.cut && <ReadMore post={post} />}
      </span>
    </a>
  )
}

/** One post as a row of the narrow column: a small picture when it has one, and its words cut to two lines. */
function SocialRow({ post, onBroken }: { post: SocialPost; onBroken?: (src: string) => void }) {
  const words = cardText(post)
  const text = (FEATURES.newsTidy && cardTitle(post.text).title) || words.text || post.linkTitle || (post.video ? 'Shared a video' : post.images.length > 1 ? 'Shared photos' : 'Shared a photo')
  return (
    <a href={post.permalinkUrl} target="_blank" rel="noopener noreferrer" className={`${PREVIEW_ROW} flex items-start gap-3`} data-layout={cardLayout(post)}>
      {post.images[0] && (
        <img src={post.images[0]} alt="" loading="lazy" decoding="async" onError={() => onBroken?.(post.images[0])} className="size-14 shrink-0 rounded-md bg-muted object-cover" />
      )}
      <span className="min-w-0">
        <span className="line-clamp-2 block text-[13px] font-medium text-foreground">{text}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
          <SourceMark post={post} className="size-3" />
          {FEATURES.newsTidy
            ? <><span className="sr-only">{sourceTag(post.source)}</span>{plainDay(post.createdAt)}</>
            : <>{sourceName(post.source)} · {formatEventDate(post.createdAt)}</>}
        </span>
      </span>
    </a>
  )
}

/** The dot beside a feed's links. With `labeled` it carries words, so a visitor reads what it reports. */
function StaleDots({ savedAt, labeled = false }: { savedAt: FeedState['savedAt']; labeled?: boolean }) {
  if (!FEATURES.feedStaleNote) return null
  return (
    <>
      {savedAt.facebook && <StaleFeedDot feed="facebook" cachedAt={savedAt.facebook} label={labeled ? 'Facebook posts may be out of date' : undefined} />}
      {FEATURES.instagram && savedAt.instagram && <StaleFeedDot feed="instagram" cachedAt={savedAt.instagram} label={labeled ? 'Instagram posts may be out of date' : undefined} />}
    </>
  )
}

interface SocialFeedProps {
  variant: 'compact' | 'full'
  limit?: number
  /** Draws the Follow us link as a 44 pixel high target (the new home page). */
  tallLink?: boolean
  /** Holds the window's height, with the footer left out, while the posts load (the News page). */
  hold?: boolean
  /** The full variant as one lead card and a short list of older posts (the News page with newsLeadCard on). */
  lead?: boolean
}

export function SocialFeed({ variant, limit = variant === 'compact' ? 4 : 9, tallLink = false, hold = false, lead = false }: SocialFeedProps) {
  const { posts: fetched, failed, savedAt } = useSocialFeed(limit)
  // A picture that does not load (an old Facebook address that has expired) is taken out of its post: the card is
  // then words alone with no empty frame, and a photo with no words is dropped from the list.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const onBroken = useCallback((src: string) => setBroken((before) => (before.has(src) ? before : new Set(before).add(src))), [])
  const posts = useMemo(() => (fetched ? withoutBroken(fetched, broken) : null), [fetched, broken])
  const instagram = useSiteSwitch('instagram')
  // A post with fewer than 12 words of its own is not a card: it is counted in one line under the cards.
  const { cards, thin } = useMemo(() => splitThin(posts ?? []), [posts])

  if (variant === 'compact') {
    return (
      <>
        <div className={PREVIEW_HEAD}>
          <div className="flex items-center gap-2">
            <FacebookIcon className="size-3.5 text-gold-ink" />
            {instagram && <InstagramIcon className="size-3.5 text-gold-ink" />}
            <span className="text-[13px] font-semibold text-foreground">{instagram ? 'Facebook and Instagram' : 'Facebook'}</span>
          </div>
          <div className="flex items-center gap-1">
            <a
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center gap-0.5 text-xs text-ink hover:underline${tallLink ? ' min-h-11' : ''}`}
            >
              Follow us <ArrowRight className="size-3" />
            </a>
            {posts && posts.length > 0 && <StaleDots savedAt={savedAt} />}
          </div>
        </div>
        <div>
          {failed ? (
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
            posts.map((post) => <SocialRow key={post.key} post={post} onBroken={onBroken} />)
          )}
        </div>
      </>
    )
  }

  return (
    <div>
      {failed ? (
        <p className="text-sm text-ink-muted">
          Couldn't load our posts right now. You can still{' '}
          <a href={FACEBOOK_PAGE_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
            visit our Facebook page
          </a>
          .
        </p>
      ) : posts === null ? (
        hold ? <PageHold><LoadingList words="Loading posts…"><p className="text-sm text-ink-muted" role="status">Loading posts…</p></LoadingList></PageHold> : <LoadingList words="Loading posts…"><p className="text-sm text-ink-muted" role="status">Loading posts…</p></LoadingList>
      ) : posts.length === 0 ? (
        <p className="text-sm text-ink-muted">No recent posts to show here. See everything on our Facebook page.</p>
      ) : lead && cards.length > 0 ? (
        <>
          <LeadCard post={cards[0]} onBroken={onBroken} note={<StaleDots savedAt={savedAt} labeled />} />
          {cards.length > 1 && <OlderPosts posts={cards.slice(1)} />}
          {thin.length > 0 && <p data-slot="thin-posts" className="mt-4 text-sm text-ink-muted">{thinLine(thin)}</p>}
        </>
      ) : (
        <>
          {cards.length > 0 && (
            <div className={FEATURES.newsTidy ? 'grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'gap-4 sm:columns-2 lg:columns-3'}>
              {cards.map((post) => <SocialCard key={post.key} post={post} onBroken={onBroken} />)}
            </div>
          )}
          {thin.length > 0 && <p data-slot="thin-posts" className="mt-4 text-sm text-ink-muted">{thinLine(thin)}</p>}
        </>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-6">
        <a
          href={FACEBOOK_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline"
        >
          See all posts on Facebook <ArrowRight className="size-4" aria-hidden="true" />
        </a>
        {instagram && (
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline"
          >
            Follow us on Instagram <ArrowRight className="size-4" aria-hidden="true" />
          </a>
        )}
        {posts && posts.length > 0 && !(lead && cards.length > 0) && <StaleDots savedAt={savedAt} labeled />}
      </div>
    </div>
  )
}
