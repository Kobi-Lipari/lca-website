// @vitest-environment jsdom
//
// test/unit/audit-log-club-people-label.test.tsx
//
// The activity log's rows for adding and removing one of a club's officers
// (officer_add and officer_remove, functions/api/admin/clubs/[id]/officers.ts).
// With the club pages on (newClubs and newLook together) they are the people
// who run the club (decision 19), and the panel in
// src/areas/admin/components/AuditLogPanel.tsx names the rows "Added a person
// who runs a club" and "Removed a person who runs a club"; with them off the
// rows keep today's labels. The rows are made up and the API is mocked.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAuditEntry } from '@/lib/api'

const flags = vi.hoisted(() => ({ newClubs: false, newLook: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({ rows: [] as unknown[] }))
vi.mock('@/lib/api', () => ({
  adminGetAuditLog: vi.fn(async () => api.rows),
}))

import { AuditLogPanel } from '@/areas/admin/components/AuditLogPanel'

afterEach(() => {
  cleanup()
  api.rows = []
  flags.newClubs = false
  flags.newLook = false
})

/** A made-up row of the activity log. */
function row(id: string, action: string): ApiAuditEntry {
  return {
    id,
    actor_id: 'fx-admin',
    actor_email: 'player.one@example.org',
    action,
    target_member_id: 'fx-member',
    target_label: 'Player Two',
    detail: JSON.stringify({ club_id: 'example-chess-club', title: 'Club President' }),
    created_at: '2026-12-03 19:00:00',
  }
}

describe('the activity log names the rows for a club\'s officers', () => {
  it('with the club pages on, as adding and removing a person who runs a club', async () => {
    flags.newClubs = true
    flags.newLook = true
    api.rows = [row('fx-1', 'officer_add'), row('fx-2', 'officer_remove')]
    render(<AuditLogPanel />)
    expect(await screen.findByText('Added a person who runs a club', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText('Removed a person who runs a club', { selector: 'span' })).toBeTruthy()
    expect(screen.queryByText('Added officer')).toBeNull()
    expect(screen.queryByText('Removed officer')).toBeNull()
  })

  it('with them off, or newClubs or newLook on alone, with today\'s labels', async () => {
    for (const [newClubs, newLook] of [[false, false], [true, false], [false, true]] as const) {
      flags.newClubs = newClubs
      flags.newLook = newLook
      api.rows = [row('fx-1', 'officer_add'), row('fx-2', 'officer_remove')]
      render(<AuditLogPanel />)
      expect(await screen.findByText('Added officer', { selector: 'span' }), `${newClubs} ${newLook}`).toBeTruthy()
      expect(screen.getByText('Removed officer', { selector: 'span' })).toBeTruthy()
      expect(screen.queryByText(/person who runs a club/)).toBeNull()
      cleanup()
    }
  })
})
