// src/components/home/NewsBand.tsx
//
// The homepage's news. While LCA has news posts showing (each post shows
// until its end date, migration 0110), the three latest sit beside the
// compact Facebook and Instagram feed, side by side from a tablet up. With
// none showing, which is most weeks, there is no empty news box: the band is
// the social feed itself, its cards drawn by what each post has. A failed
// news list is taken as none.
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { SocialFeed } from '@/components/SocialFeed'
import { formatDate } from '@/lib/format'
import type { ApiPost } from '@/areas/events/api'

export function NewsBand({ posts, loading }: { posts: ApiPost[]; loading: boolean }) {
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
