// test/unit/governance-years.test.ts
//
// The tidied governance pages' helpers (src/areas/governance/governanceYears.ts): the current bylaws, the amendments
// and the years that have no minutes, all read from the documents themselves. The documents here are made up.
import { describe, expect, it } from 'vitest'
import type { ApiGovernanceDocument } from '@/areas/governance/api'
import { missingYears, splitBylaws, yearOf, yearsWords } from '@/areas/governance/governanceYears'

const doc = (id: string, title: string, date: string | null, year: number | null = null): ApiGovernanceDocument => ({
  id, category: 'bylaws', title, filename: null, file_url: null, doc_date: date, year, created_at: '', content: null,
})

describe('yearOf', () => {
  it('prefers the year, then the date, then the title, and never guesses', () => {
    expect(yearOf({ title: 'x 1999', doc_date: '2001-09-01', year: 2005 })).toBe(2005)
    expect(yearOf({ title: 'x 1999', doc_date: '2001-09-01', year: null })).toBe(2001)
    expect(yearOf({ title: 'Minutes 1999', doc_date: null, year: null })).toBe(1999)
    expect(yearOf({ title: 'Minutes', doc_date: null, year: null })).toBeNull()
  })
})

describe('splitBylaws', () => {
  const docs = [
    doc('a', '2018 Amendments', '2018-09-01'),
    doc('b', 'By-Laws of a Sample Association (est. 2016)', '2016-09-01'),
    doc('c', '2016 Amendments', '2016-09-01'),
    doc('d', '2014 Amendments', '2014-09-01'),
  ]
  it('takes the document that is not an amendment as current and lists the amendments newest first', () => {
    const { current, history } = splitBylaws(docs, [])
    expect(current?.id).toBe('b')
    expect(history.map((d) => d.id)).toEqual(['a', 'c', 'd'])
  })
  it('adds the amendments category to the history', () => {
    const extra = { ...doc('e', 'Proposed change', '2020-09-01'), category: 'amendments' as const }
    expect(splitBylaws(docs, [extra]).history[0].id).toBe('e')
  })
  it('has no current bylaws when only amendments are posted', () => {
    expect(splitBylaws([docs[0]], []).current).toBeNull()
  })
})

describe('missingYears and yearsWords', () => {
  const minutes = (years: number[]) => years.map((y) => ({ title: `Minutes ${y}`, doc_date: `${y}-09-01`, year: null }))
  it('names only the years between the oldest and newest minutes', () => {
    expect(missingYears(minutes([2025, 2024, 2023, 2018, 2017]))).toEqual([2019, 2020, 2021, 2022])
    expect(missingYears(minutes([2024, 2023]))).toEqual([])
    expect(missingYears([])).toEqual([])
  })
  it('writes runs plainly', () => {
    expect(yearsWords([2019, 2020, 2021, 2022])).toBe('2019 to 2022')
    expect(yearsWords([2019, 2020])).toBe('2019 and 2020')
    expect(yearsWords([2019, 2021])).toBe('2019 and 2021')
    expect(yearsWords([2019, 2020, 2021, 2023])).toBe('2019 to 2021 and 2023')
    expect(yearsWords([2019, 2021, 2023])).toBe('2019, 2021 and 2023')
  })
})
