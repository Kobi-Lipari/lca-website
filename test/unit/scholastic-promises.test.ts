// The Scholastic page promises only what event pages show: an LCA event's page has its sections and their entry
// fees, round times when they are set, and whether the whole event is US Chess rated. It has no director's phone
// number, no food, no packing or notation notes and no rating per section, and an outside event has none of it here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const FILES = [
  'src/areas/events/parentQuestions.ts',
  'src/areas/events/scholasticGuide.ts',
  'src/areas/events/components/ParentQuestions.tsx',
  'src/areas/events/components/DayTimeline.tsx',
  'src/areas/events/components/ScholasticParents.tsx',
]
const NOT_SHOWN = [
  /which kind each section is/i,
  /number is on the event page/i,
  /event page for food/i,
  /event(?:'s)? page (?:asks|says which|says\.|gives the schedule)/i,
  /event(?:'s)? page (?:for them|gives its own times)/i,
  /each event's page gives/i,
  /an event's own times are on its page/i,
  /shown on the event's page/i,
  /it is on the event's page/i,
  /page asks/i,
]

describe('what the Scholastic page says event pages show', () => {
  for (const file of FILES) {
    it(`${file} promises nothing the pages do not show`, () => {
      const words = readFileSync(join(__dirname, '../..', file), 'utf8').replace(/\\'/g, "'")
      expect(NOT_SHOWN.filter((p) => p.test(words)).map(String)).toEqual([])
    })
  }
})
