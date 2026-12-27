// With the browser's font at 24 pixels on a phone, the view switch, the bottom tab labels and the header's page
// label must stay whole: nothing clipped and no word broken. These read the classes that decide it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')

describe('large browser text on a phone', () => {
  it('lets the view switch wrap in place of clipping', () => {
    const switcher = read('src/areas/events/components/discovery/ViewSwitcher.tsx')
    expect(switcher).toContain('flex w-full flex-wrap')
    expect(switcher).toContain('whitespace-nowrap')
    expect(read('src/areas/events/components/discovery/FilterBar.tsx')).toContain('<div className="flex flex-wrap items-center gap-2">')
  })

  it('never breaks a tab label inside a word, and holds its size to the window', () => {
    const tabs = read('src/components/layout/BottomTabs.tsx')
    expect(tabs).not.toContain('[overflow-wrap:anywhere]')
    expect(tabs).not.toContain('hyphens-auto')
    expect(tabs).toContain('text-[length:max(11px,min(0.75rem,3.34vw))]')
  })

  it("never cuts the header's page label", () => {
    const line = read('src/components/layout/MobileAppBar.tsx').split('\n').find((l) => l.includes('data-slot="app-bar-section"'))!
    expect(line).not.toContain('truncate')
    expect(line).toContain('min-w-min')
  })
})

describe('the longer words of an outside event\'s button', () => {
  it('wrap inside the button in place of pushing the page sideways', () => {
    expect(read('src/components/EventRow.tsx')).toContain("action.external && 'h-auto min-h-11 max-w-full whitespace-normal py-2 text-center'")
  })
})

describe('the Scholastic page\'s contact button', () => {
  it('wraps its words', () => {
    expect(read('src/pages/ScholasticPage.tsx')).toContain('className="mt-4 h-auto min-h-11 whitespace-normal py-2 text-ink"')
  })
})
