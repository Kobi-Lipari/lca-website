// @vitest-environment jsdom
//
// Admin's "US Chess names" panel (src/areas/admin/components/UscfNamesPanel.tsx): both names side by side, an ID US Chess
// does not know, and one marked as fine leaving the list. The server is stood in for; every name is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ listUscfNames: vi.fn(), markUscfNameFine: vi.fn() }))
vi.mock('@/areas/admin/selfServeApi', () => api)
const { UscfNamesPanel } = await import('@/areas/admin/components/UscfNamesPanel')

const LIST = {
  total: 2,
  members: [
    { id: 'm-1', fullName: 'Ava Sample', email: 'ava@example.org', uscfId: '70000001', uscfName: 'Robert Testwood', savedAt: '2026-12-30 18:00:00', guardian: 'Pat Sample' },
    { id: 'm-2', fullName: 'Cy Sample', email: 'cy@example.org', uscfId: '70000002', uscfName: null, savedAt: '2026-12-30 18:00:00', guardian: null },
  ],
}
beforeEach(() => {
  api.listUscfNames.mockReset().mockResolvedValue(LIST)
  api.markUscfNameFine.mockReset().mockResolvedValue({ ok: true })
})
afterEach(cleanup)

describe('the panel', () => {
  it('takes the focus as it opens and shows each member beside the name US Chess has', async () => {
    render(<UscfNamesPanel onClose={() => {}} />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'US Chess names' }))
    await screen.findByText('2 names to look at.')
    expect(screen.getByText('Robert Testwood')).toBeTruthy()
    expect(screen.getByText(/On Pat Sample's account/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Open Robert Testwood on US Chess/ }).getAttribute('href')).toContain('70000001')
    expect(screen.getByText('US Chess has no player with this ID.')).toBeTruthy()
  })

  it('takes one marked as fine off the list, and says a refusal on its row', async () => {
    render(<UscfNamesPanel onClose={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ava Sample: this one is fine' }))
    await screen.findByText('Ava Sample is marked as fine.')
    expect(api.markUscfNameFine).toHaveBeenCalledWith('m-1', '70000001')
    expect(screen.queryByText('Robert Testwood')).toBeNull()
    expect(screen.getByText('1 name to look at.')).toBeTruthy()
    api.markUscfNameFine.mockRejectedValue(new Error('This one is no longer on the list. Load the list again.'))
    fireEvent.click(screen.getByRole('button', { name: 'Cy Sample: this one is fine' }))
    expect((await screen.findByRole('alert')).textContent).toBe('This one is no longer on the list. Load the list again.')
  })

  it('says so when there is nothing to look at', async () => {
    api.listUscfNames.mockResolvedValue({ total: 0, members: [] })
    render(<UscfNamesPanel onClose={() => {}} />)
    await screen.findByText('No names to look at.')
  })
})
