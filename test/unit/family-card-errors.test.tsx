// @vitest-environment jsdom
//
// The family card of My LCA when something goes wrong
// (src/areas/households/components/FamilyCard.tsx), with the list and the
// saves answered here:
//
// - a save that is refused says why inside the form, as an alert, beside the
//   button that was pressed, and keeps what was typed (before, the words were
//   above the list of children, off the screen on a phone);
// - a US Chess ID that is not 8 digits is said at once, in the server's own
//   words, and nothing is sent;
// - a list that could not be read says so with Try again, which reads it
//   again (before, only a reload brought "Add a child" back);
// - the form's buttons are 44 pixels tall.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ getMyChildren: vi.fn(), addChild: vi.fn(), updateChild: vi.fn(), removeChild: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...calls }))

const { FamilyCard, LOAD_FAILED, US_CHESS_ID_LENGTH } = await import('@/areas/households/components/FamilyCard')

const CHILD = {
  id: 'fx-child-1', full_name: 'Robin Fixture', first_name: 'Robin', last_name: 'Fixture', uscf_id: null, uscf_rating: null,
  uscf_expiration: null, membership_status: 'active', membership_expiry: '2027-12-24', membership_type: 'family',
}
const draw = () => render(<MemoryRouter><FamilyCard planActive /></MemoryRouter>)
const form = () => screen.getByLabelText('First name').closest('form') as HTMLFormElement
const fill = (first: string, last: string, id = '') => {
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: first } })
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: last } })
  fireEvent.change(screen.getByLabelText(/US Chess ID/), { target: { value: id } })
}

beforeEach(() => {
  for (const call of Object.values(calls)) call.mockReset()
  calls.getMyChildren.mockResolvedValue([CHILD])
})
afterEach(cleanup)

describe('the family card when a save is refused', () => {
  it('says why inside the form, as an alert, and keeps what was typed', async () => {
    calls.addChild.mockRejectedValue(new Error('You already added a child with that name'))
    draw()
    fireEvent.click(await screen.findByRole('button', { name: /Add a child/ }))
    fill('Robin', 'Fixture')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('You already added a child with that name')
    expect(form().contains(alert)).toBe(true)
    expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Robin')
    expect((screen.getByLabelText('Last name') as HTMLInputElement).value).toBe('Fixture')
  })

  it('says an ID that is not 8 digits at once, in the server\'s words, and sends nothing', async () => {
    draw()
    fireEvent.click(await screen.findByRole('button', { name: /Add a child/ }))
    fill('Sam', 'Sample', '1234567')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(within(form()).getByRole('alert').textContent).toBe(US_CHESS_ID_LENGTH)
    expect(US_CHESS_ID_LENGTH).toBe('A US Chess ID is 8 digits')
    expect(calls.addChild).not.toHaveBeenCalled()
    // Put right, it goes, and the words are gone.
    calls.addChild.mockResolvedValue([CHILD, { ...CHILD, id: 'fx-child-2', full_name: 'Sam Sample', first_name: 'Sam', last_name: 'Sample', uscf_id: '12345678' }])
    fill('Sam', 'Sample', '12345678')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(calls.addChild).toHaveBeenCalledWith({ firstName: 'Sam', lastName: 'Sample', uscfId: '12345678' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('has buttons 44 pixels tall', async () => {
    draw()
    fireEvent.click(await screen.findByRole('button', { name: /Add a child/ }))
    expect(screen.getByRole('button', { name: 'Add' }).className).toContain('min-h-11')
    expect(screen.getByRole('button', { name: 'Cancel' }).className).toContain('min-h-11')
  })
})

describe('the family card when the list could not be read', () => {
  it('says so with Try again, which reads it again', async () => {
    calls.getMyChildren.mockRejectedValueOnce(new Error('Request failed (500)'))
    draw()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(LOAD_FAILED)
    expect(screen.queryByRole('button', { name: /Add a child/ })).toBeNull()
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Robin Fixture')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: /Add a child/ })).toBeTruthy()
    expect(calls.getMyChildren).toHaveBeenCalledTimes(2)
  })
})

describe('the family card\'s focus', () => {
  it('moves to the first name box when Add a child is pressed, and back to the button on Cancel', async () => {
    draw()
    const add = await screen.findByRole('button', { name: /Add a child/ })
    add.focus()
    fireEvent.click(add)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('First name')))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Add a child/ })))
  })
})
