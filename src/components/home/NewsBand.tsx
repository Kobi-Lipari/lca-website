// src/components/home/NewsBand.tsx
//
// News and Facebook, side by side from a tablet up: the three latest LCA
// posts, each dated with its weekday, beside the compact Facebook feed. Every
// Facebook link stays. A failed or empty news list says so in a plain line and
// the Facebook column carries on by itself.
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { FacebookFeed } from '@/components/FacebookFeed'
import { formatDate } from '@/lib/format'
import type { ApiPost } from '@/areas/events/api'

export function NewsBand({ posts, loading }: { posts: ApiPost[]; loading: boolean }) {
  return (
    <section aria-labelledby="news-heading" className="border-b border-border px-4 py-10 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[3fr_2fr]">
        <div>
          <div className="flex items-end justify-between gap-4">
            <h2 id="news-heading" className="text-xl font-bold text-ink sm:text-2xl">News</h2>
            <Link to="/news" className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:underline">All news <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
          </div>
          <div className="mt-5 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
            {loading ? (
              Array.from({ length: 3 }, (_, i) => <div key={i} aria-hidden="true" className="h-[5.5rem] animate-pulse bg-muted/40 motion-reduce:animate-none" />)
            ) : posts.length === 0 ? (
              <p className="px-5 py-8 text-sm text-ink-muted">No news yet. New posts from LCA will appear here.</p>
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
          <FacebookFeed variant="compact" limit={4} />
        </div>
      </div>
    </section>
  )
}
