// @vitest-environment jsdom
//
// The forms that take a new name, with nameParts: sign-up, "Finish your
// profile" and the family card's add and edit. With the switch on each asks
// for First name and Last name under its own group, so the US Chess search
// beside them is never mistaken for them, and sends the two parts; with it
// off each keeps its one box and sends one line. The sign-in, the save and
// the children's calls are stood in for; the US Chess search is the real
// one and is never searched here. Every name and address is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

const flags = vi.hoisted(() => ({ nameParts: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'nameParts' ? flags.nameParts : Reflect.get(target, key)),
    }),
  }
})

const calls = vi.hoisted(() => ({
  signUp: vi.fn(),
  syncMember: vi.fn(),
  refreshMember: vi.fn(),
  updateMe: vi.fn(),
  getMyChildren: vi.fn(),
  addChild: vi.fn(),
  updateChild: vi.fn(),
  removeChild: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  updateMe: calls.updateMe,
  getMyChildren: calls.getMyChildren,
  addChild: calls.addChild,
  updateChild: calls.updateChild,
  removeChild: calls.removeChild,
}))
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    signUp: calls.signUp,
    syncMember: calls.syncMember,
    member: { id: 'fx-made-ahead', full_name: PAST_MEMBER_NAME, role: 'member' },
    memberLoading: false,
    impersonating: null,
    refreshMember: calls.refreshMember,
    signOut: vi.fn(),
  }),
}))

const { RegisterPage } = await import('@/pages/RegisterPage')
const { FinishProfilePage } = await import('@/pages/FinishProfilePage')
const { FamilyCard } = await import('@/areas/households/components/FamilyCard')

const CHILD = {
  id: 'c1', full_name: 'Child de One', uscf_id: null, uscf_rating: null, membership_status: 'active' as const, membership_expiry: '2027-05-01',
  membership_type: 'family', created_at: '2026-01-01 12:00:00', uscf_expiration: null, first_name: 'Child', last_name: 'de One',
}

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  flags.nameParts = true
  for (const call of Object.values(calls)) call.mockReset()
  calls.signUp.mockResolvedValue({ error: null, needsEmailConfirmation: true, alreadyRegistered: false })
  calls.updateMe.mockResolvedValue({})
  calls.refreshMember.mockResolvedValue(undefined)
  calls.getMyChildren.mockResolvedValue([CHILD])
  calls.addChild.mockResolvedValue([CHILD])
  calls.updateChild.mockResolvedValue([CHILD])
})
afterEach(() => {
  cleanup()
})

/** A box of the person's own name, inside its group. */
const nameBox = (group: string, label: string) => within(screen.getByRole('group', { name: group })).getByLabelText(label) as HTMLInputElement

function drawRegister() {
  return render(<MemoryRouter initialEntries={['/register']}><Routes><Route path="/register" element={<RegisterPage />} /></Routes></MemoryRouter>)
}

function fillAccount() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player.one@example.org' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'sample-password-1' } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'sample-password-1' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'I am 13 or older.' }))
}

describe('sign-up', () => {
  it('asks for First name and Last name, and sends the two with the one line made from them', async () => {
    drawRegister()
    expect(nameBox('Your name', 'First name').autocomplete).toBe('given-name')
    expect(nameBox('Your name', 'Last name').autocomplete).toBe('family-name')
    expect(screen.queryByLabelText('Full name')).toBeNull()
    fireEvent.change(nameBox('Your name', 'First name'), { target: { value: ' Player ' } })
    fireEvent.change(nameBox('Your name', 'Last name'), { target: { value: 'de One' } })
    fillAccount()
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(calls.signUp).toHaveBeenCalledTimes(1))
    expect(calls.signUp.mock.calls[0][2]).toMatchObject({ fullName: 'Player de One', firstName: 'Player', lastName: 'de One' })
  })

  it('keeps its one box with the switch off, and sends one line', async () => {
    flags.nameParts = false
    drawRegister()
    expect(screen.queryByRole('group', { name: 'Your name' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Player One' } })
    fillAccount()
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(calls.signUp).toHaveBeenCalledTimes(1))
    expect(calls.signUp.mock.calls[0][2]).toEqual({ fullName: 'Player One', uscfId: undefined })
  })
})

function drawFinish() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/finish-profile', state: { from: '/dashboard' } }]}>
      <Routes>
        <Route path="/finish-profile" element={<FinishProfilePage />} />
        <Route path="*" element={<p>Gone on</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('the age box on sign-up', () => {
  it('has to be ticked before an account is made, and asks for no date of birth', async () => {
    drawRegister()
    fireEvent.change(nameBox('Your name', 'First name'), { target: { value: 'Player' } })
    fireEvent.change(nameBox('Your name', 'Last name'), { target: { value: 'One' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'player.one@example.org' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'sample-password-1' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'sample-password-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getAllByText('Tick the box to say you are 13 or older.').length).toBeGreaterThan(0)
    expect(screen.getByText(/A parent or guardian creates their own account and adds the child/)).toBeTruthy()
    expect(document.querySelector('input[type="date"]')).toBeNull()
    expect(calls.signUp).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'I am 13 or older.' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(calls.signUp).toHaveBeenCalledTimes(1))
  })
})

describe('Finish your profile', () => {
  it('asks for First name and Last name, refuses either empty, and saves the two', async () => {
    drawFinish()
    const save = screen.getByRole('button', { name: 'Save and continue' })
    fireEvent.change(nameBox('Your name', 'First name'), { target: { value: 'Player' } })
    fireEvent.click(save)
    expect(screen.getByRole('alert').textContent).toBe('Enter your last name.')
    expect(calls.updateMe).not.toHaveBeenCalled()
    fireEvent.change(nameBox('Your name', 'Last name'), { target: { value: ' One ' } })
    fireEvent.click(save)
    await screen.findByText('Gone on')
    expect(calls.updateMe).toHaveBeenCalledWith({ firstName: 'Player', lastName: 'One' })
  })

  it('refuses an empty first name first', () => {
    drawFinish()
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter your first name.')
  })

  it('marks each box required with at most 100 characters, and refuses the two together when longer than 100', () => {
    drawFinish()
    for (const label of ['First name', 'Last name']) {
      expect(nameBox('Your name', label).required, label).toBe(true)
      expect(nameBox('Your name', label).maxLength, label).toBe(100)
    }
    fireEvent.change(nameBox('Your name', 'First name'), { target: { value: 'P'.repeat(60) } })
    fireEvent.change(nameBox('Your name', 'Last name'), { target: { value: 'O'.repeat(60) } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(screen.getByRole('alert').textContent).toBe('Your name can be at most 100 characters.')
    expect(calls.updateMe).not.toHaveBeenCalled()
  })

  it('keeps its one box with the switch off', async () => {
    flags.nameParts = false
    drawFinish()
    expect(screen.queryByRole('group', { name: 'Your name' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Player One' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
    await waitFor(() => expect(calls.updateMe).toHaveBeenCalledWith({ fullName: 'Player One' }))
  })
})

describe('the family card', () => {
  it("adds a child with the child's first and last name", async () => {
    render(<MemoryRouter><FamilyCard planActive /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /Add a child/ }))
    fireEvent.change(nameBox("Child's name", 'First name'), { target: { value: 'Child' } })
    const add = screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    fireEvent.change(nameBox("Child's name", 'Last name'), { target: { value: 'Two ' } })
    fireEvent.click(add)
    await waitFor(() => expect(calls.addChild).toHaveBeenCalledWith({ firstName: 'Child', lastName: 'Two', uscfId: null }))
  })

  it("edits a child's name from the parts it has", async () => {
    render(<MemoryRouter><FamilyCard planActive /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Child de One' }))
    expect(nameBox("Child's name", 'First name').value).toBe('Child')
    expect(nameBox("Child's name", 'Last name').value).toBe('de One')
    fireEvent.change(nameBox("Child's name", 'Last name'), { target: { value: 'De One' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.updateChild).toHaveBeenCalledWith('c1', { firstName: 'Child', lastName: 'De One', uscfId: null }))
  })

  it('keeps its one box with the switch off', async () => {
    flags.nameParts = false
    render(<MemoryRouter><FamilyCard planActive /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /Add a child/ }))
    expect(screen.queryByRole('group', { name: "Child's name" })).toBeNull()
    fireEvent.change(screen.getByLabelText("Child's full name"), { target: { value: 'Child Two' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(calls.addChild).toHaveBeenCalledWith({ fullName: 'Child Two', uscfId: null }))
  })
})
