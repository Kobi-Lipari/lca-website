// test/unit/records.test.ts
//
// The association's records as one collection (domain/governance/records.ts): what kind each document is, the year it is
// filed under, the bylaws in force, the address each is read at and how the years are laid out. Every record here is made up.
import { describe, expect, it } from 'vitest'
import { currentBylaws, recordKind, recordPath, yearOf, yearRows, type RecordDoc } from '../../domain/governance/records'

const doc = (id: string, category: string, title: string, doc_date: string | null = null, year: number | null = null): RecordDoc => ({ id, category, title, doc_date, year })

describe('the kinds', () => {
  it('reads an amendment filed under the bylaws by its title, and no kind for a category the site does not show', () => {
    expect(recordKind(doc('a', 'bylaws', '2018 Amendments'))).toBe('amendments')
    expect(recordKind(doc('a', 'amendments', 'A change'))).toBe('amendments')
    expect(recordKind(doc('a', 'bylaws', 'Made-up bylaws'))).toBe('bylaws')
    expect(recordKind(doc('a', 'minutes', 'Amendment talk'))).toBe('minutes')
    expect(recordKind(doc('a', 'other', 'A thing'))).toBeNull()
  })

  it('takes the newest bylaws that are no amendment as the ones in force, read at the Bylaws page', () => {
    const docs = [doc('old', 'bylaws', 'Bylaws', '2001-01-01'), doc('new', 'bylaws', 'Bylaws', '2016-01-01'), doc('am', 'bylaws', '2018 Amendments', '2018-01-01')]
    expect(currentBylaws(docs)?.id).toBe('new')
    expect(docs.map((d) => recordPath(d, currentBylaws(docs)))).toEqual(['/about/records/old', '/about/bylaws', '/about/records/am'])
    expect(currentBylaws([])).toBeNull()
  })
})

describe('year by year', () => {
  it('reads a year from the year, the date, then the title', () => {
    expect(yearOf(doc('a', 'minutes', 'Minutes 2012', '2013-01-01', 2014))).toBe(2014)
    expect(yearOf(doc('a', 'minutes', 'Minutes 2012', '2013-01-01'))).toBe(2013)
    expect(yearOf(doc('a', 'minutes', 'Minutes 2012'))).toBe(2012)
    expect(yearOf(doc('a', 'minutes', 'Minutes'))).toBeNull()
  })

  it('lists the newest first, says which years between have none, orders a year by kind and puts the undated last', () => {
    const rows = yearRows([
      doc('a18', 'bylaws', '2018 Amendments', '2018-09-01'), doc('m18', 'minutes', 'Minutes', '2018-09-01'), doc('t18', 'treasurer', 'Report', '2018-09-01'),
      doc('m23', 'minutes', 'Minutes', '2023-09-03'), doc('m16', 'minutes', 'Minutes', '2016-09-01'), doc('x', 'minutes', 'Minutes'),
    ])
    expect(rows.map((r) => (r.type === 'gap' ? `${r.from}-${r.to}` : `${r.year}: ${r.docs.map((d) => d.id).join(' ')}`))).toEqual([
      '2023: m23', '2019-2022', '2018: m18 t18 a18', '2017-2017', '2016: m16', 'null: x',
    ])
  })
})
