// @vitest-environment jsdom
//
// The keepers' panel for the people who run a club (decision 19,
// src/areas/clubs/components/ClubPeoplePanel.tsx): its empty state, the
// search by name (nothing until two letters, after a short pause, each
// member found a button with their name), choosing and adding with a role,
// removing after a confirm in words, and every refusal said in words; an
// Add and a Remove never run at once, the focus after a removal, members
// already listed left out of the search, an older search's answer dropped,
// and the view-only variant. The calls are mocked where the panel imports
// them. Every name and club here is made up.
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http'
import type { ClubPerson } from '@/areas/clubs/clubPeople'

const api = vi.hoisted(() => ({
  adminAddClubOfficer: vi.fn(),
  adminRemoveClubOfficer: vi.fn(),
  findClubPeopleCandidates: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { ClubPeoplePanel } = await import('@/areas/clubs/components/ClubPeoplePanel')
const { FIND_WAIT_MS, PEOPLE_PANEL_WORDS } = await import('@/areas/clubs/clubPeople')

const CLUB_ID = 'example-chess-club'
const PRESIDENT: ClubPerson = { id: 'officer-1', member_id: 'm-one', role: 'Club President', full_name: 'Player One' }
const COACH: ClubPerson = { id: 'officer-2', member_id: 'm-two', role: 'Club Coach', full_name: 'Player Two' }

const changes: ClubPerson[][] = []
function Host({ start, viewOnly }: { start: ClubPerson[]; viewOnly?: boolean }) {
  const [people, setPeople] = useState(start)
  return (
    <ClubPeoplePanel
      clubId={CLUB_ID}
      viewOnly={viewOnly}
      people={people}
      onChange={(next) => {
        changes.push(next)
        setPeople(next)
      }}
    />
  )
}

/** The panel's status: what the last press did. */
const said = () => screen.getAllByRole('status').find((el) => el.id !== 'club-person-found')?.textContent ?? ''
/** The search's own status. */
const searchSaid = () => document.getElementById('club-person-found')?.textContent ?? ''
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const THIRD: ClubPerson = { id: 'officer-3', member_id: 'm-three', role: 'Club Treasurer', full_name: 'Player Three' }
/** A promise and the hand that settles it, for an answer that comes when the case says. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}
const pause = () => act(async () => { await new Promise((r) => setTimeout(r, FIND_WAIT_MS + 100)) })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  changes.length = 0
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the people who run the club, for a keeper', () => {
  it('says so in words when no one is listed, with its heading and the words on the email, and offers nothing until a name is typed', async () => {
    render(<Host start={[]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'People who run the club' })).toBeTruthy()
    expect(screen.getByText('No one is listed yet. Add the people who run this club, such as its president or its coach.')).toBeTruthy()
    expect(screen.getByText(PEOPLE_PANEL_WORDS.intro)).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Members found' })).toBeNull()
    // One letter is not looked up, even after the pause.
    type('Name', 'P')
    await act(async () => { await new Promise((r) => setTimeout(r, FIND_WAIT_MS + 100)) })
    expect(api.findClubPeopleCandidates).not.toHaveBeenCalled()
    expect(searchSaid()).toBe('')
    expect((screen.getByLabelText('Role') as HTMLInputElement).maxLength).toBe(60)
  })

  it('lists each person as role and name with a Remove named for them, and no email', () => {
    render(<Host start={[PRESIDENT, { ...COACH, email: 'player.two@example.org' } as ClubPerson]} />)
    const list = screen.getByRole('heading', { name: 'People who run the club' }).closest('section') as HTMLElement
    const rows = within(list).getAllByRole('listitem').map((li) => Array.from(li.querySelectorAll('p')).map((p) => p.textContent))
    expect(rows).toEqual([['Club President', 'Player One'], ['Club Coach', 'Player Two']])
    expect(screen.getByRole('button', { name: 'Remove Player One, Club President' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('@')
  })

  it('looks a name up after two letters and a pause, offers each member found as a button, and adds the one chosen with a role', async () => {
    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-one', full_name: 'Player One' }, { id: 'm-two', full_name: 'Player Two' }])
    api.adminAddClubOfficer.mockResolvedValue([PRESIDENT])
    render(<Host start={[]} />)
    type('Name', 'pla')
    expect(searchSaid()).toBe('Searching…')
    await waitFor(() => expect(screen.getByRole('list', { name: 'Members found' })).toBeTruthy())
    expect(api.findClubPeopleCandidates).toHaveBeenCalledTimes(1)
    expect(api.findClubPeopleCandidates).toHaveBeenCalledWith(CLUB_ID, 'pla')
    expect(searchSaid()).toBe('2 members found.')

    fireEvent.click(screen.getByRole('button', { name: 'Player One' }))
    expect(screen.queryByRole('list', { name: 'Members found' })).toBeNull()
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Player One')
    expect(document.activeElement).toBe(screen.getByLabelText('Role'))
    expect(searchSaid()).toBe('Player One chosen.')

    type('Role', '  Club President ')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add' })) })
    expect(api.adminAddClubOfficer).toHaveBeenCalledWith(CLUB_ID, { memberId: 'm-one', title: 'Club President' })
    expect(changes).toEqual([[PRESIDENT]])
    expect(said()).toBe('Player One added as Club President.')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Role') as HTMLInputElement).value).toBe('')
    expect(screen.queryByText(PEOPLE_PANEL_WORDS.empty)).toBeNull()
  })

  it('says in words that a person must be chosen and a role written, and that nobody was found', async () => {
    api.findClubPeopleCandidates.mockResolvedValue([])
    render(<Host start={[]} />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add' })) })
    expect(said()).toBe('Choose a person from the list first. Type at least two letters of their name to find them.')
    type('Name', 'zz')
    await waitFor(() => expect(searchSaid()).toBe('No member was found by that name.'))
    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-one', full_name: 'Player One' }])
    type('Name', 'player')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player One' })).toBeTruthy())
    expect(searchSaid()).toBe('1 member found.')
    fireEvent.click(screen.getByRole('button', { name: 'Player One' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add' })) })
    expect(said()).toBe('Write their role, such as President.')
    expect(api.adminAddClubOfficer).not.toHaveBeenCalled()
  })

  it('says the server\'s refusal and a failed search in words, and keeps what was typed', async () => {
    api.findClubPeopleCandidates.mockRejectedValueOnce(new ApiError('Forbidden', 403))
    render(<Host start={[COACH]} />)
    type('Name', 'player')
    await waitFor(() => expect(searchSaid()).toBe('The search did not work: Forbidden.'))

    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-one', full_name: 'Player One' }])
    type('Name', 'player o')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player One' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Player One' }))
    type('Role', 'Club Coach')
    api.adminAddClubOfficer.mockRejectedValue(new ApiError('That person already runs this club. Remove them first to change their role.', 400))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add' })) })
    expect(said()).toBe('Player One was not added: That person already runs this club. Remove them first to change their role.')
    expect((screen.getByLabelText('Role') as HTMLInputElement).value).toBe('Club Coach')
    expect(changes).toEqual([])
  })

  it('removes a person only after the confirm in words, and says what happened', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    api.adminRemoveClubOfficer.mockResolvedValue(undefined)
    render(<Host start={[PRESIDENT, COACH]} />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player Two, Club Coach' })) })
    expect(confirm).toHaveBeenCalledWith('Remove Player Two (Club Coach) from the people who run the club? They will no longer show on the club\'s page.')
    expect(api.adminRemoveClubOfficer).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player Two, Club Coach' })) })
    expect(api.adminRemoveClubOfficer).toHaveBeenCalledWith(CLUB_ID, 'officer-2')
    expect(changes).toEqual([[PRESIDENT]])
    expect(said()).toBe('Player Two removed.')
    expect(screen.queryByText('Player Two')).toBeNull()

    api.adminRemoveClubOfficer.mockRejectedValue(new ApiError('That person is not listed for this club. Reload the page.', 404))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player One, Club President' })) })
    expect(said()).toBe('Player One was not removed: That person is not listed for this club. Reload the page.')
    expect(screen.getByText('Player One')).toBeTruthy()
  })

  it('keeps every Remove shut while an Add is on its way, and the Add shut while a Remove is, with the busy Remove named so', async () => {
    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-three', full_name: 'Player Three' }])
    const adding = deferred<ClubPerson[]>()
    api.adminAddClubOfficer.mockReturnValue(adding.promise)
    render(<Host start={[PRESIDENT, COACH]} />)
    type('Name', 'player th')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player Three' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Player Three' }))
    type('Role', 'Club Treasurer')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add' })) })
    for (const name of ['Remove Player One, Club President', 'Remove Player Two, Club Coach']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled, name).toBe(true)
    }
    await act(async () => { adding.resolve([PRESIDENT, COACH, THIRD]) })
    expect((screen.getByRole('button', { name: 'Remove Player One, Club President' }) as HTMLButtonElement).disabled).toBe(false)

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const removing = deferred<undefined>()
    api.adminRemoveClubOfficer.mockReturnValue(removing.promise)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player Two, Club Coach' })) })
    const busy = screen.getByRole('button', { name: 'Removing Player Two, Club Coach' }) as HTMLButtonElement
    expect(busy.textContent).toBe('Removing…')
    expect((screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Remove Player Three, Club Treasurer' }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => { removing.resolve(undefined) })
    expect((screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('after a removal moves the focus to the next row\'s Remove, else the previous row\'s, else the heading', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.adminRemoveClubOfficer.mockResolvedValue(undefined)
    render(<Host start={[PRESIDENT, COACH, THIRD]} />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player Two, Club Coach' })) })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Player Three, Club Treasurer' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player Three, Club Treasurer' })) })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Player One, Club President' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remove Player One, Club President' })) })
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'People who run the club' }))
    expect(screen.getByText(PEOPLE_PANEL_WORDS.empty)).toBeTruthy()
  })

  it('leaves members who already run the club out of the search, and says so when no one else was found', async () => {
    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-one', full_name: 'Player One' }, { id: 'm-three', full_name: 'Player Three' }])
    render(<Host start={[PRESIDENT]} />)
    type('Name', 'player')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player Three' })).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Player One' })).toBeNull()
    expect(searchSaid()).toBe('1 member found.')
    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-one', full_name: 'Player One' }])
    type('Name', 'player one')
    await waitFor(() => expect(searchSaid()).toBe('Everyone found by that name already runs this club.'))
    expect(screen.queryByRole('list', { name: 'Members found' })).toBeNull()
  })

  it('drops an older search\'s answer that comes after a newer one\'s', async () => {
    const older = deferred<Array<{ id: string; full_name: string }>>()
    api.findClubPeopleCandidates.mockReturnValueOnce(older.promise).mockResolvedValueOnce([{ id: 'm-two', full_name: 'Player Two' }])
    render(<Host start={[]} />)
    type('Name', 'pla')
    await waitFor(() => expect(api.findClubPeopleCandidates).toHaveBeenCalledTimes(1))
    type('Name', 'player t')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player Two' })).toBeTruthy())
    await act(async () => { older.resolve([{ id: 'm-nine', full_name: 'Player Nine' }]) })
    expect(screen.queryByRole('button', { name: 'Player Nine' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Player Two' })).toBeTruthy()
    expect(searchSaid()).toBe('1 member found.')
  })

  it('calls nothing when it leaves the page during the pause', async () => {
    const { unmount } = render(<Host start={[]} />)
    type('Name', 'player')
    unmount()
    await pause()
    expect(api.findClubPeopleCandidates).not.toHaveBeenCalled()
  })

  it('for a reader who changes nothing draws no Add form, and the empty state\'s first sentence alone', () => {
    render(<Host start={[]} viewOnly />)
    expect(screen.getByText('No one is listed yet.')).toBeTruthy()
    expect(screen.queryByText(PEOPLE_PANEL_WORDS.empty)).toBeNull()
    expect(screen.queryByLabelText('Name')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Add a person' })).toBeNull()
  })

  it('shows a member who shares a full name with another with their email in parentheses, in the button and once chosen', async () => {
    api.findClubPeopleCandidates.mockResolvedValue([
      { id: 'm-same-1', full_name: 'Player Same', email: 'player.same@example.org' },
      { id: 'm-same-2', full_name: 'Player Same', email: 'player.same.two@example.org' },
      { id: 'm-four', full_name: 'Player Four' },
    ])
    render(<Host start={[]} />)
    type('Name', 'player')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player Same (player.same@example.org)' })).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Player Same (player.same.two@example.org)' }).textContent).toBe('Player Same (player.same.two@example.org)')
    expect(screen.getByRole('button', { name: 'Player Four' }).textContent).toBe('Player Four')
    fireEvent.click(screen.getByRole('button', { name: 'Player Same (player.same@example.org)' }))
    expect(searchSaid()).toBe('Player Same (player.same@example.org) chosen.')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Player Same')
  })
})
