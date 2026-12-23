// Today's Scholastic page: the Contact button of its navy Get involved card takes the outline button's light ground, so its
// words must be ink, not the card's white (white on white cannot be read).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

it('the Contact button on the navy card names its own ink', () => {
  const page = readFileSync(join(__dirname, '../../src/pages/ScholasticPage.tsx'), 'utf8')
  const card = page.slice(page.indexOf('bg-brand-navy p-5 text-white'))
  const button = card.slice(card.indexOf('<Button'), card.indexOf('</Button>'))
  expect(button).toContain('Contact LCA about scholastic chess')
  expect(button).toMatch(/className="[^"]*\btext-ink\b[^"]*"/)
})
