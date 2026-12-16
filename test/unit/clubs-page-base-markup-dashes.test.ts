// test/unit/clubs-page-base-markup-dashes.test.ts
//
// The stored copy of today's Clubs page (test/unit/fixtures/
// clubs-page-base-markup.json) once held the page's one en dash, in its
// sort line, as a JSON escape (checkpoint Y's review). Today's page now
// writes "Sorted A to Z" in words, so the stored copy holds no dash at all,
// neither as the character nor as its escape. The dashes are built from
// their codes here, so this file holds none either.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const EN_DASH = String.fromCharCode(0x2013)
const EM_DASH = String.fromCharCode(0x2014)

describe('the stored copy of today\'s Clubs page', () => {
  it('carries neither an en dash nor an em dash, as the character or as its escape, and the sort line in words', () => {
    const raw = readFileSync(join(__dirname, 'fixtures/clubs-page-base-markup.json'), 'utf8')
    expect(raw.includes(EN_DASH)).toBe(false)
    expect(raw.includes(EM_DASH)).toBe(false)
    expect(raw).not.toContain('\\u2013')
    expect(raw).not.toContain('\\u2014')
    const parsed = JSON.parse(raw) as { todaysPage: string }
    expect(parsed.todaysPage).toContain('Sorted A to Z')
    expect(parsed.todaysPage).not.toContain(EN_DASH)
  })
})
