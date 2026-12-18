// src/pages/NewsPage.tsx
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Megaphone, Pin } from 'lucide-react'
import { FacebookIcon } from '@/components/ui/FacebookIcon'
import { InstagramIcon } from '@/components/ui/SocialIcons'
import { PageHero } from '@/components/PageHero'
import { SocialFeed } from '@/components/SocialFeed'
import { AssociationPosts } from '@/components/news/AssociationPosts'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { HoldFooter, PageHold } from '@/components/layout/PageHold'
import { LCA } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { getPosts, type ApiPost } from '@/lib/api'
import { formatPostDate } from '@/lib/posts'
import { useSiteSwitch } from '@/lib/siteSettings'
// Re-add when club news is re-enabled:
// import { ExternalLink } from 'lucide-react'
// import { getNews, type ApiNewsItem } from '@/lib/api'

// LCA_GOLD and formatDate are only used by the disabled ClubNewsFeed below —
// uncomment both when club news is re-enabled.

// function formatEventDate(dateStr: string): string {
//   const d = new Date(dateStr + 'T00:00:00')
//   if (isNaN(d.getTime())) return dateStr
//   return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
// }

// ── Club news feed ────────────────────────────────────────────────────────────
// Commented out along with its call site below until club news posting is
// set up for all clubs — uncomment this whole block plus the imports above
// to re-enable.
/*
function ClubNewsFeed({
  news,
  loading,
}: {
  news: ApiNewsItem[]
  loading: boolean
}) {
  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading club news…</p>
  }

  if (news.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-muted/10 px-6 py-10 text-center">
        <Building2 className="mx-auto mb-3 size-8 text-muted-foreground" />
        <p className="font-medium text-ink">No club news yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Updates posted by clubs will appear here.{' '}
          <Link to="/clubs" className="text-ink hover:underline">
            Browse clubs →
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {news.map((item) => {
        const color = item.club_color || LCA_GOLD
        return (
          <div
            key={item.id}
            className="rounded-xl border bg-card p-4 shadow-sm"
            style={{ borderLeftColor: color, borderLeftWidth: 3 }}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
              <span
                className="size-2 flex-shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <Link
                to={`/clubs/${item.club_id}`}
                className="font-medium text-ink transition-colors hover:underline"
              >
                {item.club_name}
              </Link>
              <span className="text-muted-foreground">· {formatEventDate(item.news_date)}</span>
            </div>
            <p className="mt-1.5 font-semibold leading-snug text-ink">{item.title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.excerpt}</p>
          </div>
        )
      })}
    </div>
  )
}
*/

// ── Main page ─────────────────────────────────────────────────────────────────

export function NewsPage() {
  const instagramOn = useSiteSwitch('instagram')
  usePageMeta('news')

  // news/newsLoading state + the getNews() fetch removed along with
  // ClubNewsFeed above — restore both together when re-enabling.

  const [posts, setPosts] = useState<ApiPost[] | null>(null)
  useEffect(() => {
    let cancelled = false
    getPosts(24)
      .then((list) => { if (!cancelled) setPosts(list) })
      .catch(() => { if (!cancelled) setPosts([]) })
    return () => { cancelled = true }
  }, [])

  return (
    <div>
      {/* ── Hero ── */}
      <PageHero
        title={PAGES.news.name} trail={pageTrail('news')}
        subtitle="The latest from the LCA, our clubs, and the Louisiana chess community."
      />

      {FEATURES.newsLead ? (
        <NewsLeadBody posts={posts} instagramOn={instagramOn} />
      ) : (
      <section className="mx-auto max-w-6xl px-6 py-10">
        {/* ── Club news + Facebook ──
            "From the clubs" is temporarily commented out until club news
            posting is set up for all clubs (July 2026) — re-enable by
            uncommenting the block below and switching this back to the
            two-column grid. Facebook feed goes full-width/centered in the
            meantime so the page doesn't look lopsided with an empty left
            column next to a long right one. */}
        {/*
        <div className="grid gap-10 lg:grid-cols-[1fr_minmax(0,520px)]">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                <Building2 className="size-4 text-gold-ink" />
                From the clubs
              </h2>
              <Link to="/clubs" className="flex items-center gap-1 text-xs text-ink hover:underline">
                All clubs <ExternalLink className="size-3" />
              </Link>
            </div>
            <ClubNewsFeed news={news} loading={newsLoading} />
          </div>
          <div>
            <FacebookFeed variant="full" limit={8} />
          </div>
        </div>
        */}

        {/* ── Facebook and Instagram: the main news, first on the page ── */}
        <div className="mb-12">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {/* The Facebook mark, as the homepage's Facebook column has it (decision 119), and Instagram's beside it while it is on. */}
            <FacebookIcon className="size-4 text-gold-ink" />
            {instagramOn && <InstagramIcon className="size-4 text-gold-ink" />}
            {instagramOn ? 'Latest from Facebook and Instagram' : 'Latest from Facebook'}
          </h2>
          <SocialFeed variant="full" limit={9} hold />
        </div>

        {/* ── LCA posts (written in the admin panel → News posts), each shown until its end date; with none showing
            the section is left out, with no empty box. ── */}
        {/* The announcements come in their own request, after the feed: the footer waits for them, so it does not move when they come. */}
        {posts === null && <HoldFooter />}
        {posts !== null && posts.length > 0 && (
        <div className="mb-12">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <Megaphone className="size-4 text-gold-ink" />
            LCA announcements
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <Link
                key={post.id}
                to={`/news/${post.slug}`}
                className="group flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md"
                style={{ borderLeftColor: LCA.gold, borderLeftWidth: 3 }}
              >
                {post.image_url && (
                  <img src={post.image_url} alt="" loading="lazy" className="aspect-[1.91/1] w-full object-cover" />
                )}
                <div className="flex flex-1 flex-col p-4">
                  <p className="mb-1 flex items-center gap-2 text-[11px] font-medium text-ink/80">
                    {/* Under the new look a pinned post says so in words beside
                        the pin, so the gold icon is not the only sign, and the
                        icon is then hidden from screen readers so the word is
                        read once. With newLook off the row is as it was. */}
                    {post.pinned === 1 && (FEATURES.newLook ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-gold-ink">
                        <Pin className="size-3" aria-hidden="true" />
                        Pinned
                      </span>
                    ) : (
                      <Pin className="size-3 text-gold-ink" aria-label="Pinned" />
                    ))}
                    {formatPostDate(post.published_at)}
                  </p>
                  <p className="font-semibold leading-snug text-ink group-hover:underline">{post.title}</p>
                  {post.summary && (
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{post.summary}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
        )}
      </section>
      )}
    </div>
  )
}

/**
 * The page with newsLead on: the association's own posts first, then a short list from Facebook. Nothing is drawn under
 * the hero until the association's posts have answered (the Facebook list is asked at the same time, out of sight), so the
 * list never moves down when a block arrives above it. With no post showing, "From the association" is left out.
 */
function NewsLeadBody({ posts, instagramOn }: { posts: ApiPost[] | null; instagramOn: boolean }) {
  const loaded = posts !== null
  return (
    <>
      {!loaded && <PageHold><p className="mx-auto max-w-3xl px-6 py-10 text-sm text-ink-muted" role="status">Loading posts…</p></PageHold>}
      <section hidden={!loaded} className="mx-auto max-w-3xl px-6 py-10">
        {loaded && posts.length > 0 && <AssociationPosts posts={posts} />}
        <div data-slot="from-facebook">
          <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <FacebookIcon className="size-4 text-ink-muted" />
            {instagramOn && <InstagramIcon className="size-4 text-ink-muted" />}
            {instagramOn ? 'From our Facebook and Instagram pages' : 'From our Facebook page'}
          </h2>
          <SocialFeed variant="list" />
        </div>
      </section>
    </>
  )
}
