import { describe, expect, it } from 'vitest'
import type { ApiGovernanceDocument } from '@/lib/api'
import { countWords, markParts, plainText, searchDocuments, yearCounts } from '@/areas/governance/search'
import { latestStamp, lastUpdatedWords } from '@/areas/governance/lastUpdated'

const doc = (id: string, category: ApiGovernanceDocument['category'], title: string, content: string | null, year: number, created = '2026-09-07 12:00:00'): ApiGovernanceDocument => ({
  id, category, title, filename: null, file_url: null, doc_date: `${year}-03-01`, year, created_at: created, content,
})
const DOCS = [
  doc('m1', 'minutes', 'March meeting', '<p>The board opened the meeting at 7:00 PM.</p><p>The treasurer reported the budget.</p>', 2026),
  doc('m2', 'minutes', 'Old meeting', '<p>A budget was approved.</p>', 2025),
  doc('b1', 'bylaws', 'Bylaws', '<h2>Article 1</h2><p>The budget is set each year.</p>', 2026),
  doc('t1', 'treasurer', 'Report', '<p>budget</p>', 2026),
]

describe('plainText', () => {
  it('drops tags and entities', () => expect(plainText('<p>a &amp; b</p><p>c</p>')).toBe('a & b. c.'))
})

describe('searchDocuments', () => {
  it('finds the matching sentence in each kind and counts them', () => {
    const r = searchDocuments(DOCS, 'budget')
    expect(r.counts).toEqual({ minutes: 2, bylaws: 1, rules: 0 })
    expect(r.rows.find((x) => x.id === 'm1')!.sentence).toBe('The treasurer reported the budget.')
    expect(countWords(r.counts)).toBe('3 matches: 2 in minutes, 1 in bylaws, 0 in rules')
  })
  it('filters by year and leaves out treasurer reports', () => {
    expect(searchDocuments(DOCS, 'budget', 2025).rows.map((x) => x.id)).toEqual(['m2'])
    expect(searchDocuments(DOCS, '').rows.map((x) => x.id)).not.toContain('t1')
  })
  it('counts years with their documents', () => {
    expect(yearCounts(DOCS, 'budget')).toEqual([{ year: 2026, count: 2 }, { year: 2025, count: 1 }])
  })
  it('matches every word, in any case', () => {
    expect(searchDocuments(DOCS, 'BUDGET approved').rows.map((x) => x.id)).toEqual(['m2'])
    expect(searchDocuments(DOCS, 'nothing here').rows).toEqual([])
  })
})

describe('markParts', () => {
  it('marks each matching word', () => {
    expect(markParts('The Budget passed', ['budget'])).toEqual([{ text: 'The ', hit: false }, { text: 'Budget', hit: true }, { text: ' passed', hit: false }])
  })
  it('is safe with characters a pattern would read', () => {
    expect(markParts('a (b) c', ['(b)']).some((p) => p.hit)).toBe(true)
  })
})

describe('Last updated', () => {
  it('takes the newest stamp, in either stored form', () => {
    expect(latestStamp(['2026-01-02 10:00:00', '2026-03-04', null, '2026-02-01T00:00:00Z'])).toBe('2026-03-04')
    expect(latestStamp([null, undefined])).toBeNull()
  })
  it('says it in words, with the weekday', () => {
    expect(lastUpdatedWords('2026-03-04')).toBe('Last updated Wed, Mar 4, 2026')
    expect(lastUpdatedWords(null)).toBe('Last updated: not yet recorded')
  })
})
