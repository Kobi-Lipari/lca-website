// @vitest-environment jsdom
//
// The last small targets on the pages board members and LCA admins use, at
// least 44 by 44 pixels (WCAG 2.2 target size): on the Board page an admin
// edits, Add a board seat, Add seat, Cancel and each seat's Retire icon; on a
// governance document list, Add document, Save, Cancel and each document's
// Edit and Delete icons, which now also carry a name; and on the Board
// inbox, the seat filter, Mark resolved and Delete. jsdom draws no layout, so
// each target is held to the classes that give it its size, and those
// classes to the pixels Tailwind builds them into with the site's tokens
// (test/unit/helpers/tailwindPx.ts). The print page's three selects are
// measured in the browser, in test/a11y/member-targets.spec.ts. Every
// person, seat, ticket and document here is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ApiBoardTicket } from '@/lib/api'
import { builder, setBy } from './helpers/tailwindPx'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const TICKET: ApiBoardTicket = {
  id: 'ticket-sample', number: 7, name: 'Player One', email: 'player-one@example.org', subject: 'Sample question about a rating',
  status: 'open', seat_id: 'seat-sample', seat_role: 'Sample seat', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00',
  message_count: 1, last_message: 'Sample words.', last_sender_type: 'member', last_activity_at: '2026-11-02 15:00:00', seat_holder_count: 1,
}
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  const { heritageApi } = await import('./helpers/heritageAnswers')
  return {
    ...real,
    ...heritageApi,
    adminCreateBoardMember: vi.fn(), adminUpdateBoardMember: vi.fn(), adminDeleteBoardMember: vi.fn(),
    getBoardTickets: async () => ({ tickets: [TICKET], seatIds: [TICKET.seat_id], isAdmin: true }),
    getBoardTicket: async () => ({ ticket: TICKET, messages: [] }),
  }
})

const { BoardPage } = await import('@/pages/BoardPage')
const { BoardInboxPage } = await import('@/pages/BoardInboxPage')
const { GovernanceDocuments } = await import('@/areas/governance/components/GovernanceDocuments')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')
const { SEATS } = await import('./helpers/heritageAnswers')

afterEach(() => {
  cleanup()
})

/** A control's classes. */
const classes = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/)
/** A target 44 pixels tall at least, and for an icon button 44 wide too. */
function isTarget(el: Element, icon = false) {
  const what = `${el.tagName} ${el.getAttribute('aria-label') ?? el.getAttribute('title') ?? el.textContent}`
  expect(classes(el), what).toContain('min-h-11')
  if (icon) {
    expect(classes(el), what).toContain('min-w-11')
    expect(classes(el), what).toContain('inline-flex')
  }
}

async function drawn(page: ReactElement, route: string) {
  await act(async () => {
    render(
      <AuthContext.Provider value={visitor('lca_admin')}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={route} element={page} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
}

describe('the classes the targets wear', () => {
  let css: (classes: string[]) => string
  beforeAll(async () => {
    css = (await builder())(['min-h-11', 'min-w-11'])
  })

  it('build to 44 pixels', () => {
    expect(setBy(css, 'min-h-11', 'min-height')).toEqual({ px: 44, media: null })
    expect(setBy(css, 'min-w-11', 'min-width')).toEqual({ px: 44, media: null })
  })
})

describe('the Board page an admin edits', () => {
  it('gives Add a board seat, Add seat, Cancel and each seat\'s Retire icon 44 pixels', async () => {
    await drawn(<BoardPage />, '/governance/board')
    await screen.findByText('Player Three')
    const retire = screen.getAllByTitle(/^Retire this seat/)
    expect(retire).toHaveLength(SEATS.length)
    for (const button of retire) isTarget(button, true)
    const add = screen.getByRole('button', { name: /Add a board seat/ })
    isTarget(add)
    await act(async () => {
      fireEvent.click(add)
    })
    for (const name of ['Add seat', 'Cancel']) isTarget(screen.getByRole('button', { name }))
  })
})

describe('a governance document list an admin edits', () => {
  it('names each document\'s Edit and Delete icons and gives them, Add document, Save and Cancel 44 pixels', async () => {
    await drawn(<GovernanceDocuments category="minutes" title="Minutes" isAdmin />, '/governance/minutes')
    await screen.findByText('Fixture board meeting')
    isTarget(screen.getByRole('button', { name: 'Edit Fixture board meeting' }), true)
    isTarget(screen.getByRole('button', { name: 'Delete Fixture board meeting' }), true)
    const add = screen.getByRole('button', { name: /Add document/ })
    isTarget(add)
    await act(async () => {
      fireEvent.click(add)
    })
    for (const name of ['Save', 'Cancel']) isTarget(screen.getByRole('button', { name }))
  })
})

describe('the Board inbox', () => {
  it('gives the seat filter, Mark resolved and Delete 44 pixels', async () => {
    await drawn(<BoardInboxPage />, '/board/inbox')
    await screen.findByText(TICKET.subject)
    isTarget(screen.getByRole('combobox'))
    await act(async () => {
      fireEvent.click(screen.getByText(TICKET.subject))
    })
    isTarget(await screen.findByRole('button', { name: /Mark resolved/ }))
    isTarget(screen.getByRole('button', { name: 'Delete this ticket' }))
  })
})
