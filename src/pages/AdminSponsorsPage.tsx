// src/pages/AdminSponsorsPage.tsx
//
// /admin/sponsors (sponsors): the sponsors shown in the home page's panel, with each one's level and show until day, its logo
// (an uploaded picture or an https address), the random order setting, the two timings and the sponsorship package link. For an
// LCA admin, the President seat's holder and the Media manager seat's holder, the seats with the second sign-in step only while the authenticator switch is on; the server
// decides (requireSponsorManager). The form itself is src/areas/admin/SponsorsSettings.tsx, which saves through
// /api/admin/site-settings/sponsors and keeps the same rows and log entries as before the page existed.
import { Link } from 'react-router-dom'
import { SponsorsHow, SponsorsSettings } from '@/areas/admin/SponsorsSettings'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageHelp } from '@/areas/admin/components/PageHelp'

export function AdminSponsorsPage() {
  usePageTitle('Admin · Sponsors')
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-ink">Sponsors</h1>
        <p className="text-sm text-muted-foreground">
          The sponsors shown in the home page's top panel, and the sponsorship package link for the Become a sponsor page. Every change is kept in the Admin log.
        </p>
        <PageHelp id="sponsors" moreOnly fallback={<SponsorsHow />}><SponsorsHow /></PageHelp>
        <p className="text-sm"><Link to="/admin" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to Admin</Link></p>
      </div>
      <SponsorsSettings title={null} howItWorks={false} />
    </div>
  )
}
