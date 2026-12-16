// @vitest-environment jsdom
//
// "Finish your profile" (src/pages/FinishProfilePage.tsx, decision 103): the
// first sign-in of an account Admin's "Add past members" made ahead. The
// page takes focus on arrival, asks for a name and refuses an empty one or
// the placeholder, saves through updateMe, reads the member again and goes
// back to the page it was handed, shows the server's refusal in an alert,
// and lets the person sign out. The US Chess search is the real one, with
// its two calls answered here; the sign-in context and the save are stood
// in for. Every person here is made up.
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
      // nameParts is held off here: these cases are the page's one Full Name box. With it on, the page asks for First
      // name and Last name, and those cases are in test/unit/name-parts-forms.test.tsx.
      get: (target, key) =>
        key === 'memberImport' ? flags.memberImport : key === 'nameParts' ? false : Reflect.get(target, key),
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

/** The made-up record the US Chess lookup answers. */
const RECORD = {
  uscfId: '12345678', fullName: 'Player One', firstName: 'Player', lastName: 'One', rating: 1500, ratingType: 'Regular',
  isProvisional: false, expirationDate: null, state: 'LA', status: 'Active',
}
/** How the US Chess calls answer in a case: with the record, with none, or as a service that is down. */
const uscf = vi.hoisted(() => ({ answer: 'record' as 'record' | 'none' | 'down' }))
let underneath: typeof fetch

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
  uscf.answer = 'record'
  underneath = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    if (uscf.answer === 'down') return json({ upstreamUnavailable: true, player: null, players: [] })
    if (url.startsWith('/api/uscf/lookup')) return json({ player: uscf.answer === 'record' ? RECORD : null })
    if (url.startsWith('/api/uscf/search')) return json({ players: uscf.answer === 'record' ? [RECORD, { ...RECORD, uscfId: '12345679' }] : [] })
    throw new Error(`no call to ${url} is expected`)
  }) as typeof fetch
})
afterEach(() => {
  cleanup()
  globalThis.fetch = underneath
})

/** Picks the made-up record through the real search box, by its ID, as a person would. */
async function pickRecord() {
  fireEvent.click(screen.getByRole('button', { name: 'By ID' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'US Chess ID (optional)' }), { target: { value: '12345678' } })
  await screen.findByText('Rating 1500 will be saved to your profile.', undefined, { timeout: 3000 })
}

/** Types an ID too short to look up, so the box holds an ID and no record is chosen. */
function typeAnId() {
  fireEvent.click(screen.getByRole('button', { name: 'By ID' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'US Chess ID (optional)' }), { target: { value: '12' } })
}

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

  it('writes US Chess for the organization, and the initials only in the member number\'s name, US Chess ID', () => {
    draw()
    expect(document.body.textContent?.replaceAll('US Chess ID', '')).not.toContain('USCF')
    expect(document.body.textContent).toContain('US Chess ID')
    expect(document.body.textContent).toContain('US Chess')
  })

  it('names the search box\'s inputs, for the name search and for the ID', () => {
    draw()
    expect(screen.getByRole('textbox', { name: 'Last name' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'First name (optional)' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'By ID' }))
    expect(screen.getByRole('textbox', { name: 'US Chess ID (optional)' })).toBeTruthy()
    expect((screen.getByRole('textbox', { name: 'US Chess ID (optional)' }) as HTMLInputElement).placeholder).toBe('12345678')
  })

  it('says which search is chosen, By ID or By name, by aria-pressed and an underline, not by colour alone', () => {
    draw()
    const tab = (name: string) => screen.getByRole('button', { name })
    expect([tab('By ID').getAttribute('aria-pressed'), tab('By name').getAttribute('aria-pressed')]).toEqual(['false', 'true'])
    expect(tab('By name').className).toContain('underline')
    expect(tab('By ID').className).not.toContain('underline')
    fireEvent.click(tab('By ID'))
    expect([tab('By ID').getAttribute('aria-pressed'), tab('By name').getAttribute('aria-pressed')]).toEqual(['true', 'false'])
    expect(tab('By ID').className).toContain('underline')
  })

  it('writes US Chess, with no dash, in the search\'s answers too: matches, none found, and a service that is down', async () => {
    draw()
    fireEvent.change(screen.getByRole('textbox', { name: 'Last name' }), { target: { value: 'One' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search US Chess' }))
    await screen.findByText('2 matches. Select yours:')
    uscf.answer = 'none'
    fireEvent.click(screen.getByRole('button', { name: 'Search US Chess' }))
    await screen.findByText(/No matching US Chess records found/)
    expect(document.body.textContent?.replaceAll('US Chess ID', '')).not.toContain('USCF')
    uscf.answer = 'down'
    fireEvent.click(screen.getByRole('button', { name: 'Search US Chess' }))
    await screen.findByText('The US Chess lookup service is currently unavailable.')
    expect(document.body.textContent?.replaceAll('US Chess ID', '')).not.toContain('USCF')
    expect(document.body.textContent).not.toMatch(/[\u2013\u2014]/)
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
    await pickRecord()
    typeName('Player One')
    fireEvent.click(save())
    await waitFor(() => expect(calls.updateMe).toHaveBeenCalledWith({ fullName: 'Player One', uscfId: '12345678' }))
  })

  it('asks for a record to be chosen, or the ID box cleared, when an ID is typed and none chosen', () => {
    draw()
    typeAnId()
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
