// @vitest-environment jsdom
//
// The dates on the family card of My LCA (src/areas/households/components/FamilyCard.tsx):
// the day a child's LCA membership runs through and the day their US Chess
// membership ends are written in words with the weekday, as the rest of My LCA
// and the child's own page write them, never as the stored "2027-12-24".
// The list of children is answered here; nothing leaves the test.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const CHILD = {
  id: 'fx-child-1', full_name: 'Robin Fixture', first_name: 'Robin', last_name: 'Fixture', uscf_id: '12345678', uscf_rating: 845,
  uscf_expiration: '2020-03-31', membership_status: 'active', membership_expiry: '2027-12-24', membership_type: 'family',
}
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getMyChildren: vi.fn(async () => [CHILD]),
}))

const { FamilyCard } = await import('@/areas/households/components/FamilyCard')

afterEach(cleanup)

describe('the dates on the family card', () => {
  it('are written in words with the weekday, never as stored', async () => {
    render(<MemoryRouter><FamilyCard planActive /></MemoryRouter>)
    expect(await screen.findByText(/LCA member through Friday, December 24, 2027/)).toBeTruthy()
    expect(screen.getByText(/US Chess expired Tuesday, March 31, 2020/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })
})
