// @vitest-environment jsdom
// The set-up strip on the Money page: drawn for the Secretary - Treasurer only while the authenticator switch is on.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SeatSecondStepNotice } from '@/components/SeatSecondStepNotice'

const seats = [{ slug: 'secretary-treasurer' }]
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ role: 'member', seats, assuranceLevel: 'aal1' }) }))
const state = vi.hoisted(() => ({ on: false, asked: 0 }))
vi.mock('@/areas/admin/siteSettingsApi', () => ({
  authenticatorSwitchOn: async () => {
    state.asked += 1
    return state.on
  },
}))

afterEach(cleanup)

const draw = () => render(<MemoryRouter initialEntries={['/admin/money']}><SeatSecondStepNotice /></MemoryRouter>)

describe('the set-up strip on the Money page', () => {
  it('is not drawn while the switch is off', async () => {
    state.on = false
    const { container } = draw()
    await new Promise((r) => setTimeout(r, 0))
    expect(state.asked).toBeGreaterThan(0)
    expect(container.innerHTML).toBe('')
  })

  it('says what the code opens and where to set it up while the switch is on', async () => {
    state.on = true
    draw()
    expect(await screen.findByText(/You need a code from your phone to .*money/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Set up or enter your code' }).getAttribute('href')).toBe('/account/security')
  })
})
