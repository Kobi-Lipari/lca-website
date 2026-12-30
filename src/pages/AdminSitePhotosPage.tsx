// src/pages/AdminSitePhotosPage.tsx
//
// /admin/site-photos (sitePhotos): the photos the site shows in named places, chosen without a code change. For an LCA admin, the
// holder of the President seat and the holder of the Media manager seat, the seats with the second sign-in step only while the
// authenticator switch is on; the server checks
// every call (functions/api/admin/site-photos.ts), and the route lets the two seats in the way the Mail archive does.
import { Link } from 'react-router-dom'
import { usePageTitle } from '@/hooks/usePageTitle'
import { SitePhotosManager } from '@/areas/admin/SitePhotosManager'
import { PageHelp } from '@/areas/admin/components/PageHelp'

/** The pictures kept elsewhere in Admin, each with its own upload. */
const ELSEWHERE = [
  { to: '/admin/board-seats', label: 'Board seats: officer photos' },
  { to: '/admin/clubs', label: 'Clubs: logo and up to six photos' },
  { to: '/admin/news', label: 'News posts: post picture' },
  { to: '/admin/sponsors', label: 'Sponsors: sponsor logos' },
  { to: '/admin/champions', label: 'State champions: photo address' },
] as const

export function AdminSitePhotosPage() {
  usePageTitle('Site photos')
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground"><Link to="/admin" className="underline underline-offset-2">Admin</Link> › Site photos</p>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Site photos</h1>
        <p className="max-w-[70ch] text-muted-foreground">
          Change the pictures the site shows in its top bands without touching code. Each place has a name. Take every photo down and the site goes back to its built-in picture.
          Every change is written to Admin activity.
        </p>
        <PageHelp id="site-photos" moreOnly />
      </header>
      <SitePhotosManager />
      <section aria-labelledby="photos-elsewhere" className="space-y-2 rounded-lg border border-border bg-card p-4">
        <h2 id="photos-elsewhere" className="text-lg font-semibold text-ink">Pictures kept elsewhere in Admin</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {ELSEWHERE.map((l) => <li key={l.to}><Link to={l.to} className="inline-flex min-h-11 items-center underline underline-offset-2">{l.label}</Link></li>)}
        </ul>
      </section>
    </div>
  )
}
