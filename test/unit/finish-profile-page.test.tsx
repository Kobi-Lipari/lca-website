// @vitest-environment jsdom
//
// "Finish your profile" (src/pages/FinishProfilePage.tsx, decision 103): the
// first sign-in of an account Admin's "Add past members" made ahead. The
// page takes focus on arrival, asks for a name and refuses an empty one or
// the placeholder, saves through updateMe, reads the member again and goes
// back to the page it was handed, shows the server's refusal in an alert,
// and lets the person sign out. The sign-in context, the save and the US
// Chess search are stood in for; every person here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
    }),
  }
})

const calls = vi.hoisted(() => ({
  order: [] as string[],
  updateMe: vi.fn(),
  refreshMember: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', () => ({ updateMe: calls.updateMe }))
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    member: { id: 'fx-imported', full_name: PAST_MEMBER_NAME, role: 'member' },
    memberLoading: false,
    impersonating: null,
    refreshMember: calls.refreshMember,
    signOut: calls.signOut,
  }),
}))
// The US Chess search stands in as two buttons: one types an ID, one picks a record.
vi.mock('@/areas/membership/components/UscfSearchInput', () => ({
  default: ({ onSelect, onIdInput }: { onSelect: (p: unknown) => void; onIdInput?: (has: boolean) => void }) => (
    <div>
      <button type="button" onClick={() => onIdInput?.(true)}>type an id</button>
      <button
        type="button"
        onClick={() => {
          onIdInput?.(true)
          onSelect({ uscfId: '12345678', fullName: 'Player One', rating: 1500 })
        }}
      >
        pick a record
      </button>
    </div>
  ),
}))

const { FinishProfilePage } = await import('@/pages/FinishProfilePage')

function Where() {
  const location = useLocation()
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>
}

function draw(state: unknown = { from: '/tournaments/x?y=1' }) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/finish-profile', state }]}>
      <Routes>
        <Route path="/finish-profile" element={<FinishProfilePage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

const nameBox = () => screen.getByLabelText('Full Name') as HTMLInputElement
const save = () => screen.getByRole('button', { name: 'Save and continue' })
const typeName = (value: string) => fireEvent.change(nameBox(), { target: { value } })

beforeEach(() => {
  flags.memberImport = true
  calls.order = []
  calls.updateMe.mockReset().mockImplementation(async () => {
    calls.order.push('updateMe')
  })
  calls.refreshMember.mockReset().mockImplementation(async () => {
    calls.order.push('refreshMember')
  })
  calls.signOut.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
})

describe('arriving', () => {
  it('shows the heading "Finish your profile" and gives it the focus', () => {
    draw()
    const heading = screen.getByRole('heading', { level: 1, name: 'Finish your profile' })
    expect(document.activeElement).toBe(heading)
  })

  it('asks for a Full Name that is required', () => {
    draw()
    expect(nameBox().required).toBe(true)
    expect(nameBox().getAttribute('aria-required')).toBe('true')
    expect(nameBox().maxLength).toBe(100)
  })

  it('writes US Chess, never USCF', () => {
    draw()
    expect(document.body.textContent).not.toContain('USCF')
  })
})

describe('the name', () => {
  it('is refused when empty, in an alert, and nothing is saved', () => {
    draw()
    fireEvent.click(save())
    expect(screen.getByRole('alert').textContent).toBe('Enter your name.')
    expect(nameBox().getAttribute('aria-invalid')).toBe('true')
    expect(calls.updateMe).not.toHaveBeenCalled()
  })

  it('is refused when only spaces', () => {
    draw()
    typeName('   ')
    fireEvent.click(save())
    expect(screen.getByRole('alert').textContent).toBe('Enter your name.')
    expect(calls.updateMe).not.toHaveBeenCalled()
  })

  it('is refused when it is the placeholder, with or without spaces around it, and nothing is saved', () => {
    draw()
    typeName(PAST_MEMBER_NAME)
    fireEvent.click(save())
    expect(screen.getByRole('alert').textContent).toBe('Enter your name.')
    expect(calls.updateMe).not.toHaveBeenCalled()
    typeName(`  ${PAST_MEMBER_NAME}  `)
    fireEvent.click(save())
    expect(calls.updateMe).not.toHaveBeenCalled()
  })

  it('is refused when longer than 100 characters', () => {
    draw()
    typeName('P'.repeat(101))
    fireEvent.click(save())
    expect(screen.getByRole('alert').textContent).toBe('Your name can be at most 100 characters.')
    expect(calls.updateMe).not.toHaveBeenCalled()
  })

  it('takes a name of exactly 100 characters', async () => {
    draw()
    typeName('P'.repeat(100))
    fireEvent.click(save())
    await waitFor(() => expect(calls.updateMe).toHaveBeenCalledWith({ fullName: 'P'.repeat(100) }))
  })
})

describe('saving', () => {
  it('saves the trimmed name, reads the member again, then goes back to where the person was going', async () => {
    draw({ from: '/tournaments/x?y=1' })
    typeName('  Player One  ')
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/tournaments/x?y=1'))
    expect(calls.updateMe).toHaveBeenCalledTimes(1)
    expect(calls.updateMe).toHaveBeenCalledWith({ fullName: 'Player One' })
    expect(calls.refreshMember).toHaveBeenCalledTimes(1)
    expect(calls.order).toEqual(['updateMe', 'refreshMember'])
  })

  it('goes to the dashboard when nothing says where', async () => {
    draw(null)
    typeName('Player One')
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/dashboard'))
  })

  it('goes to the dashboard rather than to an address off this site', async () => {
    draw({ from: '//evil.example' })
    typeName('Player One')
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/dashboard'))
  })

  it('sends the US Chess ID with the name when a record is chosen', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'pick a record' }))
    expect(screen.getByText('Rating 1500 will be saved to your profile.')).toBeTruthy()
    typeName('Player One')
    fireEvent.click(save())
    await waitFor(() => expect(calls.updateMe).toHaveBeenCalledWith({ fullName: 'Player One', uscfId: '12345678' }))
  })

  it('asks for a record to be chosen, or the ID box cleared, when an ID is typed and none chosen', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'type an id' }))
    typeName('Player One')
    fireEvent.click(save())
    expect(screen.getByRole('alert').textContent).toBe(
      'Select a US Chess record from the search results, or clear the US Chess ID box.',
    )
    expect(calls.updateMe).not.toHaveBeenCalled()
  })

  it('locks the box and the button while the save is out', async () => {
    let finish!: () => void
    calls.updateMe.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
    draw()
    typeName('Player One')
    fireEvent.click(save())
    expect(nameBox().disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Saving...' }) as HTMLButtonElement).disabled).toBe(true)
    finish()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/tournaments/x?y=1'))
  })
})

describe('a refusal', () => {
  it('shows the server\'s own words in the alert, keeps the name typed, and does not read the member again', async () => {
    calls.updateMe.mockRejectedValueOnce(new Error('That name is not allowed.'))
    draw()
    typeName('Player One')
    fireEvent.click(save())
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(within(alert).getByText('That name is not allowed.')).toBeTruthy())
    expect(calls.refreshMember).not.toHaveBeenCalled()
    expect(nameBox().value).toBe('Player One')
    expect(nameBox().disabled).toBe(false)
    expect(screen.queryByTestId('where')).toBeNull()
  })

  it('says it in its own words when the failure carries none', async () => {
    calls.updateMe.mockRejectedValueOnce('boom')
    draw()
    typeName('Player One')
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Your name could not be saved. Try again.'))
  })

  it('lets the person try again, and goes on when the second try works', async () => {
    calls.updateMe.mockRejectedValueOnce(new Error('Try later'))
    draw()
    typeName('Player One')
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Try later'))
    fireEvent.click(save())
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/tournaments/x?y=1'))
    expect(calls.updateMe).toHaveBeenCalledTimes(2)
  })
})

describe('Sign out', () => {
  it('signs the person out and goes to the sign-in page', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(calls.signOut).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/login'))
    expect(calls.updateMe).not.toHaveBeenCalled()
  })
})
