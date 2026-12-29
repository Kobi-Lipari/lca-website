// @vitest-environment jsdom
//
// The parent's "Buy Scholastic membership" control: drawn only where there is something to buy, never sends without
// the eligibility tick, and sends the child's id and the tick, never a price.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ createMembershipCheckout: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { ChildScholasticBuy } = await import('@/areas/households/components/ChildScholasticBuy')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const child = (over: Record<string, string | null> = {}) =>
  ({ id: 'c1', full_name: 'Child One', membership_status: 'none', membership_expiry: null, membership_type: null, ...over })

describe('buying a child\'s Scholastic membership', () => {
  it('asks for the tick, then sends the child and the tick to checkout', async () => {
    api.createMembershipCheckout.mockRejectedValue(new Error('The payment service is busy.'))
    render(<ChildScholasticBuy child={child()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Buy Scholastic membership, $5 for Child One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment, $5' }))
    expect(screen.getByRole('alert').textContent).toBe('Tick the box to say your child is eligible.')
    expect(api.createMembershipCheckout).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Only for someone under 18 and a student in kindergarten through grade 12. That is my child.' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment, $5' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The payment service is busy.'))
    expect(api.createMembershipCheckout).toHaveBeenCalledWith('scholastic', { childId: 'c1', confirmed: true })
  })

  it('says Renew for a child with a Scholastic membership', () => {
    render(<ChildScholasticBuy child={child({ membership_status: 'active', membership_type: 'scholastic', membership_expiry: '2999-01-01' })} />)
    expect(screen.getByRole('button', { name: /^Renew Scholastic membership/ })).toBeTruthy()
  })

  it('draws nothing for a child covered by a Family membership', () => {
    const { container } = render(<ChildScholasticBuy child={child({ membership_status: 'active', membership_type: 'family', membership_expiry: '2999-01-01' })} />)
    expect(container.textContent).toBe('')
  })
})
