// Small wording the public pages share (house style, docs/style/house-style.md): a heading spells "and" out, as
// "Bylaws and rules" and "Board and regions" do, and the link from a short list to the whole calendar reads
// "See all tournaments" wherever it stands (the Home page's list, the Scholastic page's list, a listing that has gone).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8')

describe('wording the public pages share', () => {
  it('spells "and" out in the headings of the Bylaws page visitors see', () => {
    // src/pages/BylawsPage.tsx keeps the page as it was before the About pages were redone, held to the letter by
    // test/unit/heritage-layout.test.tsx, so its own lists are left as they were; visitors are drawn the reader.
    const file = 'src/areas/governance/components/BylawsReader.tsx'
    const text = read(file)
    expect(text, file).toContain("title: 'Rules and policy documents'")
    expect(text.match(/title: '[^']*&[^']*'/g) ?? [], file).toEqual([])
  })

  it('names the way to the whole calendar "See all tournaments" on every page that offers it', () => {
    for (const file of ['src/pages/ScholasticPage.tsx', 'src/components/home/LighterEvents.tsx', 'src/pages/PartnerEventPage.tsx']) {
      const text = read(file)
      expect(text, file).toContain('See all tournaments')
      expect(text, file).not.toContain('View all tournaments')
    }
  })
})
