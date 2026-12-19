// test/unit/redesign-status-ws09-look-faults.test.ts
//
// REDESIGN_STATUS.md records the change that decision 19 asks for on the new
// look's four faults and the club page at 390 pixels, in one block straight
// before the four lists while it is the latest: "WS09: the new look's four
// faults, and the club page at 390 pixels (decision 19)". Like the other
// record tests of WS09, this file reads only the WS09 section, from its
// heading to the WS10 heading. Pinned here: the block's place and its parts
// in order; the decision's words in the block and in its entry; the facts of
// each fault against the files; every file it names, with the counts of its
// new and changed tests; the moved pins against the file that holds them; the
// closing clauses added to the older sentences that first recorded the
// faults; the Status and PR lines; the tagged entries of the four lists; the
// Checks line's place; and the plain-language rules over what the block
// wrote. It counts no file of the whole tree and holds no line of another
// file by its number.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')

/** An en dash or an em dash, written by code so that this file holds neither. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
/** The working words a record does not use, in the plural as well, and the two words that name a person's role in the work. */
const BANNED = new RegExp(`\\b(${['sli' + 'ce', 'buil' + 'der', 'sco' + 'ut', 'plan' + 'ner', 'recor' + 'der', 'mani' + 'fest', 'sub' + 'agent', 'work' + 'flow'].join('|')})s?\\b|${'the ' + 'lead'}`, 'i')
/** The tools a record must not mention, split up so that this file does not mention them either. */
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored', 'assis' + 'tant', 'mo' + 'del'].join('|')})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(`@${'@'}|${'_' + '_'}|${'%' + '[A-Z]'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}\\b|${'FIG' + 'URE'}|<<|>>|${'CHECKS' + '-TO-'}|${'PINS' + '-TO-'}`)
/** The words that would make a person a he, and the word that names that person's role, which new text does not use. */
const HE = /\b(?:he|his|him|owner)\b/i

const between = (text: string, from: string, to: string) => {
  const start = text.indexOf(from)
  if (start < 0) return ''
  const end = text.indexOf(to, start + from.length)
  return text.slice(start, end < 0 ? undefined : end)
}
/** A bullet and the indented lines under it. */
function bullet(text: string, start: string): string {
  const all = text.split('\n')
  const at = all.findIndex((l) => l.startsWith(start))
  if (at < 0) return ''
  let end = at + 1
  while (end < all.length && /^\s+\S/.test(all[end])) end++
  return all.slice(at, end).join('\n')
}
const proseOf = (text: string) => text.replace(/`[^`\n]*`/g, '``')
const entries = (text: string) => text.split('\n').filter((l) => l.startsWith('- **'))
const head = (entry: string) => entry.slice(4, entry.indexOf('**', 4))
const TAG = '(WS09 look faults).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const PREVIOUS = '### WS09: seat holders put up their own Board page photo (decision 19)'
const BLOCK = '### WS09: the new look\'s four faults, and the club page at 390 pixels (decision 19)'
const LISTS = ['### WS09 decisions', '### WS09 deviations from the brief', '### WS09 verify items resolved', '### WS09 follow-ups']
const block = part(BLOCK)
const decisions = part(LISTS[0])
const deviations = part(LISTS[1])
const followUps = ws09.includes(`\n${LISTS[3]}\n`) ? ws09.slice(ws09.indexOf(`\n${LISTS[3]}\n`) + 1) : ''
const lines = ws09.split('\n')
const statusLine = lines.find((l) => l.startsWith('**Status:**')) ?? ''
const prLine = lines.find((l) => l.startsWith('**PR:**')) ?? ''
const headings = lines.filter((l) => l.startsWith('### '))
const latest = headings[headings.indexOf(LISTS[0]) - 1] === BLOCK

const SELF = 'test/unit/redesign-status-ws09-look-faults.test.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const writtenCount = (files: string, file: string) => Number(new RegExp(`\`${escape(file)}\` \\((\\d+)[:,) ]`).exec(files)?.[1])
const MARK = 'moved by the new look\'s faults (decision 19)'
const markedIn = (file: string) => read(file).split('\n').filter((l) => l.includes(`// ${MARK}`)).length

/** Each new test with the count of its written cases. */
const NEW_TESTS: Record<string, number> = {
  'test/a11y/clubs-text-size.spec.ts': 1,
  'test/a11y/new-look-faults.spec.ts': 5,
}
/** The tests this change changes in place, with their written cases now and before. */
const CHANGED_TESTS: Record<string, [number, number]> = {
  'test/unit/bottom-dock-edges.test.tsx': [23, 20],
  'test/a11y/clubs-help.spec.ts': [2, 2],
  'test/a11y/nav.spec.ts': [68, 68],
  'test/unit/bottom-dock.test.tsx': [40, 40],
  'test/unit/mobile-app-bar.test.tsx': [16, 16],
}
const CHANGED_PRODUCT = ['src/areas/clubs/components/ClubEvents.tsx', 'src/components/layout/BottomTabs.tsx', 'src/components/layout/MobileAppBar.tsx', 'src/components/layout/SiteFooter.tsx', 'src/components/layout/dockParts.ts']
/** The closed record tests with a pin moved by this change, and how many lines each marks. */
const MOVED: Record<string, number> = {
  'test/unit/redesign-status-ws09-step1.test.ts': 2,
}
const WORDS = '"3. a"'

describe('REDESIGN_STATUS.md, the new look\'s faults: the block', () => {
  it('sits once, straight after the Board page photos\' block, and before the four lists while it is the latest', () => {
    expect(block).not.toBe('')
    expect(ws09.split(`\n${BLOCK}\n`)).toHaveLength(2)
    expect(headings.indexOf(BLOCK)).toBe(headings.indexOf(PREVIOUS) + 1)
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
  })

  it('opens with where it sits and what it is, and has every part, in order', () => {
    const opening = block.split('\n')[2] ?? ''
    for (const piece of ['decision 19', '`redesign/new-look-faults`', '`aba8920`', 'no switch, no file of the product and no migration']) expect(opening, piece).toContain(piece)
    const parts = ['- **What it fixes and why.**', '- **What ships.**', '- **The faults.**', '- **Departures.**', '- **Files.**', '- **Pins moved.**', '- **Follow-ups.**', '- **Branch.**', '- Checks:']
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    for (const p of parts) expect(block.split(`\n${p}`), p).toHaveLength(2)
    expect(bullet(block, '- **The faults.**').split('\n').filter((l) => /^ {2}- /.test(l))).toHaveLength(7)
  })

  it('says why, with the dates, the decision\'s words and who agreed, in the block and in its entry', () => {
    const why = bullet(block, '- **What it fixes and why.**')
    for (const piece of [WORDS, 'Thursday, November 26, 2026', 'Saturday, November 28, 2026', 'Wednesday, December 2, 2026', 'the mail stream', '`src/components/layout/`', 'about 1:38 PM CST', '`src/components/layout/BottomTabs.tsx`']) expect(why, piece).toContain(piece)
    expect(block.split(WORDS)).toHaveLength(2)
    expect(tagged(decisions)[0]).toContain(WORDS)
  })

  it('says what ships, that it changes nothing a person sees today', () => {
    const ships = bullet(block, '- **What ships.**')
    for (const piece of ['Nothing a person sees today', 'only with the new look', '`CLUB_PAGES_ON`', '`newClubs`', '`test/a11y/baseline.json` is unchanged']) expect(ships, piece).toContain(piece)
  })

  it('has a Checks line in its place, once, to be filled with the full check\'s figures', () => {
    expect(block.split('\n').filter((l) => l.startsWith('- Checks:'))).toHaveLength(1)
    expect(block.trimEnd().split('\n').at(-1)?.startsWith('- Checks:')).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, the new look\'s faults: the faults against the files', () => {
  const faults = bullet(block, '- **The faults.**')
  const faultsAll = () => faults
  const item = (start: string) => faults.split('\n').find((l) => l.startsWith(`  - ${start}`)) ?? ''

  it('gives the dock\'s hold as the code holds it', () => {
    const dock = item('The dock took the first press')
    for (const piece of ['`pressHeld`', '`keyboardOpenNow`', '`pointercancel`', '`contextmenu`', '`dragstart`', '`keydown`', '500 milliseconds', '`CLICK_WAIT`', '`pointerup`', '`test/unit/bottom-dock-edges.test.tsx`', '`test/a11y/new-look-faults.spec.ts`', '`/forgot-password`', '390 pixels']) {
      expect(dock, piece).toContain(piece)
    }
    const code = read('src/components/layout/dockParts.ts')
    expect(code).toContain('let pressHeld = false')
    expect(code).toContain('const CLICK_WAIT = 500')
    expect(code).toContain("const LET_GO = ['click', 'pointercancel', 'contextmenu', 'dragstart', 'keydown'] as const")
    expect(code).toContain('if (pressHeld) return true')
    expect(code).toContain("document.addEventListener('pointerdown', pressed, true)")
    expect(code).toContain("document.addEventListener('pointerup', lifted, true)")
  })

  it('gives the footer\'s wrap as the code holds it', () => {
    const footer = item('The footer\'s Appearance control')
    for (const piece of ['320 pixels', '342 pixels', 'WCAG 1.4.12', '`flex-wrap`', '`[&>[role=group]]:flex-wrap`', '`/`, `/about` and `/champions`']) expect(footer, piece).toContain(piece)
    expect(read('src/components/layout/SiteFooter.tsx')).toContain("<AppearanceControl labelId={appearanceLabel} className={cn('flex-wrap [&>[role=group]]:flex-wrap', folds && 'mt-3')} />")
  })

  it('gives the header\'s measurements and says no code changed', () => {
    const header = item('The header\'s Profile and Log out')
    for (const piece of ['24 pixel font', '1024 to 1100', 'nothing is past the edge', 'no code changed', 'ends at 988', 'at 1100 at 1064', 'both builds', 'signed out', 'as a member and as an admin', 'menus open']) expect(header, piece).toContain(piece)
  })

  it('gives the map case\'s cause as a race in the test, and the fix as the code holds it', () => {
    const race = item('`test/a11y/nav.spec.ts`')
    for (const piece of ['72', '80', 'a race in the test', '56 pixel bar', '64 pixel header', '`about:blank`', 'The expectation stays 80']) expect(race, piece).toContain(piece)
    const spec = read('test/a11y/nav.spec.ts')
    expect(spec).toContain("await page.goto('about:blank')\n      await page.setViewportSize({ width, height })\n      await openDrawn(page, '/clubs#map', [standIn])")
    expect(spec).toContain("`${width}: the map under the header`).toBe(80)")
  })

  it('gives the club page\'s two parts and the specs that hold them', () => {
    const club = item('The new club page at 390 by 844')
    for (const piece of ['200 percent', '203 pixels', '60 pixels', '`src/areas/clubs/components/ClubEvents.tsx`', '`h-auto min-h-6 py-1 leading-tight whitespace-normal`', '`test/a11y/clubs-text-size.spec.ts`', '`test/a11y/clubs-help.spec.ts`', '`fitsTheWindow`']) expect(club, piece).toContain(piece)
    expect(read('src/areas/clubs/components/ClubEvents.tsx')).toContain('className="h-auto min-h-6 py-1 leading-tight whitespace-normal"')
    expect(read('test/a11y/clubs-help.spec.ts')).toContain("expect(line.scroll, `the page at ${text}`).toBeLessThanOrEqual(line.client)")
  })

  it('gives the tab bar\'s label and the app bar\'s name as the code holds them', () => {
    const tabs = item('The tab bar\'s "Tournaments" label')
    for (const piece of ['390 by 844', '200 percent', '-24 to 122', '`max-w-full text-center hyphens-auto [overflow-wrap:anywhere]`', '`min-h-14`', '`h-14`', 'nothing is truncated', '56 pixels', '`test/unit/bottom-dock.test.tsx`']) expect(tabs, piece).toContain(piece)
    const bar = read('src/components/layout/BottomTabs.tsx')
    // The four-tab bar wraps its label inside its tab as it always did; tabBarHome's five tabs keep one line each (W07), so the two classes are now chosen by the tab count.
    // With five tabs (tabBarHome) the label stays on one line up to 360 pixels and wraps inside its tab from 361, so the text at twice its size lies inside the tab.
    expect(bar).toContain("<span className={cn('text-center', five ? 'max-[360px]:whitespace-nowrap min-[361px]:max-w-full min-[361px]:[overflow-wrap:anywhere]' : 'max-w-full hyphens-auto [overflow-wrap:anywhere]')}>{words}</span>")
    expect(bar).toContain("<ul className={cn('grid min-h-14', five ? 'grid-cols-5' : 'grid-cols-4')}>")
    const app = item('The phone app bar\'s name')
    for (const piece of ['320 by 568', '322 pixels', '`whitespace-nowrap`', '`min-h-14`', '`test/unit/mobile-app-bar.test.tsx`']) expect(app, piece).toContain(piece)
    const code = read('src/components/layout/MobileAppBar.tsx')
    expect(code).toContain('<span className="text-sm font-bold">Louisiana Chess</span>')
    expect(code).not.toContain('whitespace-nowrap')
    expect(code).toContain('box-content min-h-14')
    expect(faultsAll()).toContain('each failed before the change and pass after it')
  })

  it('lists its departures, each as a tagged entry of the lists below', () => {
    const departures = bullet(block, '- **Departures.**')
    for (const piece of ['Four', '"(WS09 look faults)"', 'Profile and Log out changed no code', '`/clubs#map` case is in the test', '`test/a11y/clubs-text-size.spec.ts`', '`test/a11y/clubs-reflow.spec.ts`', 'at 3 tests', 'The tab bar\'s label and the app bar\'s name', 'mended here']) expect(departures, piece).toContain(piece)
    expect(casesIn('test/a11y/clubs-reflow.spec.ts')).toBe(3)
  })
})

describe('REDESIGN_STATUS.md, the new look\'s faults: the files and the pins', () => {
  it('names every file it adds and changes, each test with its count', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [...CHANGED_PRODUCT, ...Object.keys(NEW_TESTS), ...Object.keys(CHANGED_TESTS), SELF, 'REDESIGN_STATUS.md']) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    for (const [file, count] of Object.entries(NEW_TESTS)) {
      expect(writtenCount(files, file), file).toBe(count)
      expect(casesIn(file), file).toBe(count)
    }
    expect(files).toContain('`test/a11y/new-look-faults.spec.ts` (5 as written, 6 as run')
    expect(files).toContain(`\`${SELF}\` (the record test of this block)`)
    for (const [file, [now, before]] of Object.entries(CHANGED_TESTS)) {
      expect(files, file).toContain(`\`${file}\` (${now} as written and ${before} before`)
      expect(casesIn(file), file).toBe(now)
    }
    const untouched = files.slice(files.indexOf('Not touched:'))
    for (const name of ['src/lib/features.ts', 'test/a11y/baseline.json', 'test/a11y/clubs-reflow.spec.ts', 'src/components/layout/Navbar.tsx', 'migrations/']) expect(untouched, name).toContain(`\`${name}\``)
  })

  it('lists each moved pin by its file, and each file marks it', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const [file, count] of Object.entries(MOVED)) {
      expect(pins, file).toContain(`\`${file}\``)
      expect(markedIn(file), file).toBe(count)
    }
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
    expect(pins).toContain('`test/unit/redesign-status-ws09-look-faults.test.ts`')
    expect(read('test/unit/redesign-status-ws09-step1.test.ts')).toContain('WS09: the new look\'s four faults, and the club page at 390 pixels \\(decision 19\\)')
    expect(read('test/unit/redesign-status-ws09-step1.test.ts')).toContain("!e.includes('(WS09 look faults).** ')")
  })

  it('closes, in a clause each, the older sentences that first recorded the faults', () => {
    const closing = 'by the new look\'s faults, decision 19'
    expect(status.split(closing).length - 1).toBeGreaterThanOrEqual(2)
    expect(status).toContain('so the pictures press with the keyboard (mended afterwards, in the dock\'s own files, ' + closing + ')')
    expect(status).toContain('as on the base as it opens (wrapped afterwards, ' + closing + ')')
    expect(status).toContain('Closed afterwards by the new look\'s faults (decision 19): the dock now keeps the keyboard counted as open through a press begun while it was')
  })
})

describe('REDESIGN_STATUS.md, the new look\'s faults: the Status and PR lines and the lists', () => {
  it('gives the Status and PR lines a clause each, keeping the older clauses and the tail', () => {
    for (const line of [statusLine, prLine]) {
      for (const piece of ['`redesign/new-look-faults`', '`aba8920`', 'decision 19']) expect(line, piece).toContain(piece)
    }
    expect(statusLine).toContain('the new look\'s four faults and the club page at 390 pixels, decision 19\'s answer to "3. a", are built on')
    expect(statusLine).toContain('so nothing a person sees today changes; the seat holders\' own Board page photo, decision 19\'s answer to "4. a, a", is built on')
    expect(prLine).toContain('the new look\'s four faults and the club page at 390 pixels (decision 19) are built on `redesign/new-look-faults`, cut from `main` at `aba8920`, for a pull request of their own; the seat holders\' own Board page photo (decision 19) is built on')
    expect(statusLine.slice(statusLine.lastIndexOf('; ') + 2)).toMatch(/\bbuilt\.$/)
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('tags its decision, departures and follow-ups, in the places the other records hold their ends', () => {
    expect(tagged(decisions).map(head)).toEqual(['The new look\'s four faults are picked up, and the club page at 390 pixels with them (WS09 look faults).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['Decision 19', 'Saturday, November 28, 2026', '"3. a"', 'Thursday, November 26, 2026', 'Wednesday, December 2, 2026', 'the mail stream', '`/clubs#map`', 'about 1:38 PM CST', 'tab bar']) expect(decision, piece).toContain(piece)
    expect(tagged(deviations).map(head)).toEqual([
      'The header\'s Profile and Log out changed no code (WS09 look faults).',
      'The fix of the `/clubs#map` case is in the test (WS09 look faults).',
      'The club page at 200 percent is checked in a new file (WS09 look faults).',
      'The tab bar\'s label and the app bar\'s name are mended here (WS09 look faults).',
    ])
    expect(tagged(followUps).map(head)).toEqual([
      'Today\'s footer with the new look on and the new navigation off is not checked (WS09 look faults).',
      'The Menu sheet\'s Appearance control is not checked at 320 pixels with text spacing (WS09 look faults).',
    ])
    const left = bullet(block, '- **Follow-ups.**')
    for (const piece of ['Two', 'something not checked', '`newLook`', '`newNav`', '320 pixels', 'text spacing']) expect(left, piece).toContain(piece)
    expect(left).not.toContain('left for the mail stream')
    // The two follow-ups of the Observers and the people rework's four stay last, as their own record tests hold them.
    const all = entries(followUps)
    expect(all.at(-6)?.startsWith('- **A child\'s removal can still fail')).toBe(true)
  })

  it('keeps the plain-language rules in what the block and the entries wrote', () => {
    const checks = block.split('\n').findIndex((l) => l.startsWith('- Checks:'))
    const written = [block.split('\n').slice(0, checks).join('\n'), ...tagged(decisions), ...tagged(deviations), ...tagged(followUps)].join('\n')
    for (const [name, rule] of [['dashes', DASHES], ['working words', BANNED], ['tools', TOOLS], ['bare letters', BARE], ['old initials', OLD_INITIALS], ['unfilled', UNFILLED], ['he and role word', HE]] as const) {
      expect(name === 'working words' || name === 'bare letters' || name === 'he and role word' || name === 'tools' ? proseOf(written) : written, name).not.toMatch(rule)
    }
    for (const date of written.matchAll(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 2026\b/g)) {
      expect(written.slice(Math.max(0, date.index - 12), date.index), date[0]).toMatch(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), $/)
    }
    expect(proseOf(written)).not.toMatch(/\bK\b/)
    expect(read(SELF)).not.toMatch(DASHES)
    const tests = Object.keys(NEW_TESTS).map((f) => read(f)).join('\n')
    expect(tests).not.toMatch(DASHES)
    expect(tests).not.toMatch(OLD_INITIALS)
  })
})
