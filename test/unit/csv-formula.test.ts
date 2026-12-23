// test/unit/csv-formula.test.ts
// Typed text never reaches a downloaded CSV as a formula.
import { describe, expect, it } from 'vitest'
import { defuseFormula } from '../../domain/csv/formula'
import { buildReportCsv } from '@/areas/workspace/reportCsv'
import type { ApiRatingReport } from '@/lib/api'

describe('CSV formulas', () => {
  it('puts an apostrophe before a value a spreadsheet would run, and leaves the rest', () => {
    for (const bad of ['=1+1', '+A1', '-2', '@SUM(A1)', '\tx']) expect(defuseFormula(bad)).toBe(`'${bad}`)
    for (const fine of ['Ann Example', 'U1200', '', 'A-team']) expect(defuseFormula(fine)).toBe(fine)
  })

  it('does so for a name and a section in the rating report', () => {
    const report = { tournament: { rounds: 0 }, sections: [{ name: '=Open', players: [{ pairingNum: 1, name: '=cmd', uscfId: null, preRating: null, score: 0, rounds: [] }] }] } as unknown as ApiRatingReport
    expect(buildReportCsv(report).split('\n')[1]).toBe("'=Open,1,'=cmd,,,0")
  })
})
