// src/pages/fixtures/AdminSponsorsFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage
// draws it at /__fixtures/admin-sponsors. The Sponsors group of Admin's Site settings (SponsorsSettings) on its own, so it
// needs neither the sponsors switch nor a sign-in; the spec answers the group's requests (and the logo pictures) in the
// browser, and nothing reaches the server.
import { SponsorsSettings } from '@/areas/admin/SponsorsSettings'

export function AdminSponsorsFixture() {
  return (
    <main id="main-content" className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Site settings</h1>
      <SponsorsSettings />
    </main>
  )
}
