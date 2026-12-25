// @vitest-environment jsdom
//
// The US Chess ID box of Create account, Finish profile and the profile
// (src/areas/membership/components/UscfSearchInput.tsx), inside a form as
// those pages hold it, with the lookup answered here:
//
// - nothing is looked up, and nothing is called "not found", until the ID is
//   8 digits, which is all the server looks up; the box takes no more than 8;
// - an ID found and then typed over tells the form the first player is no
//   longer chosen, so the form cannot save the first ID;
// - a lookup that was refused or failed says the lookup is unavailable, not
//   that there is no such player, and tells the form no ID is waiting, since
//   the box says "you can continue without a US Chess ID";
// - "Notify LCA Support" and Enter in a name box never send the form around
//   them; Enter searches;
// - moving to "By name" empties an ID nobody can see any more.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'

const PLAYER: UscfPlayerResult = {
  uscfId: '12345678', fullName: 'Robin Fixture', firstName: 'Robin', lastName: 'Fixture', rating: 845, ratingType: 'R',
  isProvisional: false, expirationDate: '2027-08-31', state: 'LA', status: 'Active',
}

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const lookups = () => fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.startsWith('/api/uscf/'))

let fetchMock: ReturnType<typeof vi.fn>
let onSelect: ReturnType<typeof vi.fn>
let onIdInput: ReturnType<typeof vi.fn>
let onIdChange: ReturnType<typeof vi.fn>
let onSubmit: ReturnType<typeof vi.fn>

function draw() {
  const view = drawForm()
  // The box opens on "By name"; these tests start from the ID box.
  fireEvent.click(screen.getByRole('button', { name: 'By ID' }))
  return view
}
function drawForm() {
  return render(
    <form onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      <UscfSearchInput onSelect={onSelect} onIdInput={onIdInput} onIdChange={onIdChange} />
      <button type="submit">Save</button>
    </form>,
  )
}
const idBox = () => screen.getByPlaceholderText('12345678') as HTMLInputElement
const type = (value: string) => fireEvent.change(idBox(), { target: { value } })
/** Longer than the box waits before it looks an ID up. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 800))

beforeEach(() => {
  onSelect = vi.fn()
  onIdInput = vi.fn()
  onIdChange = vi.fn()
  onSubmit = vi.fn()
  fetchMock = vi.fn(async () => answer(200, { player: PLAYER }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('alert', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the US Chess ID box', () => {
  it('looks nothing up, and calls nothing "not found", until the ID is 8 digits', async () => {
    draw()
    expect(idBox().maxLength).toBe(8)
    type('1234567')
    await pause()
    expect(lookups()).toEqual([])
    expect(screen.queryByText(/No matching US Chess records/)).toBeNull()
    type('12345678')
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(PLAYER), { timeout: 3000 })
    expect(lookups()).toEqual(['/api/uscf/lookup?id=12345678'])
  })

  it('tells the form the player is no longer chosen once the ID is typed over', async () => {
    draw()
    type('12345678')
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(PLAYER), { timeout: 3000 })
    type('1234567')
    expect(onSelect).toHaveBeenLastCalledWith(null)
    expect(screen.queryByText('Robin Fixture')).toBeNull()
  })

  it('says the lookup is unavailable, not that there is no such player, when it was refused', async () => {
    fetchMock.mockImplementation(async () => answer(429, { error: 'Too many requests' }))
    draw()
    type('12345678')
    expect(await screen.findByText('The US Chess lookup service is currently unavailable.', {}, { timeout: 3000 })).toBeTruthy()
    expect(screen.queryByText(/No matching US Chess records/)).toBeNull()
    // The box says the person can go on without an ID, so the form is told none is waiting.
    expect(onIdInput).toHaveBeenLastCalledWith(false)
  })

  it('says "not found" for an ID US Chess does not hold', async () => {
    fetchMock.mockImplementation(async () => answer(200, { player: null }))
    draw()
    type('87654321')
    expect(await screen.findByText(/No matching US Chess records/, {}, { timeout: 3000 })).toBeTruthy()
  })

  it('never sends the form from "Notify LCA Support"', async () => {
    fetchMock.mockImplementation(async (url: unknown) => (String(url).startsWith('/api/uscf/') ? answer(503, { upstreamUnavailable: true }) : answer(200, {})))
    draw()
    type('12345678')
    fireEvent.click(await screen.findByRole('button', { name: 'Notify LCA Support' }, { timeout: 3000 }))
    await waitFor(() => expect(globalThis.alert).toHaveBeenCalled())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('searches on Enter in a name box, and never sends the form', async () => {
    fetchMock.mockImplementation(async () => answer(200, { players: [PLAYER] }))
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'By name' }))
    const last = screen.getByLabelText('Last name')
    fireEvent.change(last, { target: { value: 'Fixture' } })
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    last.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(true)
    await waitFor(() => expect(lookups().length).toBe(1))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('empties an ID nobody can see once "By name" is chosen', () => {
    draw()
    type('1234')
    expect(onIdInput).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'By name' }))
    expect(onIdInput).toHaveBeenLastCalledWith(false)
    expect(onIdChange).toHaveBeenLastCalledWith('')
    fireEvent.click(screen.getByRole('button', { name: 'By ID' }))
    expect(idBox().value).toBe('')
  })
})
