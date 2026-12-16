// @vitest-environment jsdom
//
// test/unit/newsletter-state.test.tsx
//
// Where the newsletter stands, plain to see (src/areas/admin/newsletter/stateLine.ts, LetterState.tsx and
// NewsletterCard.tsx): the one line for the open letter, its weekday and Central time when it is scheduled, a draft, no
// letter, and a held letter's reason; and My LCA's card with that line, the link to the page and the saved templates by
// name with the weekday each last changed, whose Open opens the page with the chooser open. Only reads; every answer
// is made up and fetch is a stand-in.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }) } },
}))

const { DRAFT_NOT_SCHEDULED, NO_LETTER, changedWords, letterStateLines } = await import('@/areas/admin/newsletter/stateLine')
const { NewsletterCard } = await import('@/areas/admin/newsletter/NewsletterCard')

// Tuesday, December 8, 2026 at 7:00 PM Central is 01:00 UTC on Wednesday, December 9.
const SEND_AT = '2026-12-09 01:00:00'

describe('the open letter\'s line', () => {
  it('says when a scheduled letter goes, with its weekday, in Central time', () => {
    const read = { state: 'draft' as const, later: { status: 'scheduled' as const, schedule: { sendAt: SEND_AT }, heldReason: null } }
    expect(letterStateLines(read)).toEqual({ line: 'Scheduled to send Tuesday, December 8 at 7:00 PM', held: null })
  })

  it('says a draft with no time is a draft, and no letter when none is open', () => {
    expect(letterStateLines({ state: 'draft', later: { status: 'draft', schedule: null, heldReason: null } })).toEqual({ line: DRAFT_NOT_SCHEDULED, held: null })
    expect(letterStateLines({ state: 'draft' })).toEqual({ line: 'Draft, not scheduled', held: null })
    expect(letterStateLines({ state: 'none', later: null })).toEqual({ line: NO_LETTER, held: null })
    expect(letterStateLines(null)).toEqual({ line: 'No letter started', held: null })
  })

  it('says why a held letter was held, and when it was to go', () => {
    const reason = 'The words are the same as the last newsletter.'
    expect(letterStateLines({ state: 'draft', later: { status: 'not_sent_yet', schedule: { sendAt: SEND_AT }, heldReason: reason } })).toEqual({
      line: 'Not sent yet: it was scheduled to send Tuesday, December 8 at 7:00 PM',
      held: `Held: ${reason}`,
    })
    expect(letterStateLines({ state: 'draft', later: { status: 'draft', schedule: { sendAt: SEND_AT }, heldReason: reason } })).toEqual({
      line: DRAFT_NOT_SCHEDULED,
      held: `Held, so it did not go on Tuesday, December 8 at 7:00 PM: ${reason}`,
    })
    expect(letterStateLines({ state: 'draft', later: { status: 'draft', schedule: null, heldReason: reason } })).toEqual({ line: DRAFT_NOT_SCHEDULED, held: `Held: ${reason}` })
  })

  it('writes a template\'s last change with its weekday, and no dash anywhere', () => {
    expect(changedWords('2026-12-01 15:00:00')).toBe('Changed Tue, Dec 1, 2026')
    const all = [DRAFT_NOT_SCHEDULED, NO_LETTER, letterStateLines({ state: 'draft', later: { status: 'scheduled', schedule: { sendAt: SEND_AT }, heldReason: null } }).line].join(' ')
    expect(all).not.toMatch(/[\u2013\u2014]/)
  })
})

describe('the newsletter card on My LCA', () => {
  const answers: Record<string, unknown> = {}
  beforeEach(() => {
    answers['/api/admin/mail/newsletter/issue'] = {
      issue: null,
      state: 'draft',
      lastSavedBy: null,
      lastSavedAt: null,
      later: { status: 'scheduled', schedule: { sendAt: SEND_AT, scheduledBy: 'Player One', scheduledAt: '2026-12-04 15:00:00' }, heldReason: null, choice: null, sameAsLastSent: false, sameAsStarted: false, sentInLast12Hours: false, lastSentAt: null },
    }
    answers['/api/admin/mail/newsletter/templates'] = {
      templates: [
        { id: 'template-sample-1', name: 'Sample monthly letter', savedAt: '2026-12-01 15:00:00', by: 'Player One', version: 1 },
        { id: 'template-sample-2', name: 'Example event roundup', savedAt: '2026-11-24 15:00:00', by: null, version: 2 },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = url.split('?')[0]
      return path in answers ? new Response(JSON.stringify(answers[path]), { status: 200 }) : new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
    }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  function Where() {
    const at = useLocation()
    return <output data-testid="where">{at.pathname + at.search}</output>
  }
  const drawn = () =>
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<NewsletterCard />} />
          <Route path="/admin/newsletter" element={<p>The Newsletter page</p>} />
        </Routes>
        <Where />
      </MemoryRouter>,
    )

  it('shows the open letter\'s line, the link to the page and the saved templates with their weekday dates', async () => {
    drawn()
    const card = screen.getByRole('region', { name: 'Newsletter' })
    expect(await within(card).findByText('Scheduled to send Tuesday, December 8 at 7:00 PM')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'Open the Newsletter page' }).getAttribute('href')).toBe('/admin/newsletter')
    const list = await within(card).findByRole('region', { name: 'Saved templates' })
    expect(within(list).getByText('Sample monthly letter')).toBeTruthy()
    expect(within(list).getByText('Changed Tue, Dec 1, 2026')).toBeTruthy()
    expect(within(list).getByText('Changed Tue, Nov 24, 2026')).toBeTruthy()
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Sample monthly letter', 'Open Example event roundup'])
  })

  it('opens the page with the template chooser asked for on Open', async () => {
    drawn()
    fireEvent.click(await screen.findByRole('button', { name: 'Open Example event roundup' }))
    expect(screen.getByTestId('where').textContent).toBe('/admin/newsletter?templates=open')
  })

  it('says so in words when no template is saved, and when they could not be read', async () => {
    answers['/api/admin/mail/newsletter/templates'] = { templates: [] }
    drawn()
    expect(await screen.findByText('No templates saved yet.')).toBeTruthy()
    cleanup()
    delete answers['/api/admin/mail/newsletter/templates']
    drawn()
    expect(await screen.findByText('The saved templates could not be read.')).toBeTruthy()
  })

  it('leaves the line out when the letter could not be read, and keeps the link', async () => {
    delete answers['/api/admin/mail/newsletter/issue']
    drawn()
    await screen.findByRole('region', { name: 'Saved templates' })
    expect(document.querySelector('[data-slot="letter-state"]')).toBeNull()
    expect(screen.getByRole('link', { name: 'Open the Newsletter page' })).toBeTruthy()
  })
})
