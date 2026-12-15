// src/pages/fixtures/AdminSiteSettingsFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage
// draws it at /__fixtures/admin-site-settings and /__fixtures/admin-site-settings-set. Admin's Site settings page from
// made-up data, with the page's own requests answered here and nothing sent to the server, so axe can read it in every
// look until the test servers can sign in. The second draws it with a next annual meeting already saved.
/* eslint-disable no-restricted-properties, react-hooks/set-state-in-effect -- a test page for the accessibility build only: it stands in for the page's own requests (so it names window.fetch) and draws the page once the stand-in is in place. */
import { useEffect, useState } from 'react'
import { AdminSiteSettingsPage } from '@/pages/AdminSiteSettingsPage'
import type { AdminSiteSettingsResponse } from '@domain/contracts/siteSettings'

const SAVED = { date: '2027-09-04', time: '10:00', place: 'A made-up hall, Baton Rouge', link: 'https://example.org/join' }

function pageOf(meeting: typeof SAVED | null): AdminSiteSettingsResponse {
  return {
    settings: [
      { name: 'memberImport', group: 'Members', label: 'Past member import', help: 'Admins can add past members from a list.', kind: 'switch', value: 'on', events: [], on: true, locked: null, changedAt: null, changedBy: null },
      { name: 'feedStaleNote', group: 'News', label: 'Note when the Facebook feed is out of date', help: 'The home page says so when the feed shows saved posts.', kind: 'switch', value: 'off', events: [], on: false, locked: null, changedAt: '2026-12-01 15:00:00', changedBy: 'A made-up admin' },
    ],
    log: [],
    events: [],
    nextMeeting: { value: meeting, changedAt: meeting ? '2026-12-10 16:00:00' : null, changedBy: meeting ? 'A made-up admin' : null },
  }
}

export function AdminSiteSettingsFixture({ saved }: { saved: boolean }) {
  // The page asks for its data as it mounts, so the stand-in is in place before the first render's effects run.
  const [real] = useState(() => window.fetch)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let current = saved ? SAVED : null
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('/api/admin/site-settings/next-meeting')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { value: typeof SAVED | null }
        current = body.value
      } else if (!url.includes('/api/admin/site-settings')) {
        return real(input, init)
      }
      return new Response(JSON.stringify(pageOf(current)), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    setReady(true)
    return () => { window.fetch = real }
  }, [real, saved])
  return ready ? <AdminSiteSettingsPage /> : null
}
