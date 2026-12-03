// @vitest-environment jsdom
//
// The activity log's row for a run of Admin's "Add past members" (decision
// 103, memberImport): drawn as "Added past members" with the run's counts in
// words, never the action's own name, and never an address. The filter for
// it is offered only with the switch on. The API is stood in for; the rows
// are made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiAuditEntry } from '@/lib/api'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
    }),
  }
})

const api = vi.hoisted(() => ({
  rows: [] as unknown[],
  asked: [] as Array<{ action?: string; limit?: number } | undefined>,
}))
vi.mock('@/lib/api', () => ({
  adminGetAuditLog: vi.fn(async (params?: { action?: string; limit?: number }) => {
    api.asked.push(params)
    return api.rows
  }),
}))

/**
 * The panel, read afresh. Its list of filters is made once, as the module is read, from the switches, which are
 * fixed for a build; so a case that wants the other setting reads the module again with it.
 */
async function panel(memberImport: boolean) {
  flags.memberImport = memberImport
  vi.resetModules()
  return (await import('@/areas/admin/components/AuditLogPanel')).AuditLogPanel
}

beforeEach(() => {
  flags.memberImport = true
})
afterEach(() => {
  cleanup()
  api.rows = []
  api.asked = []
})

function importRow(detail: Record<string, unknown> | null): ApiAuditEntry {
  return {
    id: 'fx-import-1',
    actor_id: 'fx-admin',
    actor_email: 'admin-one@example.org',
    action: 'members_import',
    target_member_id: null,
    target_label: 'Past members',
    detail: detail ? JSON.stringify(detail) : null,
    created_at: '2026-12-01 18:00:00',
  }
}

describe('the activity log draws a run of Add past members', () => {
  it('as "Added past members", with the run\'s counts in words', async () => {
    api.rows = [importRow({ added: 3, already: 1, notAddress: 1 })]
    const AuditLogPanel = await panel(true)
    render(<AuditLogPanel />)
    expect(await screen.findByText('Added past members', { selector: 'span' })).toBeTruthy()
    expect(document.body.textContent).toContain('Added 3, already had an account 1, not an address 1')
    expect(document.body.textContent).not.toContain('members_import')
    expect(document.body.textContent).not.toContain('@example.org ')
  })

  it('says the counts that are there only when there are some', async () => {
    api.rows = [importRow({ added: 0, already: 0, notAddress: 0 })]
    const AuditLogPanel = await panel(true)
    render(<AuditLogPanel />)
    await screen.findByText('Added past members', { selector: 'span' })
    expect(document.body.textContent).toContain('Added 0, already had an account 0')
    expect(document.body.textContent).not.toContain('not an address')
    expect(document.body.textContent).not.toContain('sign-in')
    expect(document.body.textContent).not.toContain('do-not-send')
    expect(document.body.textContent).not.toContain('could not be added')
  })

  it('adds the sign-in, do-not-send and could-not-be-added counts when there are some', async () => {
    api.rows = [importRow({ added: 5, already: 2, signInOnly: 1, doNotSend: 2, notAddress: 3, failed: 1 })]
    const AuditLogPanel = await panel(true)
    render(<AuditLogPanel />)
    await screen.findByText('Added past members', { selector: 'span' })
    expect(document.body.textContent).toContain(
      'Added 5, already had an account 2, has a sign-in but no account 1, on the do-not-send list 2, not an address 3, could not be added 1',
    )
  })

  it('reads a run with no detail as nothing added', async () => {
    api.rows = [importRow(null)]
    const AuditLogPanel = await panel(true)
    render(<AuditLogPanel />)
    await screen.findByText('Added past members', { selector: 'span' })
    expect(screen.getByText('admin-one@example.org')).toBeTruthy()
  })
})

describe('the filter for it', () => {
  it('is offered with the switch on, and asks for members_import', async () => {
    const AuditLogPanel = await panel(true)
    render(<AuditLogPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Added past members' }))
    await waitFor(() => expect(api.asked.some((p) => p?.action === 'members_import')).toBe(true))
  })

  it('is not offered with the switch off', async () => {
    const AuditLogPanel = await panel(false)
    render(<AuditLogPanel />)
    await screen.findByRole('button', { name: 'Member exports' })
    expect(screen.queryByRole('button', { name: 'Added past members' })).toBeNull()
  })
})
