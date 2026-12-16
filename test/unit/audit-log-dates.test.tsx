// @vitest-environment jsdom
//
// test/unit/audit-log-dates.test.tsx
//
// The activity log (src/areas/admin/components/AuditLogPanel.tsx) writes when
// each row happened as the site writes a time: the weekday, month, day and
// year, then the 12-hour clock, in Central time, read as the UTC that
// datetime('now') stored. A row with no name and a membership change with no
// earlier status read in words, not a dash. The rows are made up and the API
// is mocked.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAuditEntry } from '@/lib/api'

const api = vi.hoisted(() => ({ rows: [] as unknown[] }))
vi.mock('@/lib/api', () => ({
  adminGetAuditLog: vi.fn(async () => api.rows),
}))

import { AuditLogPanel } from '@/areas/admin/components/AuditLogPanel'

afterEach(() => {
  cleanup()
  api.rows = []
})

/** A made-up row of the activity log. */
function row(id: string, action: string, createdAt: string, more: Partial<ApiAuditEntry> = {}): ApiAuditEntry {
  return {
    id,
    actor_id: 'fx-admin',
    actor_email: 'player-one@example.org',
    action,
    target_member_id: null,
    target_label: 'Player Two',
    detail: JSON.stringify({ from: 'Example Chess Club', to: 'Sample Chess Club' }),
    created_at: createdAt,
    ...more,
  }
}

describe('the activity log\'s dates and empty values', () => {
  it('writes each row\'s time with its weekday, in Central time', async () => {
    api.rows = [
      row('fx-1', 'club_change', '2026-12-03 21:10:00'),
      // Just after midnight UTC is still the evening before in Louisiana.
      row('fx-2', 'club_change', '2026-12-04 01:05:00'),
    ]
    render(<AuditLogPanel />)
    expect(await screen.findByText('Thursday, December 3, 2026, 3:10 PM')).toBeTruthy()
    expect(screen.getByText('Thursday, December 3, 2026, 7:05 PM')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{4}/)
  })

  it('reads a missing name and a missing status in words, with no long or short dash', async () => {
    api.rows = [
      row('fx-3', 'membership_override', '2026-12-03 21:10:00', {
        target_label: null,
        detail: JSON.stringify({ from: {}, to: { status: 'active', expiry: '2027-07-31' } }),
      }),
    ]
    render(<AuditLogPanel />)
    expect(await screen.findByText('No name recorded')).toBeTruthy()
    expect(document.body.textContent).toContain('none (no expiry) → active (Saturday, July 31, 2027)')
    expect(document.body.textContent).not.toMatch(/[\u2013\u2014]/)
  })
})
