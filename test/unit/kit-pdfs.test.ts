// test/unit/kit-pdfs.test.ts
//
// The notation kit's PDFs (WS15 part 8), which scripts/kit-pdfs.ts writes
// into public/kit from the print pages and which /scanner/kit and the
// Scholastic page link: each sheet's file is there, is a PDF, prints on US
// Letter, and has the pages its sheet should (the cheat sheet and the cards
// on one page, the blank scoresheet front and back), and the script prints
// every sheet the kit lists.
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KIT_SHEETS } from '@/areas/scanner/components/kitSheets'

const ROOT = join(__dirname, '../..')
const PAGES: Record<string, number> = { 'cheat-sheet': 1, 'how-to-scan': 1, 'blank-scoresheet': 2 }

describe('the kit\'s PDFs in public/kit', () => {
  it.each(KIT_SHEETS.map((s) => [s.slug, s.pdf]))('%s is %s, on Letter, with its pages', (slug, pdf) => {
    const file = join(ROOT, 'public', pdf)
    expect(existsSync(file), `${pdf}: run scripts/kit-pdfs.ts`).toBe(true)
    const text = readFileSync(file, 'latin1')
    expect(text.startsWith('%PDF-')).toBe(true)
    const boxes = [...text.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((m) => [Math.round(Number(m[1])), Math.round(Number(m[2]))])
    expect(boxes.length).toBe(PAGES[slug])
    // US Letter is 612 by 792 points.
    for (const box of boxes) expect(box).toEqual([612, 792])
    expect(basename(pdf)).toMatch(/^[a-z-]+\.pdf$/)
  })

  it('the script prints every sheet the kit lists, by the kit\'s own list', () => {
    const script = readFileSync(join(ROOT, 'scripts/kit-pdfs.ts'), 'utf8')
    expect(script).toContain("from '../src/areas/scanner/components/kitSheets.ts'")
    for (const sheet of KIT_SHEETS) expect(script).toContain(`'${sheet.slug}': ${PAGES[sheet.slug]}`)
  })
})
