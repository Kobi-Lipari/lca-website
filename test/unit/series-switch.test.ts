// gpSeries, the switch for the Grand Prix standings, has a server half, since the functions cannot read the site's
// switches. The two are set together, and both are off until the owner turns the series on.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { SERIES_ON } from '../../functions/utils/series/switch'

describe('gpSeries and SERIES_ON', () => {
  it('are the same value', () => { expect(SERIES_ON).toBe(FEATURES.gpSeries) })
  it('are written as literals in their files', () => {
    const features = readFileSync(resolve(__dirname, '../../src/lib/features.ts'), 'utf8')
    const server = readFileSync(resolve(__dirname, '../../functions/utils/series/switch.ts'), 'utf8')
    expect(/^\s*gpSeries:\s*(true|false),/m.exec(features)?.[1]).toBe(String(SERIES_ON))
    expect(/^export const SERIES_ON = (true|false)$/m.exec(server)?.[1]).toBe(String(SERIES_ON))
  })
  it('are off', () => { expect(FEATURES.gpSeries).toBe(false) })
})

describe('readSeriesList', () => {
  it('keeps well-formed series and drops the rest', async () => {
    const { readSeriesList } = await import('../../functions/utils/series/standings')
    const list = readSeriesList(JSON.stringify([
      { id: 1, name: 'A', season: '2026-27', scoring: { bestOf: 3 }, events: ['t1', 't1', '', 7, 't2'] },
      { id: 'x', name: 'B', season: 's' },
      null,
      { id: 2, name: 'C', season: 's' },
    ]))
    expect(list.map((s) => [s.id, s.events])).toEqual([[1, ['t1', 't2']], [2, []]])
    expect(readSeriesList('not json')).toEqual([])
    expect(readSeriesList('{"id":1}')).toEqual([])
    expect(readSeriesList(null)).toEqual([])
  })
})
