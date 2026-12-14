// @vitest-environment jsdom
//
// The "Next annual meeting" form on Admin's Site settings page (governanceTidy): drawn only with the switch on, with
// date, time, place and link fields, a Save and a Clear button of full touch size, the saved value and who set it, and
// the server's answer taken as the new page. Every name and address here is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ tidy: true, page: null as unknown, saved: [] as unknown[] }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get governanceTidy() { return held.tidy } } }
})
vi.mock('@/areas/admin/siteSettingsApi', () => ({
  adminGetSiteSettings: async () => held.page,
  adminChangeSiteSetting: async () => held.page,
  adminSaveNextMeeting: async (value: unknown) => {
    held.saved.push(value)
    held.page = { ...(held.page as object), nextMeeting: { value, changedAt: '2026-12-14 12:00:00', changedBy: 'A sample admin' } }
    return held.page
  },
}))

const { AdminSiteSettingsPage } = await import('@/pages/AdminSiteSettingsPage')

const draw = () => render(<MemoryRouter><AdminSiteSettingsPage /></MemoryRouter>)
const MEETING = { date: '2027-09-04', time: '10:00', place: 'A sample hall', link: 'https://example.org/join' }

beforeEach(() => {
  held.tidy = true
  held.saved = []
  held.page = { settings: [], log: [], events: [], nextMeeting: { value: null, changedAt: null, changedBy: null } }
})
afterEach(cleanup)

describe('the Next annual meeting form', () => {
  it('is drawn with its four fields, a Save and a Clear, each of touch size', async () => {
    draw()
    expect(await screen.findByRole('heading', { name: 'Governance' })).toBeTruthy()
    for (const label of ['Date', 'Time (Central, optional)', 'Place (optional)', 'Link to join or read more (optional, https only)']) {
      expect((screen.getByLabelText(label) as HTMLInputElement).className).toContain('min-h-11')
    }
    expect((screen.getByLabelText('Link to join or read more (optional, https only)') as HTMLInputElement).type).toBe('url')
    expect(screen.getByRole('button', { name: /^Save next annual meeting/ }).className).toContain('min-h-11')
    const clear = screen.getByRole('button', { name: /^Clear/ }) as HTMLButtonElement
    expect(clear.className).toContain('min-h-11')
    expect(clear.disabled).toBe(true)
    expect(screen.getByText('Not set')).toBeTruthy()
  })

  it('saves what was typed, then shows it as set with who changed it, and Clear sends null', async () => {
    draw()
    await screen.findByRole('heading', { name: 'Governance' })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: MEETING.date } })
    fireEvent.change(screen.getByLabelText('Time (Central, optional)'), { target: { value: MEETING.time } })
    fireEvent.change(screen.getByLabelText('Place (optional)'), { target: { value: MEETING.place } })
    fireEvent.change(screen.getByLabelText('Link to join or read more (optional, https only)'), { target: { value: MEETING.link } })
    fireEvent.click(screen.getByRole('button', { name: /^Save next annual meeting/ }))
    await waitFor(() => expect(screen.getByText('Set')).toBeTruthy())
    expect(held.saved).toEqual([MEETING])
    expect(screen.getByRole('status').textContent).toContain('saved')
    expect(screen.getByText(/by A sample admin/)).toBeTruthy()
    expect((screen.getByLabelText('Place (optional)') as HTMLInputElement).value).toBe('A sample hall')

    fireEvent.click(screen.getByRole('button', { name: /^Clear/ }))
    await waitFor(() => expect(screen.getByText('Not set')).toBeTruthy())
    expect(held.saved[1]).toBeNull()
    expect((screen.getByLabelText('Date') as HTMLInputElement).value).toBe('')
  })

  it('is not drawn with the switch off', async () => {
    held.tidy = false
    draw()
    await screen.findByRole('heading', { name: 'Site settings' })
    expect(screen.queryByLabelText('Date')).toBeNull()
  })
})
