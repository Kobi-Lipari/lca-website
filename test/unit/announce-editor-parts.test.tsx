// @vitest-environment jsdom
//
// WS16 part 3, change F: what change F hands the clubs stream's change G
// for asking LCA to announce an event, drawn alone with no page around it.
// - RequestStatusLine: each state in its words, a weekday on every date,
//   drawn as text in a status region.
// - AnnouncementDraftEditor: its named controls, the subject's count, the
//   link rule shared with the Newsletter page, the words editor loaded
//   only when drawn, targets of 44 pixels, and no import from src/areas.
// Every word and date here is made up.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AnnouncementDraftEditor, DRAFT_LABELS, RequestStatusLine } from '@/components/announce'
import { SUBJECT_MAX } from '@domain/mail/letter'
import { keepableAddress as pageRule } from '@/areas/admin/newsletter/letterRules'
import { keepableAddress } from '@domain/mail/letterLink'

const ROOT = join(__dirname, '../..')
const FOLDER = 'src/components/announce'
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

const saved = {
  rangeRects: Range.prototype.getClientRects,
  rangeBox: Range.prototype.getBoundingClientRect,
  elementFromPoint: document.elementFromPoint,
}
beforeAll(() => {
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})
afterAll(() => {
  Range.prototype.getClientRects = saved.rangeRects
  Range.prototype.getBoundingClientRect = saved.rangeBox
  document.elementFromPoint = saved.elementFromPoint
})
afterEach(cleanup)

describe('RequestStatusLine', () => {
  it('draws each state in its words, each date with its weekday, as text in a status region', () => {
    const { rerender } = render(<RequestStatusLine state="asked" askedAt="2027-01-09 18:00:00" />)
    expect(screen.getByRole('status').textContent).toBe('Asked on Sat, Jan 9, 2027')
    rerender(<RequestStatusLine state="being_written" />)
    expect(screen.getByRole('status').textContent).toBe('Being written')
    rerender(<RequestStatusLine state="being_sent" sentAt="2027-01-09 18:00:00" sentCount={null} />)
    expect(screen.getByRole('status').textContent).toBe('Being sent')
    rerender(<RequestStatusLine state="sent" sentCount={412} sentAt="2027-01-10 01:00:00" />)
    expect(screen.getByRole('status').textContent).toBe('Sent to 412 people on Sat, Jan 9, 2027')
    rerender(<RequestStatusLine state="sent" sentCount={1} sentAt="2027-01-09 18:00:00" />)
    expect(screen.getByRole('status').textContent).toBe('Sent to 1 person on Sat, Jan 9, 2027')
  })

  it('never says "Sent to 0 people": a send that reached no one says so in words', () => {
    render(<RequestStatusLine state="sent" sentCount={0} sentAt="2027-01-09 18:00:00" />)
    expect(screen.getByRole('status').textContent).toBe('This announcement went to no one. LCA will look into it.')
  })

  it('draws a closed reason as text, markup and all, and nothing for no request', () => {
    const { rerender } = render(<RequestStatusLine state="none" closedReason="<b>LCA cannot announce this event.</b>" />)
    expect(screen.getByRole('status').textContent).toBe('<b>LCA cannot announce this event.</b>')
    expect(screen.getByRole('status').querySelector('b')).toBeNull()
    rerender(<RequestStatusLine state="none" />)
    expect(screen.getByRole('status').textContent).toBe('')
  })
})

function Holder({ start = { subject: 'Sample Winter Open', bodyHtml: '<h2>The details</h2><p></p>' }, disabled = false }) {
  const [draft, setDraft] = useState(start)
  return (
    <>
      <AnnouncementDraftEditor subject={draft.subject} bodyHtml={draft.bodyHtml} onChange={setDraft} disabled={disabled} />
      <output data-testid="saved">{JSON.stringify(draft)}</output>
    </>
  )
}

describe('AnnouncementDraftEditor', () => {
  it('names its subject and counts its characters against SUBJECT_MAX, which it holds to', async () => {
    render(<Holder />)
    const subject = screen.getByRole('textbox', { name: 'Subject' })
    expect(subject.getAttribute('maxlength')).toBe(String(SUBJECT_MAX))
    expect(screen.getByText(`18 of ${SUBJECT_MAX}`)).toBeTruthy()
    fireEvent.change(subject, { target: { value: 'Sample Spring Open' } })
    expect(screen.getByText(`18 of ${SUBJECT_MAX}`)).toBeTruthy()
    fireEvent.change(subject, { target: { value: 'Sample' } })
    expect(screen.getByText(`6 of ${SUBJECT_MAX}`)).toBeTruthy()
    expect(subject.getAttribute('aria-describedby')).toBe(screen.getByText(`6 of ${SUBJECT_MAX}`).id)
    expect(JSON.parse(screen.getByTestId('saved').textContent ?? '{}').subject).toBe('Sample')
    await screen.findByRole('toolbar')
  })

  it('loads the words editor and names its five tools and its words', async () => {
    render(<Holder />)
    const toolbar = await screen.findByRole('toolbar', { name: 'Text style' })
    for (const name of ['Heading', 'Bold', 'Italic', 'Link', 'List']) {
      const tool = screen.getByRole('button', { name })
      expect(toolbar.contains(tool), name).toBe(true)
      expect(tool.getAttribute('aria-pressed'), name).not.toBeNull()
      // 44 pixels both ways: h-11 and min-w-11.
      expect(tool.className, name).toMatch(/\bh-11\b/)
      expect(tool.className, name).toMatch(/\bmin-w-11\b/)
    }
    expect(screen.getByRole('textbox', { name: 'The announcement' })).toBeTruthy()
  })

  it('refuses a link address the email cannot keep, once, in the page\'s own words, and takes an https one', async () => {
    render(<Holder />)
    await screen.findByRole('toolbar')
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    const address = await screen.findByRole('textbox', { name: 'Link address' })
    fireEvent.change(address, { target: { value: 'javascript:alert(1)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add the link' }))
    const alerts = screen.getAllByRole('alert')
    expect(alerts).toHaveLength(1)
    expect(alerts[0].textContent).toBe(DRAFT_LABELS.badLink)
    expect(address.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(address, { target: { value: 'https://example.org/sample' } })
    expect(screen.queryByRole('alert')).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add the link' }))
    })
    await waitFor(() => expect(screen.getByTestId('saved').textContent).toContain('https://example.org/sample'))
  })

  it('shows words given after it was drawn, a late load or a save\'s cleaned words, without counting them as a change', async () => {
    const changes: Array<{ subject: string; bodyHtml: string }> = []
    const onChange = (draft: { subject: string; bodyHtml: string }) => changes.push(draft)
    const { rerender } = render(<AnnouncementDraftEditor subject="Sample Winter Open" bodyHtml="<h2>The details</h2><p>First words</p>" onChange={onChange} />)
    const words = await screen.findByRole('textbox', { name: 'The announcement' })
    expect(words.textContent).toContain('First words')
    rerender(<AnnouncementDraftEditor subject="Sample Winter Open" bodyHtml="<h2>The details</h2><p>Words the server cleaned</p>" onChange={onChange} />)
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'The announcement' }).textContent).toContain('Words the server cleaned'))
    expect(screen.getByRole('textbox', { name: 'The announcement' }).textContent).not.toContain('First words')
    expect(JSON.stringify(changes)).toBe('[]')
  })

  it('shuts every control while disabled', async () => {
    render(<Holder disabled />)
    await screen.findByRole('toolbar')
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).disabled).toBe(true)
    for (const name of ['Heading', 'Bold', 'Italic', 'Link', 'List']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled, name).toBe(true)
  })
})

describe('the parts\' files', () => {
  const files = readdirSync(join(ROOT, FOLDER)).map((name) => `${FOLDER}/${name}`)

  it('import nothing from src/areas, so any area may import them without a lint warning', () => {
    expect(files.length).toBeGreaterThanOrEqual(4)
    for (const file of files) expect(read(file), file).not.toMatch(/from '(?:@\/areas|\.\.\/\.\.\/areas|\.\.\/areas)/)
  })

  it('load Tiptap only in the words editor, which the draft editor loads with React.lazy', () => {
    for (const file of files.filter((f) => !f.endsWith('DraftWords.tsx'))) expect(read(file), file).not.toContain('@tiptap')
    expect(read(`${FOLDER}/DraftWords.tsx`)).toContain("from '@tiptap/react'")
    expect(read(`${FOLDER}/AnnouncementDraftEditor.tsx`)).toContain("const DraftWords = lazy(() => import('./DraftWords'))")
  })

  it('read the prompts and the link rule from domain/mail, the same the Newsletter page reads, never a second copy', () => {
    const words = read(`${FOLDER}/DraftWords.tsx`)
    expect(words).toContain("import { PART_PROMPTS } from '@domain/mail/letter'")
    expect(words).toContain("import { keepableAddress } from '@domain/mail/letterLink'")
    expect(pageRule).toBe(keepableAddress)
    expect(read('src/areas/admin/newsletter/letterRules.ts')).toContain("export { keepableAddress } from '../../../../domain/mail/letterLink'")
  })

  it('hold no em or en dash', () => {
    for (const file of files) expect(read(file), file).not.toMatch(/[\u2013\u2014]/)
  })
})
