// @vitest-environment jsdom
//
// "Am I a member?" on the Membership page (src/areas/membership/components/MemberLookup.tsx):
// one address, one button, and the same words back; the page never shows a
// name, tier or status, only what the server says, and a refusal in its words.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STATUS_ASKED_WORDS, STATUS_TOO_MANY_WORDS } from '@domain/membership/statusEmail'

const api = vi.hoisted(() => ({ askMembershipByEmail: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { MemberLookup } = await import('@/areas/membership/components/MemberLookup')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const type = (value: string) => fireEvent.change(screen.getByLabelText('Email address'), { target: { value } })
const press = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Email me the answer' }))
  })
}

describe('the lookup form', () => {
  it('asks for an address and keeps the button off until one is typed', () => {
    render(<MemberLookup />)
    expect((screen.getByRole('button', { name: 'Email me the answer' }) as HTMLButtonElement).disabled).toBe(true)
    type('a@example.org')
    expect((screen.getByRole('button', { name: 'Email me the answer' }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByLabelText('Email address') as HTMLInputElement).type).toBe('email')
  })

  it('shows the server\'s one answer, the same whoever the address is', async () => {
    api.askMembershipByEmail.mockResolvedValue({ message: STATUS_ASKED_WORDS })
    render(<MemberLookup />)
    const shown: string[] = []
    for (const address of ['member@example.org', 'stranger@example.org']) {
      type(address)
      await press()
      shown.push(screen.getByRole('status').textContent ?? '')
    }
    expect(shown).toEqual([STATUS_ASKED_WORDS, STATUS_ASKED_WORDS])
    expect(api.askMembershipByEmail).toHaveBeenNthCalledWith(1, 'member@example.org')
  })

  it('shows a refusal in the server\'s words, as a problem', async () => {
    api.askMembershipByEmail.mockRejectedValue(new Error(STATUS_TOO_MANY_WORDS))
    render(<MemberLookup />)
    type('a@example.org')
    await press()
    expect(screen.getByRole('status').textContent).toBe(STATUS_TOO_MANY_WORDS)
    expect(screen.getByRole('status').className).toContain('text-destructive')
  })

  it('holds the answer\'s place in the layout before any answer', () => {
    render(<MemberLookup />)
    expect(screen.getByRole('status').className).toContain('min-h-11')
    expect(screen.getByRole('status').textContent).toBe('')
  })
})
