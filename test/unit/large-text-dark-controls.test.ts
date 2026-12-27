// Reading at a large text size, and dark mode's controls. jsdom lays nothing
// out, so the classes and the rule that hold each of these are read from the
// source.
import { describe, expect, it } from 'vitest'
import { parseRules, read } from './helpers/cssTokens'

describe('at a large text size', () => {
  it('wraps the My LCA section tabs, so More stays on screen', () => {
    expect(read('src/components/dashboard/rail/RailTabBar.tsx')).toContain('<ul className="flex flex-wrap">')
  })

  it('lets the membership page\'s gold buttons wrap their words and grow', () => {
    const page = read('src/pages/MembershipPage.tsx')
    expect(page).toContain("const WRAPPING = 'h-auto! min-h-11 py-2 text-center whitespace-normal'")
    expect(page.match(/ACTION_SIZE, WRAPPING/g)).toHaveLength(2)
  })

  it('keeps a calendar day inside its column, and the month off the window\'s edges', () => {
    const calendar = read('src/areas/events/components/discovery/CalendarView.tsx')
    expect(calendar).toContain('aspect-square size-11 h-auto! max-w-full')
    expect(calendar).toContain("phone && '-mx-4 rounded-none border-x-0 px-1'")
  })

  it('keeps a price and its "/yr" on one line in the home price lists', () => {
    expect(read('src/components/home/MembershipBand.tsx').match(/shrink-0 whitespace-nowrap/g)).toHaveLength(2)
  })
})

describe('an unchecked radio button or checkbox in dark mode', () => {
  it('is drawn as the light control, so it does not read as switched off; checked and disabled ones are left alone', () => {
    const rule = parseRules(read('src/index.css')).find((r) => r.selector.includes('input[type="radio"]:not(:checked)'))
    expect(rule?.selectors).toEqual([
      ':root[data-look="new"].dark input[type="radio"]:not(:checked):not(:disabled)',
      ':root[data-look="new"].dark input[type="checkbox"]:not(:checked):not(:disabled):not(:indeterminate)',
    ])
    expect([rule?.decls.get('color-scheme'), rule?.decls.get('accent-color'), rule?.within]).toEqual(['light', 'auto', '@media screen'])
  })
})
