// @vitest-environment jsdom
//
// Admin's member delete (decision 95): the window drawn from the server's
// 409 (MemberDeleteDialog.tsx), alone, and the Members section of Admin's
// page that opens it, with every call answered by a stand-in for fetch.
//
// - Each kind of record shows under its heading with its words, and only the
//   kinds the member has.
// - Delete member waits until each child account has a new guardian and each
//   event has a choice, and stays off while there are games or a payment in
//   progress; games offer "Turn off their account instead". With a
//   payment in progress alone, nothing in the window can help, so Delete
//   member is left out.
// - Paid entries in events still to come: Delete member waits until the
//   admin says a refund may be owed, and refundsNoted is sent.
// - "Delete the event" is offered for an empty event alone.
// - What is sent: the fingerprint and the choices, the admin deleting as each
//   event's owner unless another is chosen; or the fingerprint and turnOff.
// - The focus goes in as it opens, stays inside it on Tab and Shift+Tab, and
//   goes back to the row's button as it closes, by Cancel and by Escape; the
//   server's words sit in an alert, said again when they come back the same.
// - The page: a 409 with the list opens the window; a delete whose sign-in
//   could not be removed says so in a status line; a 409 with words alone
//   says them in an alert above the list, with the focus on it, or at the
//   window's top when it is open; a 404 takes the row away and says so.
// Every name, address and event here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiAdminMember } from '@/lib/api'
import { asMembersPage, type MemberRow } from './helpers/membersPage'
import {
  MEMBER_DELETE_WORDS,
  dollars,
  type MemberDeleteBlockers,
  type MemberDeleteCounts,
  type MemberDeleteRefusal,
  type MemberDeleteRequest,
} from '@domain/membership/memberDelete'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { MemberDeleteDialog } = await import('@/areas/admin/components/MemberDeleteDialog')
const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')

const ACTING = 'admin-acting'
const GONE = 'member-gone'

const NO_COUNTS: MemberDeleteCounts = {
  ownTickets: 0, ratingHistory: 0, scanUsage: 0, reminders: 0, directing: 0, clubOfficer: 0, boardSeats: 0,
  campaignRecipients: 0, repRequests: 0, checkMarks: 0, repliesKept: 0, namesCleared: 0, logLinesAbout: 0,
}

function blockers(over: Partial<MemberDeleteBlockers> = {}): MemberDeleteBlockers {
  return {
    member: { id: GONE, fullName: 'Player One', role: 'member' },
    games: { count: 0, items: [] },
    pendingPayments: 0,
    events: { count: 0, items: [] },
    owners: [{ id: ACTING, fullName: 'Admin Sample' }, { id: 'admin-other', fullName: 'Admin Other' }],
    children: { count: 0, items: [] },
    logLines: { count: 0, items: [] },
    payments: { completed: 0, failed: 0, unfinished: 0 },
    registrations: { count: 0, items: [] },
    paidUpcoming: { count: 0, items: [] },
    counts: NO_COUNTS,
    ...over,
  }
}

const refused = (b: MemberDeleteBlockers, error: string = MEMBER_DELETE_WORDS.needsChoice, fingerprint = 'fingerprint-1'): MemberDeleteRefusal => ({ error, blockers: b, fingerprint })

const MEMBERS: ApiAdminMember[] = [
  { id: GONE, email: 'player.one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member' },
  { id: 'member-two', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member' },
  { id: 'child-sample', email: '', full_name: 'Child Sample', uscf_id: null, membership_status: 'none', membership_expiry: null, role: 'member' },
  { id: ACTING, email: 'admin.sample@example.org', full_name: 'Admin Sample', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'lca_admin' },
]

const EVENT_EMPTY = { id: 'event-empty', name: 'Sample Winter Open', date: '2026-12-12', empty: true, directors: [] }
const EVENT_USED = { id: 'event-used', name: 'Sample Fall Swiss', date: '2026-10-24', empty: false, directors: [{ id: 'director-sample', fullName: 'Director Sample' }] }
const CHILD = { id: 'child-sample', fullName: 'Child Sample' }

let opener: HTMLButtonElement

beforeEach(() => {
  opener = document.createElement('button')
  opener.textContent = 'Row delete'
  document.body.appendChild(opener)
})
afterEach(() => {
  cleanup()
  opener.remove()
  vi.unstubAllGlobals()
})

/** The window as the page holds it: open while it has a refusal; Cancel and Escape clear it. */
function Harness({ start, onSubmit, busy = false }: { start: MemberDeleteRefusal; onSubmit?: (body: MemberDeleteRequest) => void; busy?: boolean }) {
  const [refusal, setRefusal] = useState<MemberDeleteRefusal | null>(start)
  return (
    <>
      <MemberDeleteDialog
        name="Player One"
        refusal={refusal}
        members={MEMBERS}
        actingId={ACTING}
        busy={busy}
        onSubmit={onSubmit ?? (() => {})}
        onCancel={() => setRefusal(null)}
        returnTo={() => opener}
      />
      <button type="button" onClick={() => setRefusal(refused(blockers({ children: { count: 1, items: [CHILD] } }), MEMBER_DELETE_WORDS.changed, 'fingerprint-2'))}>
        Answer again
      </button>
    </>
  )
}

const deleteButton = () => screen.getByRole('button', { name: 'Delete member' }) as HTMLButtonElement
const heading = (name: string) => screen.getByRole('heading', { level: 3, name })

describe('the words', () => {
  it('give an amount with its cents when it has any', () => {
    expect(dollars(35)).toBe('$35')
    expect(dollars(35.5)).toBe('$35.50')
    expect(dollars(0.25)).toBe('$0.25')
  })


  it('start every refusal with "Nothing was changed.", the list\'s own and an unreadable request\'s too', () => {
    const { signInKept, turnOffSignInKept, ...refusals } = MEMBER_DELETE_WORDS
    for (const [key, words] of Object.entries(refusals)) expect(words.startsWith('Nothing was changed. '), key).toBe(true)
    // The two that follow a step that went through say what was done instead.
    expect(signInKept.startsWith('The member was deleted')).toBe(true)
    expect(turnOffSignInKept.startsWith('Their roles were removed')).toBe(true)
  })
})

describe('the window, kind by kind', () => {
  it('shows each kind the member has under its heading, with its words, and the server\'s words in an alert', () => {
    render(<Harness start={refused(blockers({
      events: { count: 1, items: [EVENT_USED] },
      children: { count: 1, items: [CHILD] },
      logLines: { count: 3, items: [{ id: 'log-1', action: 'tournament_create', date: '2026-11-02 15:00:00', words: 'Sample Fall Swiss' }] },
      payments: { completed: 2, failed: 1, unfinished: 1 },
      registrations: { count: 1, items: [{ id: 'entry-1', name: 'Sample Winter Open', date: '2026-12-12' }] },
      counts: { ...NO_COUNTS, ratingHistory: 3, ownTickets: 1, repliesKept: 2, namesCleared: 1, logLinesAbout: 2 },
    }))} />)
    const dialog = screen.getByRole('dialog', { name: "Delete Player One's account" })
    expect(within(dialog).getByRole('alert').textContent).toBe(MEMBER_DELETE_WORDS.needsChoice)

    expect(heading('Events they made')).toBeTruthy()
    expect(screen.getByText('Sample Fall Swiss, Sat, Oct 24, 2026')).toBeTruthy()

    expect(heading('Child accounts')).toBeTruthy()
    expect(screen.getByLabelText('New guardian for Child Sample')).toBeTruthy()

    expect(heading('Activity log lines they wrote')).toBeTruthy()
    expect(screen.getByText('Kept, with their name.')).toBeTruthy()
    expect(screen.getByText('Mon, Nov 2, 2026, 9:00 AM: Created event, Sample Fall Swiss')).toBeTruthy()
    expect(screen.getByText('And 2 more.')).toBeTruthy()

    expect(heading('Payments')).toBeTruthy()
    // Completed, failed and a checkout started and left: all kept.
    expect(screen.getByText('4 payments. Kept as records, with their name.')).toBeTruthy()

    expect(heading('Event entries')).toBeTruthy()
    expect(screen.getByText('Removed. Places in events not yet played are freed.')).toBeTruthy()
    expect(screen.getByText('Sample Winter Open, Sat, Dec 12, 2026')).toBeTruthy()

    expect(heading('Other records')).toBeTruthy()
    for (const line of [
      'Removed: 1 support ticket',
      'Removed: 3 rating history entries',
      "Kept, with their name taken off: 2 replies on other people's support tickets",
      'Kept, with their name taken off: 1 other record that names them',
      // A line about them keeps the name it was written with.
      'Kept: 2 activity log lines about them',
    ]) expect(screen.getByText(line), line).toBeTruthy()

    // Kinds with none are left out.
    expect(screen.queryByRole('heading', { name: 'Games played' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Payment in progress' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Turn off their account instead' })).toBeNull()
  })

  it('keeps Delete member off until each child account has a new guardian, offering any member but the one deleted and the child', () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} start={refused(blockers({ children: { count: 1, items: [CHILD] } }))} />)
    expect(deleteButton().disabled).toBe(true)
    expect(screen.getByText('Choose a new guardian for each child account.')).toBeTruthy()
    const select = screen.getByLabelText('New guardian for Child Sample') as HTMLSelectElement
    expect(select.value).toBe('')
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Choose a member',
      'Admin Sample (admin.sample@example.org)',
      'Player Two (player.two@example.org)',
    ])
    fireEvent.click(deleteButton())
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.change(select, { target: { value: 'member-two' } })
    expect(deleteButton().disabled).toBe(false)
    expect(screen.queryByText('Choose a new guardian for each child account.')).toBeNull()
    fireEvent.click(deleteButton())
    expect(onSubmit).toHaveBeenCalledWith({ fingerprint: 'fingerprint-1', choices: { events: [], children: [{ id: 'child-sample', guardian: 'member-two' }] } })
  })

  it('offers "Delete the event" for an empty event alone, and says the other can\'t be deleted', () => {
    render(<Harness start={refused(blockers({ events: { count: 2, items: [EVENT_EMPTY, EVENT_USED] } }))} />)
    const empty = screen.getByRole('group', { name: 'Sample Winter Open, Sat, Dec 12, 2026' })
    const used = screen.getByRole('group', { name: 'Sample Fall Swiss, Sat, Oct 24, 2026' })
    expect(within(empty).getByRole('radio', { name: 'Give it to' })).toBeTruthy()
    expect(within(empty).getByRole('radio', { name: 'Delete the event' })).toBeTruthy()
    expect(within(used).queryByRole('radio')).toBeNull()
    expect(within(used).getByText("Can't be deleted: it has entries or games.")).toBeTruthy()
    // The used event's owners: the LCA admins and its own director.
    const to = within(used).getByRole('combobox', { name: 'Give Sample Fall Swiss to' }) as HTMLSelectElement
    expect([...to.options].map((o) => o.textContent)).toEqual(['Admin Sample', 'Admin Other', 'Director Sample'])
    expect(to.value).toBe(ACTING)
  })

  it('with games, says the account can\'t be deleted, leaves out Delete member and the choices, and offers to turn it off instead', () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} start={refused(blockers({
      games: { count: 3, items: [{ id: 'event-played', name: 'Sample Fall Swiss', date: '2026-10-24', games: 4 }] },
      events: { count: 1, items: [EVENT_USED] },
      children: { count: 1, items: [CHILD] },
    }), MEMBER_DELETE_WORDS.games)} />)
    expect(heading('Games played')).toBeTruthy()
    expect(screen.getByText("They have played games, so their account can't be deleted.")).toBeTruthy()
    expect(screen.getByText('Sample Fall Swiss, Sat, Oct 24, 2026: 4 games')).toBeTruthy()
    expect(screen.getByText('And 2 more events.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete member' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Events they made' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Child accounts' })).toBeNull()
    const turnOff = screen.getByRole('button', { name: 'Turn off their account instead' })
    const words = document.getElementById(turnOff.getAttribute('aria-describedby') ?? '')
    expect(words?.textContent).toBe('They can no longer sign in. Their name stays on results.')
    fireEvent.click(turnOff)
    expect(onSubmit).toHaveBeenCalledWith({ fingerprint: 'fingerprint-1', turnOff: true })
  })

  it('with a payment in progress, says so and leaves out Delete member, with no choice', () => {
    render(<Harness start={refused(blockers({ pendingPayments: 1 }), MEMBER_DELETE_WORDS.pending)} />)
    expect(heading('Payment in progress')).toBeTruthy()
    expect(screen.getByText('A payment is still in progress. Try again later.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete member' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Turn off their account instead' })).toBeNull()
  })

  it('says in Help that the same address can sign up again as a new account, and where a sign-in left is found', () => {
    render(<Harness start={refused(blockers({ children: { count: 1, items: [CHILD] } }))} />)
    const help = document.querySelector('[data-slot="member-delete-help"]') as HTMLDetailsElement
    expect(help.tagName).toBe('DETAILS')
    expect(within(help).getByText('Help').tagName).toBe('SUMMARY')
    expect(help.textContent).toContain('The same email address can sign up again later, and that makes a new, empty account.')
    expect(help.textContent).toContain('the activity log says so, with the account')
  })

  it('with paid entries in events still to come, waits until the admin says a refund may be owed, and sends that', () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} start={refused(blockers({
      registrations: { count: 2, items: [{ id: 'reg-1', name: 'Sample Spring Open', date: '2027-03-13' }, { id: 'reg-2', name: 'Sample Fall Swiss', date: '2026-10-24' }] },
      paidUpcoming: { count: 1, items: [{ id: 'reg-1', name: 'Sample Spring Open', date: '2027-03-13', amount: 30.5 }] },
    }))} />)
    expect(heading('Paid entries in events still to come')).toBeTruthy()
    expect(screen.getByText('Paid entries in events still to come: 1. A refund may be owed.')).toBeTruthy()
    expect(screen.getByText(/Sample Spring Open, .*: paid \$30.50/)).toBeTruthy()
    expect(deleteButton().disabled).toBe(true)
    expect(screen.getByText('Say that a refund may be owed for the paid entries.')).toBeTruthy()
    const box = screen.getByRole('checkbox', { name: 'A refund may be owed for these entries' }) as HTMLInputElement
    expect(box.getAttribute('aria-describedby')).toBeTruthy()
    fireEvent.click(box)
    expect(deleteButton().disabled).toBe(false)
    fireEvent.click(deleteButton())
    expect(onSubmit).toHaveBeenCalledWith({ fingerprint: 'fingerprint-1', choices: { events: [], children: [], refundsNoted: true } })
  })

  it('sends the choices with the admin deleting as each event\'s owner, a delete where chosen, and the owner for the events not named', () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} start={refused(blockers({
      events: { count: 25, items: [EVENT_EMPTY, EVENT_USED] },
      children: { count: 1, items: [CHILD] },
    }))} />)
    expect(screen.getByText('23 more events')).toBeTruthy()
    const rest = screen.getByLabelText('The other events go to') as HTMLSelectElement
    expect(rest.value).toBe(ACTING)
    expect([...rest.options].map((o) => o.textContent)).toEqual(['Admin Sample', 'Admin Other'])
    fireEvent.change(screen.getByLabelText('New guardian for Child Sample'), { target: { value: ACTING } })

    fireEvent.click(deleteButton())
    expect(onSubmit).toHaveBeenLastCalledWith({
      fingerprint: 'fingerprint-1',
      choices: {
        events: [{ id: 'event-empty', action: 'give', to: ACTING }, { id: 'event-used', action: 'give', to: ACTING }],
        rest: ACTING,
        children: [{ id: 'child-sample', guardian: ACTING }],
      },
    })

    const empty = screen.getByRole('group', { name: 'Sample Winter Open, Sat, Dec 12, 2026' })
    fireEvent.click(within(empty).getByRole('radio', { name: 'Delete the event' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Give Sample Fall Swiss to' }), { target: { value: 'director-sample' } })
    fireEvent.change(rest, { target: { value: 'admin-other' } })
    fireEvent.click(deleteButton())
    expect(onSubmit).toHaveBeenLastCalledWith({
      fingerprint: 'fingerprint-1',
      choices: {
        events: [{ id: 'event-empty', action: 'delete' }, { id: 'event-used', action: 'give', to: 'director-sample' }],
        rest: 'admin-other',
        children: [{ id: 'child-sample', guardian: ACTING }],
      },
    })
  })

  it('reads "Deleting..." and stays off while the delete is on its way', () => {
    function Busy() {
      const [busy, setBusy] = useState(false)
      return (
        <MemberDeleteDialog
          name="Player One" refusal={refused(blockers())} members={MEMBERS} actingId={ACTING} busy={busy}
          onSubmit={() => setBusy(true)} onCancel={() => {}} returnTo={() => opener}
        />
      )
    }
    render(<Busy />)
    fireEvent.click(deleteButton())
    const button = screen.getByRole('button', { name: 'Deleting...' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('never offers a child\'s profile as a guardian', () => {
    const members: ApiAdminMember[] = [...MEMBERS, { id: 'child-other', email: 'player.one@example.org', full_name: 'Child Other', uscf_id: null, membership_status: 'none', membership_expiry: null, role: 'member' }]
    render(
      <MemberDeleteDialog
        name="Player One" refusal={refused(blockers({ children: { count: 2, items: [CHILD, { id: 'child-other', fullName: 'Child Other' }] } }))}
        members={members} actingId={ACTING} busy={false} onSubmit={() => {}} onCancel={() => {}} returnTo={() => opener}
      />,
    )
    for (const name of ['Child Sample', 'Child Other']) {
      const select = screen.getByLabelText(`New guardian for ${name}`) as HTMLSelectElement
      expect([...select.options].map((o) => o.value)).toEqual(['', ACTING, 'member-two'])
    }
  })

  it('with more child accounts than the list names, keeps Delete member off and says why', () => {
    render(<Harness start={refused(blockers({ children: { count: 101, items: [CHILD] } }))} />)
    fireEvent.change(screen.getByLabelText('New guardian for Child Sample'), { target: { value: 'member-two' } })
    expect(deleteButton().disabled).toBe(true)
    expect(screen.getByText('This member has too many child accounts to choose for here.')).toBeTruthy()
  })

  it('says the same words again when the server answers with them twice', () => {
    render(<Harness start={refused(blockers({ children: { count: 1, items: [CHILD] } }), MEMBER_DELETE_WORDS.changed)} />)
    const first = screen.getByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Answer again', hidden: true }))
    const second = screen.getByRole('alert')
    expect(second.textContent).toBe(MEMBER_DELETE_WORDS.changed)
    // A new alert, not the same one with the same words, so it is read out.
    expect(second).not.toBe(first)
  })

  it('says the server\'s new words in the alert when the list comes back, keeping a choice that still holds', () => {
    render(<Harness start={refused(blockers({ children: { count: 1, items: [CHILD] } }))} />)
    fireEvent.change(screen.getByLabelText('New guardian for Child Sample'), { target: { value: 'member-two' } })
    fireEvent.click(screen.getByRole('button', { name: 'Answer again', hidden: true }))
    expect(screen.getByRole('alert').textContent).toBe(MEMBER_DELETE_WORDS.changed)
    expect((screen.getByLabelText('New guardian for Child Sample') as HTMLSelectElement).value).toBe('member-two')
  })

  it('groups each event\'s choice in a fieldset with a legend, and gives every select a name', () => {
    render(<Harness start={refused(blockers({
      events: { count: 25, items: [EVENT_EMPTY, EVENT_USED] },
      children: { count: 1, items: [CHILD] },
    }))} />)
    const dialog = screen.getByRole('dialog')
    const fieldsets = [...dialog.querySelectorAll('fieldset')]
    expect(fieldsets).toHaveLength(2)
    for (const f of fieldsets) expect(f.querySelector(':scope > legend')?.textContent).toBeTruthy()
    const selects = within(dialog).getAllByRole('combobox')
    expect(selects).toHaveLength(4)
    for (const s of selects) {
      const named = (s as HTMLSelectElement).labels.length > 0 || Boolean(s.getAttribute('aria-label'))
      expect(named, s.id).toBe(true)
    }
  })
})

describe('the focus', () => {
  it('goes into the window as it opens and back to the row\'s button on Cancel', async () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} start={refused(blockers())} />)
    const dialog = screen.getByRole('dialog')
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(opener))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('stays inside the window: Tab from its last control goes to its first, and Shift+Tab from its first to its last', async () => {
    render(<Harness start={refused(blockers({ children: { count: 1, items: [CHILD] } }))} />)
    const dialog = screen.getByRole('dialog')
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    const guardian = screen.getByLabelText('New guardian for Child Sample') as HTMLSelectElement
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    // Delete member is off until a guardian is chosen, so Cancel is the last control that takes the focus.
    cancel.focus()
    fireEvent.keyDown(cancel, { key: 'Tab' })
    expect(document.activeElement).toBe(guardian)
    fireEvent.keyDown(guardian, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(cancel)
  })

  it('goes back to the row\'s button on Escape', async () => {
    render(<Harness start={refused(blockers())} />)
    const dialog = screen.getByRole('dialog')
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })
})

// ── The page ─────────────────────────────────────────────────────────────────

interface Answer { status: number; body: unknown }
let calls: Array<{ url: string; method: string; body: string | null }> = []
let answers: Record<string, Answer[]> = {}
const on = (method: string, url: string, ...list: Answer[]) => {
  answers[`${method} ${url}`] = list
}
const deletes = () => calls.filter((c) => c.method === 'DELETE')

function admin(): AuthContextValue {
  return {
    user: { id: ACTING, email: 'admin.sample@example.org', user_metadata: { role: 'lca_admin' } },
    session: { access_token: 'sample-token' },
    member: { id: ACTING, email: 'admin.sample@example.org', full_name: 'Admin Sample', role: 'lca_admin', club_id: null, membership_status: 'active' },
    role: 'lca_admin', seats: [], managedClubs: [], isBoardMember: true,
    assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
    loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
    startImpersonation: async () => {},
  } as unknown as AuthContextValue
}

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

async function membersPage() {
  await act(async () => {
    render(
      <AuthContext.Provider value={admin()}>
        <MemoryRouter initialEntries={['/admin/members']}>
          <Routes>
            <Route path="/admin/:section" element={<AdminPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByLabelText('Name for Player Two', undefined, { timeout: 5000 })
}

/**
 * Presses the row's Delete button, from the keyboard's focus, and Continue in the check that follows. The check says
 * the account goes now, for good, when nothing needs a choice, and that a list comes first when something does.
 */
async function deleteRow(name: string) {
  const row = screen.getByLabelText(`Name for ${name}`).closest('tr')!
  // The row's Delete button names the member (it read "Delete member" on every row before).
  const button = within(row).getByRole('button', { name: `Delete ${name}` })
  button.focus()
  fireEvent.click(button)
  expect(screen.getByText(`Delete ${name}'s account? If nothing needs a choice, it is deleted now, and that can't be undone. If something does, a list shows it first.`)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  })
  await settle()
  return button
}

describe('Admin\'s Members section', () => {
  beforeEach(() => {
    calls = []
    answers = {}
    on('GET', '/api/admin/members', { status: 200, body: { members: MEMBERS.filter((m) => m.id !== ACTING).map((m) => ({ ...m, club_id: null, created_at: '2026-11-02 15:00:00' })) } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : null })
      const paged = method === 'GET' && url.startsWith('/api/admin/members?')
      const list = answers[`${method} ${paged ? '/api/admin/members' : url}`]
      const answer = list && list.length > 1 ? list.shift()! : list?.[0] ?? { status: 404, body: { error: 'Not found' } }
      return new Response(JSON.stringify(paged && answer.status === 200 ? asMembersPage((answer.body as { members: MemberRow[] }).members, url) : answer.body), { status: answer.status })
    }))
  })

  it('opens the window on a 409 with the list, and on a delete whose sign-in stayed says so in a status line', async () => {
    const b = blockers({ member: { id: 'member-two', fullName: 'Player Two', role: 'member' }, children: { count: 1, items: [CHILD] } })
    on('DELETE', '/api/admin/members/member-two',
      { status: 409, body: refused(b) },
      { status: 200, body: { success: true, authDeleted: false } })
    await membersPage()
    expect(screen.queryByRole('status')).toBeNull()
    const button = await deleteRow('Player Two')
    expect(deletes()).toHaveLength(1)
    expect(deletes()[0].body).toBeNull()

    const dialog = screen.getByRole('dialog', { name: "Delete Player Two's account" })
    expect(within(dialog).getByRole('alert').textContent).toBe(MEMBER_DELETE_WORDS.needsChoice)
    const guardian = within(dialog).getByLabelText('New guardian for Child Sample') as HTMLSelectElement
    // Any member on the page but the one deleted and the child.
    expect([...guardian.options].map((o) => o.value)).toEqual(['', GONE])
    fireEvent.change(guardian, { target: { value: GONE } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete member' }))
    })
    await settle()

    expect(JSON.parse(deletes()[1].body!)).toEqual({ fingerprint: 'fingerprint-1', choices: { events: [], children: [{ id: 'child-sample', guardian: GONE }] } })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe(MEMBER_DELETE_WORDS.signInKept)
    expect(screen.queryByLabelText('Name for Player Two')).toBeNull()
    expect(button.isConnected).toBe(false)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')))
  })

  it('offers as a guardian a member the page has not read, and says so when the members cannot be read', async () => {
    // A member whose membership has run out is not on the Active page, but can be a guardian.
    const EXPIRED = { id: 'member-three', email: 'player.three@example.org', full_name: 'Player Three', uscf_id: null, membership_status: 'expired', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }
    on('GET', '/api/admin/members', { status: 200, body: { members: [...MEMBERS.filter((m) => m.id !== ACTING).map((m) => ({ ...m, club_id: null, created_at: '2026-11-02 15:00:00' })), EXPIRED] } })
    const b = blockers({ member: { id: 'member-two', fullName: 'Player Two', role: 'member' }, children: { count: 1, items: [CHILD] } })
    on('DELETE', '/api/admin/members/member-two', { status: 409, body: refused(b) })
    await membersPage()
    expect(screen.queryByText('player.three@example.org')).toBeNull()
    await deleteRow('Player Two')
    let dialog = screen.getByRole('dialog', { name: "Delete Player Two's account" })
    const guardian = within(dialog).getByLabelText('New guardian for Child Sample') as HTMLSelectElement
    await waitFor(() => expect([...guardian.options].map((o) => o.value)).toEqual(['', GONE, 'member-three']))
    // The whole list was read once for this delete, with no query.
    expect(calls.filter((c) => c.url === '/api/admin/members')).toHaveLength(1)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await settle()

    // The next delete reads the list again; when it cannot be read, the window says so and offers nobody.
    on('GET', '/api/admin/members', { status: 500, body: { error: 'Something went wrong' } })
    await deleteRow('Player Two')
    dialog = screen.getByRole('dialog', { name: "Delete Player Two's account" })
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toBe(`${MEMBER_DELETE_WORDS.needsChoice} The members to choose a guardian from could not be loaded. Close this window and try again.`))
    expect([...(within(dialog).getByLabelText('New guardian for Child Sample') as HTMLSelectElement).options].map((o) => o.value)).toEqual([''])
    expect(calls.filter((c) => c.url === '/api/admin/members')).toHaveLength(2)
  })

  it('says the account was deleted on a 200, and turned off with the row\'s role changed on a turn off', async () => {
    on('DELETE', '/api/admin/members/member-two', { status: 200, body: { success: true, authDeleted: true } })
    on('GET', '/api/admin/members', { status: 200, body: { members: MEMBERS.filter((m) => m.id !== ACTING).map((m) => ({ ...m, role: m.id === GONE ? 'tournament_director' : m.role, club_id: null, created_at: '2026-11-02 15:00:00' })) } })
    await membersPage()
    const roleOf = (name: string) => [...screen.getByLabelText(`Name for ${name}`).closest('tr')!.querySelectorAll('select')]
      .find((s) => [...s.options].some((o) => o.value === 'lca_admin'))!.value
    expect(roleOf('Player One')).toBe('tournament_director')
    await deleteRow('Player Two')
    expect(screen.getByRole('status').textContent).toBe("Player Two's account was deleted.")

    on('DELETE', `/api/admin/members/${GONE}`,
      { status: 409, body: refused(blockers({ games: { count: 1, items: [{ id: 'event-played', name: 'Sample Fall Swiss', date: '2026-10-24', games: 1 }] } }), MEMBER_DELETE_WORDS.games) },
      { status: 200, body: { success: true, turnedOff: true, authDeleted: true } })
    await deleteRow('Player One')
    // The next delete clears the last one's line.
    expect(screen.queryByRole('status')).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn off their account instead' }))
    })
    await settle()
    expect(JSON.parse(deletes().at(-1)!.body!)).toEqual({ fingerprint: 'fingerprint-1', turnOff: true })
    expect(screen.getByRole('status').textContent).toBe("Player One's account was turned off. Their name stays on results.")
    expect(roleOf('Player One')).toBe('member')
  })

  it('says a 409 with words alone in an alert above the list, with the focus on it, and takes the row away on a 404', async () => {
    on('DELETE', '/api/admin/members/member-two', { status: 409, body: { error: MEMBER_DELETE_WORDS.notReady } })
    on('DELETE', `/api/admin/members/${GONE}`, { status: 404, body: { error: 'Member not found' } })
    await membersPage()
    await deleteRow('Player Two')
    expect(screen.queryByRole('dialog')).toBeNull()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(MEMBER_DELETE_WORDS.notReady)
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(screen.getByLabelText('Name for Player Two')).toBeTruthy()

    await deleteRow('Player One')
    expect(screen.queryByText(MEMBER_DELETE_WORDS.notReady)).toBeNull()
    expect(screen.getByRole('status').textContent).toBe("Player One's account had already been deleted.")
    expect(screen.queryByLabelText('Name for Player One')).toBeNull()
  })

  it('keeps the window open with the choices made when a step is refused in words alone', async () => {
    const b = blockers({ member: { id: 'member-two', fullName: 'Player Two', role: 'member' }, children: { count: 1, items: [CHILD] } })
    on('DELETE', '/api/admin/members/member-two',
      { status: 409, body: refused(b) },
      { status: 409, body: { error: MEMBER_DELETE_WORDS.failed } })
    await membersPage()
    await deleteRow('Player Two')
    const dialog = screen.getByRole('dialog', { name: "Delete Player Two's account" })
    fireEvent.change(within(dialog).getByLabelText('New guardian for Child Sample'), { target: { value: GONE } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete member' }))
    })
    await settle()
    const still = screen.getByRole('dialog', { name: "Delete Player Two's account" })
    expect(within(still).getByRole('alert').textContent).toBe(MEMBER_DELETE_WORDS.failed)
    expect((within(still).getByLabelText('New guardian for Child Sample') as HTMLSelectElement).value).toBe(GONE)
    await waitFor(() => expect(still.contains(document.activeElement)).toBe(true))
  })

  it('takes the row away when the server says the account is no longer on the site', async () => {
    on('DELETE', '/api/admin/members/member-two', { status: 409, body: { error: MEMBER_DELETE_WORDS.gone } })
    await membersPage()
    await deleteRow('Player Two')
    expect(screen.getByRole('status').textContent).toBe("Player Two's account had already been deleted.")
    expect(screen.queryByLabelText('Name for Player Two')).toBeNull()
  })
})
