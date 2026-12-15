// @vitest-environment jsdom
//
// The last small targets on the pages board members and LCA admins use, at
// least 44 by 44 pixels (WCAG 2.2 target size): on the Board page an admin
// edits, Add a board seat, Add seat, Cancel and each seat's Retire icon, and
// for everyone Contact us; on a governance document list, Add document, Save,
// Cancel, the Write and Upload tabs (the chosen one underlined) and each
// document's Edit and Delete icons, which now also carry a name and sit
// beside the open and close button, not inside it; and on the Board inbox,
// the seat filter, now named, Awaiting reply, which says whether it is on,
// Send reply, Mark resolved and Delete. Every text field on these pages is
// 44 pixels tall as well (h-11): a seat's role and name, the new seat's,
// a document's title and date, and the date of an email logged in the inbox. jsdom draws no layout, so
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
/** Every field a person types in, inside an element: none hidden, each 44 pixels tall. */
function fieldsAreTall(root: ParentNode) {
  const fields = [...root.querySelectorAll('input')].filter((f) => f.type !== 'file' && f.type !== 'hidden')
  expect(fields.length).toBeGreaterThan(0)
  for (const field of fields) expect(classes(field), field.outerHTML.slice(0, 80)).toContain('h-11')
  return fields.length
}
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
    isTarget(screen.getByRole('link', { name: 'Contact us' }))
    // Each seat's role and name, and the new seat's two.
    expect(fieldsAreTall(document)).toBeGreaterThanOrEqual(SEATS.length + 2)
  })
})

describe('a governance document list an admin edits', () => {
  it('names each document\'s Edit and Delete icons and gives them, Add document, Save and Cancel 44 pixels', async () => {
    await drawn(<GovernanceDocuments category="minutes" title="Minutes" isAdmin />, '/governance/minutes')
    await screen.findByText('Fixture board meeting')
    const edit = screen.getByRole('button', { name: 'Edit Fixture board meeting' })
    isTarget(edit, true)
    isTarget(screen.getByRole('button', { name: 'Delete Fixture board meeting' }), true)
    // No button holds another: the open and close button is a sibling of the icons.
    expect(edit.parentElement!.closest('button')).toBeNull()
    expect(document.querySelectorAll('button button')).toHaveLength(0)
    const add = screen.getByRole('button', { name: /Add document/ })
    isTarget(add)
    await act(async () => {
      fireEvent.click(add)
    })
    for (const name of ['Save', 'Cancel']) isTarget(screen.getByRole('button', { name }))
    // Title, the document's date and, with governanceTidy on, the PDF address: three fields, each 44 pixels tall.
    expect(fieldsAreTall(document)).toBe(3)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Write', 'Upload & convert'])
    for (const tab of tabs) {
      isTarget(tab)
      expect(classes(tab)).toContain('data-[state=active]:underline')
    }
  })
})

describe('the Board inbox', () => {
  it('gives the seat filter, Mark resolved and Delete 44 pixels', async () => {
    await drawn(<BoardInboxPage />, '/board/inbox')
    await screen.findByText(TICKET.subject)
    isTarget(screen.getByRole('combobox', { name: 'Filter by seat' }))
    const awaiting = screen.getByRole('button', { name: /Awaiting reply/ })
    isTarget(awaiting)
    expect(awaiting.getAttribute('aria-pressed')).toBe('false')
    await act(async () => {
      fireEvent.click(awaiting)
    })
    expect(awaiting.getAttribute('aria-pressed')).toBe('true')
    expect(classes(awaiting)).toContain('underline')
    await act(async () => {
      fireEvent.click(awaiting)
    })
    await act(async () => {
      fireEvent.click(screen.getByText(TICKET.subject))
    })
    isTarget(await screen.findByRole('button', { name: /Mark resolved/ }))
    isTarget(screen.getByRole('button', { name: 'Delete this ticket' }))
    isTarget(screen.getByRole('button', { name: /Send reply/ }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Log an email' }))
    })
    expect(classes(screen.getByLabelText(/When was it sent/))).toContain('h-11')
  })
})
