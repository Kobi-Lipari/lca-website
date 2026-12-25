// @vitest-environment jsdom
// test/unit/governance-document-form-names.test.tsx
// The add and edit card for minutes, treasurer's reports and bylaws names its Title and Document date boxes: each
// label points at its box, so a screen reader says "Title" and "Document date" and a press on the words puts the
// cursor in the box. The two labels once pointed at nothing. Two cards open on one page (Minutes holds meeting
// minutes and treasurer's reports) keep separate boxes. Every title is made up.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', () => ({
  getGovernanceDocuments: vi.fn(async () => []),
  adminCreateGovernanceDocument: vi.fn(),
  adminUpdateGovernanceDocument: vi.fn(),
  adminDeleteGovernanceDocument: vi.fn(),
}))
// The editor's library measures text through browser calls jsdom lacks, and is not what this file reads.
vi.mock('@/areas/governance/components/RichTextEditor', () => ({ RichTextEditor: () => null, default: () => null }))

const { GovernanceDocuments } = await import('@/areas/governance/components/GovernanceDocuments')

afterEach(() => cleanup())

describe('the documents card', () => {
  it('names its Title and Document date boxes', async () => {
    render(<MemoryRouter><GovernanceDocuments category="minutes" title="Meeting minutes" isAdmin /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /Add document/ }))
    const title = screen.getByLabelText('Title') as HTMLInputElement
    expect(title.tagName).toBe('INPUT')
    const date = screen.getByLabelText('Document date') as HTMLInputElement
    expect(date.getAttribute('type')).toBe('date')
    fireEvent.change(title, { target: { value: 'Sample board meeting' } })
    expect(title.value).toBe('Sample board meeting')
  })

  it('keeps two cards on one page apart', async () => {
    render(
      <MemoryRouter>
        <section aria-label="minutes"><GovernanceDocuments category="minutes" title="Meeting minutes" isAdmin /></section>
        <section aria-label="reports"><GovernanceDocuments category="treasurer" title="Treasurer's reports" isAdmin /></section>
      </MemoryRouter>,
    )
    for (const name of ['minutes', 'reports']) fireEvent.click(await within(screen.getByRole('region', { name })).findByRole('button', { name: /Add document/ }))
    const boxes = screen.getAllByLabelText('Title')
    expect(boxes).toHaveLength(2)
    expect(new Set(boxes.map((b) => b.id)).size).toBe(2)
    expect(within(screen.getByRole('region', { name: 'reports' })).getByLabelText('Document date')).toBe(screen.getAllByLabelText('Document date')[1])
  })
})
