// @vitest-environment jsdom
//
// The Records page, one record's page and the bylaws on the same reading view (recordsPage), with made-up records: the
// years with their gap, the kinds by the address's part, the search, one record with its parts and its neighbors, the
// old Minutes address, the editor's part, and what each page says when the records do not come.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiGovernanceDocument } from '@/lib/api'

const held = vi.hoisted(() => ({ docs: [] as unknown[], fail: false, role: 'member' as string, asked: 0 }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getGovernanceDocuments: async (category?: string) => {
    held.asked += 1
    if (held.fail) throw new Error('made-up failure')
    return (held.docs as ApiGovernanceDocument[]).filter((d) => !category || d.category === category)
  },
}))
vi.mock('@/contexts/auth-context', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/contexts/auth-context')>()), useAuth: () => ({ role: held.role, seats: [], user: null }) }))

const { RecordPage, RecordsPage } = await import('@/pages/RecordsPage')
const { BylawsPage } = await import('@/pages/BylawsPage')
const { forgetRecords } = await import('@/areas/governance/useRecords')
const { MinutesPage } = await import('@/pages/MinutesPage')

const doc = (id: string, category: string, title: string, doc_date: string | null, content: string | null = '<p>Made-up words.</p>', file_url: string | null = null) =>
  ({ id, category, title, filename: null, file_url, doc_date, year: null, created_at: '2026-01-01 00:00:00', content })
const ARTICLES = '<h2>Article I: Name</h2><p>1. A made-up name.</p><p>Article II: Members</p><p>1. Anyone.</p><p>Article III: Votes</p><p>1. One each.</p>'
const RECORDS = [
  doc('m23', 'minutes', 'Made-up minutes 2023', '2023-09-03', '<p>September 3, 2023</p><p>The made-up rotation was adopted.</p>'),
  doc('t23', 'treasurer', "Made-up treasurer's report 2023", '2023-09-03', '<p>Beginning: $1.00</p><p>In: $2.00</p><p>Ending: $3.00</p>'),
  doc('m18', 'minutes', 'Made-up minutes 2018', '2018-09-01'),
  doc('a18', 'bylaws', '2018 Amendments', '2018-09-01', '<ul><li><p>The made-up dues are set.</p></li></ul>'),
  doc('law', 'bylaws', 'Bylaws of a made-up association', '2016-09-01', ARTICLES, 'https://example.org/bylaws.pdf'),
]

function Here() {
  const { pathname, hash } = useLocation()
  return <output data-testid="here">{pathname}{hash}</output>
}
function draw(at: string) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Here />
      <Routes>
        <Route path="/about/records" element={<RecordsPage />} />
        <Route path="/about/records/:id" element={<RecordPage />} />
        <Route path="/about/bylaws" element={<BylawsPage />} />
        <Route path="/about/minutes" element={<MinutesPage />} />
      </Routes>
    </MemoryRouter>,
  )
}
const here = () => screen.getByTestId('here').textContent
const list = () => screen.getByRole('region', { name: 'Year by year' })
const hrefs = (el: HTMLElement) => within(el).queryAllByRole('link').map((a) => a.getAttribute('href'))

beforeEach(() => { Object.assign(held, { docs: RECORDS, fail: false, role: 'member', asked: 0 }); forgetRecords() })
afterEach(cleanup)

describe('the Records page', () => {
  it('lists the years newest first with each record, says which years have none, and stands what is in force above them', async () => {
    draw('/about/records')
    await screen.findByRole('heading', { name: '2023', level: 3 })
    expect(within(list()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['2023', '2018'])
    expect(hrefs(list())).toEqual(['/about/records/m23', '/about/records/t23', '/about/records/m18', '/about/records/a18'])
    expect(within(list()).getByText('2019 to 2022').parentElement!.textContent).toContain('Not posted here')
    expect(hrefs(screen.getByRole('region', { name: 'In force today' }))).toEqual(['/about/bylaws', '/about/bylaws#tournament-rules'])
    expect(held.asked, 'one read of the records').toBe(1)
    expect(screen.queryByText('Manage the records')).toBeNull()
  })

  it('shows one kind by the button or by the address, which keeps it', async () => {
    draw('/about/records')
    const button = await screen.findByRole('button', { name: 'Treasurer 1' })
    act(() => fireEvent.click(button))
    expect(here()).toBe('/about/records#treasurer')
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(hrefs(list())).toEqual(['/about/records/t23'])
    cleanup()
    draw('/about/records#amendments')
    await waitFor(() => expect(hrefs(list())).toEqual(['/about/records/a18']))
  })

  it('searches every kind at once, and marks the words', async () => {
    draw('/about/records')
    await screen.findByRole('heading', { name: '2023', level: 3 })
    fireEvent.change(screen.getByLabelText('Search all records'), { target: { value: 'made-up rotation' } })
    expect(screen.getByText('1 record has those words.')).toBeTruthy()
    const row = screen.getByRole('link', { name: 'Made-up minutes 2023' }).closest('li')!
    expect([...row.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['made-up', 'rotation'])
    fireEvent.change(screen.getByLabelText('Search all records'), { target: { value: 'one each' } })
    expect(screen.getByRole('link', { name: 'Bylaws of a made-up association' }).getAttribute('href')).toBe('/about/bylaws')
  })

  it('is where the old Minutes address leads, with the part it named', async () => {
    draw('/about/minutes#treasurer')
    await waitFor(() => expect(here()).toBe('/about/records#treasurer'))
  })

  it('gives those who manage the records every list to add to and edit', async () => {
    held.role = 'lca_admin'
    draw('/about/records')
    const manage = await screen.findByRole('region', { name: 'Manage the records' })
    for (const title of ['Meeting minutes', "Treasurer's reports", 'Bylaws and amendments', 'Proposed amendments', 'Rules and policy documents']) await within(manage).findByRole('heading', { name: title, hidden: true })
    expect(await within(manage).findByRole('button', { name: 'Edit Made-up minutes 2023' })).toBeTruthy()
    expect(within(manage).getAllByRole('button', { name: 'Add document' })).toHaveLength(5)
  })

  it('says so when the records do not come, and Try again asks again', async () => {
    held.fail = true
    draw('/about/records')
    const notice = await screen.findByRole('alert')
    expect(notice.textContent).toContain('could not be loaded')
    held.fail = false
    fireEvent.click(within(notice).getByRole('button', { name: 'Try again' }))
    await screen.findByRole('heading', { name: '2023', level: 3 })
  })
})

describe('one record', () => {
  it('has its title as the one h1, the day its words give, its words, and the years beside it', async () => {
    draw('/about/records/m23')
    await screen.findByText('The made-up rotation was adopted.')
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Made-up minutes 2023'])
    expect(document.title).toContain('Made-up minutes 2023')
    expect(hrefs(screen.getByRole('navigation', { name: 'Other records: Minutes' }))).toEqual(['/about/records/m18'])
    expect(screen.getByRole('button', { name: 'Print' })).toBeTruthy()
    expect(screen.queryByText(/Edit in Manage/)).toBeNull()
  })

  it('draws a treasurer\'s report as a table with its figures', async () => {
    draw('/about/records/t23')
    await waitFor(() => expect(screen.getAllByRole('row').map((r) => r.textContent)).toEqual(['Beginning:$1.00', 'In:$2.00', 'Ending:$3.00']))
  })

  it('sends the bylaws in force to their own page, and says so for an id that is no record', async () => {
    draw('/about/records/law')
    await waitFor(() => expect(here()).toBe('/about/bylaws'))
    cleanup()
    draw('/about/records/nothing')
    await screen.findByText(/No record is posted at this address/)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Record not found')
  })
})

describe('the bylaws', () => {
  it('has every article as a heading in the contents, the rules, a download and the amendments', async () => {
    draw('/about/bylaws')
    await screen.findByRole('heading', { name: 'Article II: Members', level: 3 })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bylaws and rules')
    expect(screen.getByRole('heading', { name: 'Tournament rules', level: 2 }).closest('#tournament-rules')).not.toBeNull()
    expect(hrefs(screen.getByRole('navigation', { name: 'In this record' }))).toEqual(['#article-i', '#article-ii', '#article-iii', '#tournament-rules', '#amendments'])
    // The About pages' row of tabs, on this page as on the others, with this page's own tab marked.
    expect(within(screen.getByRole('navigation', { name: 'About' })).getByRole('link', { name: 'Bylaws and rules' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: /Download the bylaws/ }).getAttribute('href')).toBe('https://example.org/bylaws.pdf')
    expect(screen.getByRole('link', { name: '2018 Amendments' }).getAttribute('href')).toBe('/about/records/a18')
  })

  it('still has the tournament rules when the records do not come', async () => {
    held.fail = true
    draw('/about/bylaws')
    await screen.findByRole('alert')
    expect(screen.getByRole('heading', { name: 'Tournament rules' })).toBeTruthy()
  })
})
