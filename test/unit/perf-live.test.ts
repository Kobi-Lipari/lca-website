// test/unit/perf-live.test.ts
// The pure parts of scripts/perf-live.ts, the live pairings page's lab check: the address guard, the options,
// and the seeded event's SQL. Nothing here starts a browser or a server.
import { describe, expect, it } from 'vitest'
import { EVENT_ID, LOAD_LIMIT_MS, PLAYERS, SECTIONS, cleanupSql, isLocalAddress, parseOptions, publishSql, roundGamesSql, seedSql, verdict } from '../../scripts/perf-live'

describe('the address guard', () => {
  it('takes this computer\'s addresses only', () => {
    expect(isLocalAddress('http://127.0.0.1:8811')).toBe(true)
    expect(isLocalAddress('http://localhost:8811/')).toBe(true)
    for (const other of ['https://louisianachess.org', 'http://192.168.1.4:8811', 'http://127.0.0.1.example.org', 'not a url', '']) {
      expect(isLocalAddress(other), other).toBe(false)
    }
  })

  it('refuses another host and a folder outside .wrangler', () => {
    expect(() => parseOptions(['--url', 'https://lca-website.pages.dev'])).toThrow(/refused/)
    expect(() => parseOptions(['--persist', '../elsewhere'])).toThrow(/inside .wrangler/)
    expect(() => parseOptions(['--persist', '/tmp/db'])).toThrow(/inside .wrangler/)
    expect(() => parseOptions(['--bogus'])).toThrow(/Unknown option/)
  })

  it('defaults to the live pages\' own server and database, and keeps nothing', () => {
    expect(parseOptions([])).toEqual({ url: 'http://127.0.0.1:8811', persist: '.wrangler/a11y/live', keep: false })
    expect(parseOptions(['--keep', '--url', 'http://localhost:9000/']).url).toBe('http://localhost:9000')
  })
})

describe('the seeded event', () => {
  it('has 100 players in 5 sections and 50 games a round, each player once', () => {
    expect([PLAYERS, SECTIONS]).toEqual([100, 5])
    for (const round of [1, 2]) {
      const sql = roundGamesSql(round)
      expect(sql.match(/'perf-live-g\d+-\d+-\d+'/g)).toHaveLength(PLAYERS / 2)
      const ids = [...sql.matchAll(/'(perf-live-m\d+)'/g)].map((m) => m[1])
      expect(ids).toHaveLength(PLAYERS)
      expect(new Set(ids).size).toBe(PLAYERS)
    }
  })

  it('publishes a round for every section and makes it current', () => {
    const sql = publishSql(2)
    expect(sql.match(new RegExp(`'${EVENT_ID}', 2, 'perf-live-s\\d'`, 'g'))).toHaveLength(SECTIONS)
    expect(sql).toContain('current_round = 2')
  })

  it('writes only its own rows and removes only its own rows', () => {
    for (const sql of [seedSql(), cleanupSql()]) {
      expect(sql).not.toMatch(/DELETE FROM (members|tournaments)\b(?![^;]*(perf-live|WHERE id = ))/)
    }
    expect(cleanupSql()).toContain(`DELETE FROM tournaments WHERE id = '${EVENT_ID}'`)
    expect(cleanupSql()).toContain(`DELETE FROM members WHERE id LIKE 'perf-live-m%'`)
  })
})

describe('the verdict', () => {
  it('says which side of the limit a figure is on', () => {
    expect(verdict('Load', 1200, LOAD_LIMIT_MS)).toBe('Load: 1.20 s (limit 1.5 s) within the limit')
    expect(verdict('Load', 1600, LOAD_LIMIT_MS)).toContain('OVER the limit')
  })
})
