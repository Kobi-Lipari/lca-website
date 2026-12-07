// @vitest-environment jsdom
//
// test/unit/audit-log-request-declined.test.tsx
//
// The activity log's row for a request to announce an event that one of
// LCA's senders declined (announce_request_declined, S3 of the letter page
// plan, functions/utils/mail/announceDecline.ts): src/areas/admin/
// components/AuditLogPanel.tsx names it "Declined an announcement request",
// with the event's name, the reason and whether the person who asked was
// emailed, among all actions; the Group email filter is left as it was. The rows are made up
// and the API is mocked.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAuditEntry } from '@/lib/api'

const api = vi.hoisted(() => ({ rows: [] as unknown[], asked: [] as Array<{ action?: string }> }))
vi.mock('@/lib/api', () => ({
  adminGetAuditLog: vi.fn(async (params?: { action?: string }) => {
    api.asked.push(params ?? {})
    return api.rows
  }),
}))

import { AuditLogPanel } from '@/areas/admin/components/AuditLogPanel'

afterEach(() => {
  cleanup()
  api.rows = []
  api.asked = []
})

/** A made-up declined request's row. */
function row(id: string, emailed: boolean): ApiAuditEntry {
  return {
    id,
    actor_id: 'fx-admin',
    actor_email: 'player-one@example.org',
    action: 'announce_request_declined',
    target_member_id: null,
    target_label: 'Sample Winter Open',
    detail: JSON.stringify({ requestId: 'request-sample-1', eventId: 'event-sample-1', reason: 'This event is over.', emailed }),
    created_at: '2026-12-03 21:10:00',
  }
}

describe('the activity log names a declined announcement request', () => {
  it('with its label, the event, the reason and whether the person who asked was emailed', async () => {
    api.rows = [row('fx-1', true), row('fx-2', false)]
    render(<AuditLogPanel />)
    expect(await screen.findAllByText('Declined an announcement request', { selector: 'span' })).toHaveLength(2)
    expect(screen.getAllByText('Sample Winter Open')).toHaveLength(2)
    expect(document.body.textContent).toContain('This event is over. The person who asked was emailed.')
    expect(document.body.textContent).toContain('This event is over. The person who asked was not emailed.')
    expect(document.body.textContent).not.toContain('announce_request_declined')
  })

  it('reads it with every other row under All actions, and leaves the Group email filter as it was', async () => {
    api.rows = [row('fx-3', true)]
    render(<AuditLogPanel />)
    expect(await screen.findByText('Declined an announcement request', { selector: 'span' })).toBeTruthy()
    expect(api.asked[0]?.action).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Group email' }))
    await waitFor(() => expect(api.asked.at(-1)?.action).toBe('group_email_sent,group_email_stopped,group_email_send_stopped,newsletter_removed'))
  })
})
