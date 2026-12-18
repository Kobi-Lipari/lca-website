// src/pages/fixtures/AdminSitePhotosFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage draws it at
// /__fixtures/admin-site-photos. The photos on Admin's Site photos page (SitePhotosManager) on their own, so it needs neither the
// sitePhotos switch nor a sign-in; the spec answers the page's requests and the stored pictures in the browser, and nothing
// reaches the server.
import { SitePhotosManager } from '@/areas/admin/SitePhotosManager'

export function AdminSitePhotosFixture() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Site photos</h1>
      <SitePhotosManager />
    </div>
  )
}
