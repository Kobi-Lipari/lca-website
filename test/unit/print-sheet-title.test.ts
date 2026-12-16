// The large title of a printed sheet and the order line under it (WS07).
import { describe, expect, it } from 'vitest'
import { orderLine, sheetTitle } from '@/areas/live/components/printSheetTitle'

describe('sheetTitle', () => {
  it('names the round and the section on a pairings sheet', () => {
    expect(sheetTitle({ kind: 'pairings', section: 'Open', round: 3 })).toBe('Pairings · Round 3 · Open')
  })

  it('says after which round a standings sheet stands, and Final once the event is over', () => {
    expect(sheetTitle({ kind: 'standings', section: 'U1800', round: 2 })).toBe('Standings · after Round 2 · U1800')
    expect(sheetTitle({ kind: 'wallChart', section: 'U1800', round: 4, final: true })).toBe('Wall chart · Final · U1800')
  })

  it('writes the order as a small line', () => {
    expect(orderLine('alphabetical')).toBe('Alphabetical by player')
    expect(orderLine('board')).toBe('By board')
  })

  it('never writes an em or en dash', () => {
    const all = [sheetTitle({ kind: 'pairings', section: 'Open', round: 1 }), sheetTitle({ kind: 'standings', section: 'Open', round: 1 }), orderLine('board'), orderLine('alphabetical')]
    for (const text of all) expect(text).not.toMatch(/[–—]/)
  })
})
