// Every list of questions or records that opens in place shows the same mark at the end of its row: a plus that turns
// to a cross while the row is open, as Questions parents ask on the Scholastic page has always had. A row drawn as a
// flex line loses the browser's own triangle, so without the mark nothing says it opens. The mark is decoration: it is
// hidden from a screen reader, which is told open or closed by the row itself.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const FILES = [
  'src/areas/events/components/ParentQuestions.tsx',
  'src/areas/support/components/SupportAnswers.tsx',
  'src/areas/membership/components/MembershipQuestions.tsx',
  'src/areas/governance/components/CurrentBylaws.tsx',
]

describe('rows that open in place', () => {
  for (const file of FILES) {
    it(`${file} ends each row with the plus mark, hidden from a screen reader, inside a group that turns it`, () => {
      const text = readFileSync(join(process.cwd(), file), 'utf8')
      const summaries = text.match(/<summary[\s\S]*?<\/summary>/g) ?? []
      expect(summaries.length).toBeGreaterThan(0)
      for (const summary of summaries) {
        expect(summary).toMatch(/<span aria-hidden="true"[^>]*className="text-muted-foreground group-open:rotate-45">\+<\/span>\s*<\/summary>$/)
        expect(summary).toContain('justify-between')
      }
      const details = text.match(/<details[^>]*>/g) ?? []
      expect(details.length).toBe(summaries.length)
      for (const tag of details) expect(tag).toMatch(/className="[^"]*\bgroup\b/)
    })
  }
})
