// @vitest-environment jsdom
//
// The page notes on Admin's Site settings page: the "Contact page notes" group (response time, mailing address) and the
// "Membership page notes" group (refund and cancellation note), each a text box with Save and Clear, the saved text and
// who set it, and the server's answer taken as the new page. Every name and address here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAGE_NOTE_NAMES, PAGE_NOTE_WORDS } from '@domain/settings/pageNotes'

const held = vi.hoisted(() => ({ page: null as unknown, saved: [] as Array<[string, string]> }))
vi.mock('@/areas/admin/siteSettingsApi', () => ({
  adminGetSiteSettings: async () => held.page,
  adminChangeSiteSetting: async () => held.page,
  adminSaveNextMeeting: async () => held.page,
  adminSavePageNote: async (name: string, value: string) => {
    held.saved.push([name, value])
    const page = held.page as { pageNotes: Array<{ name: string; value: string; changedAt: string | null; changedBy: string | null }> }
    held.page = {
      ...page,
      pageNotes: page.pageNotes.map((n) => (n.name === name ? { ...n, value: value.trim(), changedAt: '2026-12-15 12:00:00', changedBy: 'A sample admin' } : n)),
    }
    return held.page
  },
}))

const { AdminSiteSettingsPage } = await import('@/pages/AdminSiteSettingsPage')
const draw = () => render(<MemoryRouter><AdminSiteSettingsPage /></MemoryRouter>)

beforeEach(() => {
  held.saved = []
  held.page = {
    settings: [], log: [], events: [],
    pageNotes: PAGE_NOTE_NAMES.map((name) => ({ name, ...PAGE_NOTE_WORDS[name], value: '', changedAt: null, changedBy: null })),
  }
})
afterEach(cleanup)

describe('the page notes', () => {
  it('are two groups, each note a labelled box of touch size that says it is not shown', async () => {
    draw()
    const contact = await screen.findByRole('heading', { name: 'Contact page notes' })
    const membership = screen.getByRole('heading', { name: 'Membership page notes' })
    expect(within(contact.closest('section')!).getAllByRole('textbox').map((t) => t.id).length).toBe(2)
    expect(within(membership.closest('section')!).getAllByRole('textbox')).toHaveLength(1)
    for (const label of ['Response time', 'Mailing address', 'Refund and cancellation note']) expect(screen.getByLabelText(label)).toBeTruthy()
    expect(screen.getAllByText('Not shown')).toHaveLength(3)
    const save = screen.getByRole('button', { name: 'Save response time' }) as HTMLButtonElement
    expect(save.className).toContain('min-h-11')
    expect(save.disabled).toBe(true)
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull()
  })

  it('save what was typed, then show it as on the page with who changed it, and Clear sends an empty text', async () => {
    draw()
    await screen.findByRole('heading', { name: 'Contact page notes' })
    fireEvent.change(screen.getByLabelText('Refund and cancellation note'), { target: { value: '  A sample refund note. ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save refund and cancellation note' }))
    await waitFor(() => expect(screen.getByText('Shown on the page')).toBeTruthy())
    expect(held.saved).toEqual([['membershipRefundNote', '  A sample refund note. ']])
    expect(screen.getByRole('status').textContent).toBe('The note is saved.')
    expect(screen.getByText(/by A sample admin/)).toBeTruthy()
    expect((screen.getByLabelText('Refund and cancellation note') as HTMLTextAreaElement).value).toBe('A sample refund note.')

    fireEvent.click(screen.getByRole('button', { name: /^Clear/ }))
    await waitFor(() => expect(screen.queryByText('Shown on the page')).toBeNull())
    expect(held.saved[1]).toEqual(['membershipRefundNote', ''])
    expect(screen.getByRole('status').textContent).toContain('cleared')
  })

  it('are left out when the answer carries none', async () => {
    held.page = { settings: [], log: [], events: [] }
    draw()
    await screen.findByRole('heading', { name: 'Site settings' })
    expect(screen.queryByRole('heading', { name: 'Contact page notes' })).toBeNull()
  })
})
