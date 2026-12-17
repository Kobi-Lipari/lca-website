// test/unit/redesign-status-ws09-map-join.test.ts
//
// REDESIGN_STATUS.md records the change that decision 18 asks for on choice 12
// of pull request 159, clubs close together on the directory's map join into
// one circle, in one block straight before the four lists while it is the
// latest: "WS09: clubs close together join into one circle (choice 12 of pull
// request 159)". Like the other record tests of WS09, this file reads only the
// WS09 section, from its heading to the WS10 heading. Pinned here: the block's
// place and its parts in order; the decision's words quoted once; the facts of
// each part against the files; every file it names, with the counts of its new
// and rewritten tests; the moved pins against the files that hold them; the
// sentences of the earlier blocks that were given a closing clause; the Status
// and PR lines; the tagged entries of the four lists; the Checks line's place;
// and the plain-language rules over what the block wrote. It counts no file of
// the whole tree and holds no line of another file by its number.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAP_KEY } from '@/areas/clubs/directoryWords'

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
const UNFILLED = new RegExp(`@${'@'}|${'_' + '_'}|${'%' + '[A-Z]'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}\\b|${'FIG' + 'URE'}|<<|>>|N_${'CASES'}`)
/** The words that would make a person a he, and the two words that name that person's role, which new text does not use. */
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
/** A sub-bullet and the lines indented deeper under it. */
function sub(text: string, start: string): string {
  const all = text.split('\n')
  const at = all.findIndex((l) => l.startsWith(start))
  if (at < 0) return ''
  const depth = start.length - start.trimStart().length
  let end = at + 1
  while (end < all.length && all[end].length - all[end].trimStart().length > depth) end++
  return all.slice(at, end).join('\n')
}
const proseOf = (text: string) => text.replace(/`[^`\n]*`/g, '``')
const entries = (text: string) => text.split('\n').filter((l) => l.startsWith('- **'))
const head = (entry: string) => entry.slice(4, entry.indexOf('**', 4))
const TAG = '(WS09 map circles).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const PREVIOUS = '### WS09 checkpoint Z: the people who run a club stay (step 37 reworked)'
const BLOCK = '### WS09: clubs close together join into one circle (choice 12 of pull request 159)'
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
const step33 = lines.find((l) => l.startsWith('- **Cards and pins.**')) ?? ''

const SELF = 'test/unit/redesign-status-ws09-map-join.test.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const writtenCount = (files: string, file: string) => Number(new RegExp(`\`${escape(file)}\` \\((\\d+)[:,) ]`).exec(files)?.[1])
const MARK = 'moved by the map circles (choice 12 of pull request 159)'
const markedIn = (file: string) => read(file).split('\n').filter((l) => l.includes(`// ${MARK}`)).length

/** Each new test with the count of its written cases, which its run gives too. */
const NEW_TESTS: Record<string, number> = {
  'test/unit/club-map-join.test.ts': 14,
  'test/unit/club-directory-map-join.test.tsx': 5,
}
/** The tests this change rewrites in place, with their written cases, which it neither adds to nor takes from. */
const REWRITTEN: Record<string, number> = {
  'test/unit/club-directory-map-spread.test.tsx': 5,
  'test/a11y/clubs-directory-keys.spec.ts': 14,
  'test/a11y/clubs-directory.spec.ts': 9,
}
const CHANGED = ['src/areas/clubs/directoryPins.ts', 'src/areas/clubs/components/DirectoryMap.tsx', 'src/areas/clubs/directoryWords.ts']
/** The closed record tests with a pin moved by this change, and how many lines each marks. */
const MOVED: Record<string, number> = {
  'test/unit/redesign-status-ws09-step1.test.ts': 2,
  'test/unit/redesign-status-ws09-t-merge2.test.ts': 1,
  'test/unit/redesign-status-ws09-z-review.test.ts': 1,
}
/** The decision's own words for choice 12, as the decisions file gives them. */
const WORDS_12 = '"For choice 12, clubs close together on the map, the choice was (a), joining them into one circle with a count, which is still to build."'

describe('REDESIGN_STATUS.md, the map circles: the block', () => {
  it('sits once, straight after the rework of step 37, and before the four lists while it is the latest', () => {
    expect(block).not.toBe('')
    expect(ws09.split(`\n${BLOCK}\n`)).toHaveLength(2)
    expect(headings.indexOf(BLOCK)).toBeGreaterThan(headings.indexOf(PREVIOUS))
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
  })

  it('opens with where it sits and what it is, and has every part, in order', () => {
    const opening = block.split('\n')[2] ?? ''
    for (const piece of ['decision 18', 'choice 12 of pull request 159', '`redesign/ws09-map-clusters`', '`e731bb5`', 'pull request 160', 'Friday, November 27, 2026', 'no migration, no handler file, no switch and no server change']) {
      expect(opening, piece).toContain(piece)
    }
    const parts = [
      '- **What it builds and why.**', '- **What ships with the switches as they are.**', '- **What changes with the club pages on.**', '- **Departures.**', '- **The sentences mended.**',
      '- **Files.**', '- **Pins moved.**', '- **Follow-ups.**', '- **Branch.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    for (const p of parts) expect(block.split(`\n${p}`), p).toHaveLength(2)
    expect(bullet(block, '- **What changes with the club pages on.**').split('\n').filter((l) => /^\s+- /.test(l))).toHaveLength(6)
  })

  it('quotes the decision\'s words once and says what was built before it', () => {
    const why = bullet(block, '- **What it builds and why.**')
    expect(why).toContain(WORDS_12)
    expect(status.split(WORDS_12)).toHaveLength(2)
    for (const piece of ['all as recommended', '(b)', 'up to about 125 pixels', 'through a chain', 'kept inside the frame and off "All of Louisiana"', 'still spread apart as before']) {
      expect(why, piece).toContain(piece)
    }
  })

  it('has a Checks line in its place, once, to be filled with the full check\'s figures', () => {
    expect(block.split('\n').filter((l) => l.startsWith('- Checks:'))).toHaveLength(1)
    expect(block.trimEnd().split('\n').at(-1)?.startsWith('- Checks:')).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, the map circles: the parts against the files', () => {
  it('says what ships with the switches as they are, against the routes and the files', () => {
    const ships = bullet(block, '- **What ships with the switches as they are.**')
    for (const piece of ['Nothing a person meets changes', '`clubPagesOn()`', '`newClubs` and `newLook`', '`src/App.tsx`', 'No file under `functions/` or `domain/` is changed']) expect(ships, piece).toContain(piece)
    expect(read('src/App.tsx')).toContain('<Route path="/clubs" element={clubPagesOn() ? <ClubsIndexPage /> : <ClubsPage />} />')
    expect(read('src/areas/clubs/switches.ts')).toContain('clubPagesOn')
  })

  it('gives the joining and what is drawn as the code holds them', () => {
    const joins = sub(block, '  - Marks that join.')
    for (const piece of ['`joinTouching`', 'through a chain', 'weighed by the clubs it stands for', '`spreadPlaced`', 'looked at again until no two touch', 'ordered by their first id']) expect(joins, piece).toContain(piece)
    const drawn = sub(block, '  - What is drawn.')
    for (const piece of ['`drawMarks`', '`marksFor`', 'selected one', 'a pin of an opened circle', '`PinGroup`', 'its key "group:"', '`groupName`', '"N clubs in Town, show each"', '"N clubs close together, show each"', '`markId`', 'nothing is joined']) {
      expect(drawn, piece).toContain(piece)
    }
    const pins = read('src/areas/clubs/directoryPins.ts')
    for (const code of [
      'export function joinTouching(', 'export function markId(', 'export function drawMarks(', 'export function zoomedOut(', 'export function stillOpen(',
      'export interface ClosedMark', 'export interface JoinedCircle', 'export interface MapScale', 'key: `group:${clubs[0].id}`', 'const joined = frame === null ? []', 'return `${group.pins.length} clubs ${group.town ? `in ${group.town}` : \'close together\'}, show each`',
    ]) expect(pins, code).toContain(code)
  })

  it('gives the zoom, the circles opened, the focus and the key as the code holds them', () => {
    const zoom = sub(block, '  - Circles opened.')
    for (const piece of ['one for each press', '`zoomedOut`', '`stillOpen`', 'zooming in never closes one', 'holds the selected club stays open', 'a smaller sheet is a zoom out', '"All of Louisiana" still closes every circle']) expect(zoom, piece).toContain(piece)
    const map = read('src/areas/clubs/components/DirectoryMap.tsx')
    for (const code of [
      'const { marks, at: drawnAt } = drawMarks(pins, opened, placeOf, selectedId, frame)', 'useState<ReadonlyArray<readonly string[]>>([])', 'setOpened((now) => [...now, group.pins.map((pin) => pin.id)])',
      'if (!was || opened.length === 0 || !zoomedOut(was, scale)) return', 'a smaller sheet is a zoom out', 'projection.fromLatLngToContainerPixel', 'onFocus={took(mark.group.pins[0].id)}', 'onFocus={took(pin.id)}',
    ]) expect(map, code).toContain(code)
    expect(sub(block, '  - The focus never drops to the page.')).toContain('`MapMarks`')
    const key = sub(block, '  - The map\'s key,')
    expect(key).toContain('"Circle: clubs close together"')
    expect(key).toContain('"Circle: clubs in one town"')
    expect(MAP_KEY).toBe('Solid pin: meeting times listed · Hollow pin: not listed yet · Circle: clubs close together')
  })

  it('lists its departures, each as a tagged entry of the lists below', () => {
    const departures = bullet(block, '- **Departures.**')
    for (const piece of ['Four', '"(WS09 map circles)"', 'opened town\'s circle now also closes', 'one for each press', 'holds the selected club stays open', '`test/unit/club-directory-map-join.test.tsx`', '`test/unit/club-directory-map-spread.test.tsx`', '5 cases']) {
      expect(departures, piece).toContain(piece)
    }
    expect(casesIn('test/unit/club-directory-map-spread.test.tsx')).toBe(5)
  })
})

describe('REDESIGN_STATUS.md, the map circles: the files, the pins and the mended sentences', () => {
  it('names every file it adds and changes, each test with its count', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [...CHANGED, ...Object.keys(NEW_TESTS), ...Object.keys(REWRITTEN), SELF, 'REDESIGN_STATUS.md']) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    for (const [file, count] of Object.entries(NEW_TESTS)) {
      expect(writtenCount(files, file), file).toBe(count)
      expect(casesIn(file), file).toBe(count)
    }
    expect(writtenCount(files, SELF)).toBe(casesIn(SELF))
    for (const [file, count] of Object.entries(REWRITTEN)) {
      expect(files, file).toContain(`\`${file}\` (${count} as written and ${count} before`)
      expect(casesIn(file), file).toBe(count)
    }
    const untouched = files.slice(files.indexOf('Not touched:'))
    for (const name of ['functions/', 'domain/', 'migrations/', 'src/lib/features.ts', 'src/areas/clubs/components/ClubDirectory.tsx', 'src/areas/clubs/switches.ts', 'wrangler.toml']) expect(untouched, name).toContain(`\`${name}\``)
  })

  it('lists each moved pin by its file, and each file marks its lines with the comment', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const [file, count] of Object.entries(MOVED)) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
      expect(markedIn(file), file).toBe(count)
    }
    for (const file of ['test/unit/redesign-status-ws09-step1.test.ts', 'test/unit/redesign-status-ws09-step33.test.ts', 'test/unit/redesign-status-ws09-y-review.test.ts']) expect(pins, file).toContain(`\`${file}\``)
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
    expect(pins).toContain('`test/unit/redesign-status-ws09-step33.test.ts:221`')
    expect(read('test/unit/redesign-status-ws09-step33.test.ts')).toContain('`"${MAP_KEY}"`')
    expect(read('test/unit/redesign-status-ws09-y-review.test.ts')).toContain('\'test/unit/club-directory-map-spread.test.tsx\': 5,')
  })

  it('gives each earlier sentence a closing clause and changes nothing else of it', () => {
    const mended = bullet(block, '- **The sentences mended.**')
    for (const piece of ['"Cards and pins"', 'finding E6\'s bullet', 'item 12 of the list of choices in checkpoint Y\'s section', '`test/unit/club-directory-map-spread.test.tsx`']) expect(mended, piece).toContain(piece)
    expect(step33).toContain('so no mark covers another;')
    expect(step33).toContain('(since replaced by choice 12 of pull request 159: closed marks that would touch join into one circle, and only an opened circle\'s pins are spread)')
    expect(step33).toContain(`"${MAP_KEY}" (first built as "Solid pin: meeting times listed · Hollow pin: not listed yet · Circle: clubs in one town", and changed by choice 12 of pull request 159)`)
    expect(ws09).toContain('Pins were joined into a circle only when they shared a point or a town')
    expect(ws09).toContain('(since replaced by choice 12 of pull request 159: the marks that would touch join into one circle, and an opened circle\'s pins are spread)')
    expect(ws09).toContain('or such marks joined into one "close together" circle. Sheet 5, `5-map.png`. (Since replaced: decision 18 answered (a), and the marks now join into one circle.)')
    expect(ws09).toContain('E6; since changed by choice 12 of pull request 159, the pins of two neighbouring towns now join into one circle, which opens into pins apart)')
  })
})

describe('REDESIGN_STATUS.md, the map circles: the Status and PR lines and the lists', () => {
  it('gives the Status and PR lines a clause each and says that checkpoint Z merged, keeping the older clauses', () => {
    const waits = 'and checkpoint Z, holding `main` at `a475a73`, waits in draft pull request 160, its merge decided (decision 19), so the clauses of this line that say they wait stand as they were written before those merges; '
    const merged = 'checkpoint Z then merged into `main` as pull request 160, `cea64ad`, on Wednesday, December 2, 2026 at 12:04 AM CST, so the clauses of this line that say checkpoint Z waits stand as they were written before that merge; '
    for (const line of [statusLine, prLine]) {
      expect(line.split(waits + merged), line.slice(0, 12)).toHaveLength(2)
      for (const piece of ['`redesign/ws09-map-clusters`', '`e731bb5`', 'choice 12 of pull request 159']) expect(line, piece).toContain(piece)
    }
    expect(statusLine).toContain('the map\'s joined circles, choice 12 of pull request 159 as decision 18 answered it, are built on')
    expect(statusLine).toContain('only with the club pages on (`newClubs` and `newLook`); WS09 step 36, club photos, is built on') // moved by club photos (WS09 step 36)
    expect(prLine).toContain('the map\'s joined circles (decision 18, choice 12 of pull request 159) are built on `redesign/ws09-map-clusters`, cut from `main` at `e731bb5`, for a pull request of their own; WS09 step 36, club photos, is built on') // moved by club photos (WS09 step 36)
    const tail = statusLine.slice(statusLine.lastIndexOf('; ') + 2)
    expect(tail).toContain('the Clubs page on a narrow phone, the map\'s joined circles, step 36, are built.') // moved by club photos (WS09 step 36)
    expect(tail).toMatch(/\bbuilt\.$/)
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('tags its decision and departures, and adds no follow-up', () => {
    expect(tagged(decisions).map(head)).toEqual(['Clubs close together on the map join into one circle (WS09 map circles).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['Decision 18', 'Friday, November 27, 2026', 'choice 12', '(a)', '(b)', '`joinTouching`', '`drawMarks`', '`markId`', '"Circle: clubs close together"', 'no migration, no handler file and no server change']) expect(decision, piece).toContain(piece)
    expect(tagged(deviations).map(head)).toEqual([
      'An opened town\'s circle closes on a zoom out (WS09 map circles).', 'Circles opened are kept one for each press (WS09 map circles).',
      'A circle that holds the selected club stays open (WS09 map circles).', 'The new cases stand in a file of their own (WS09 map circles).',
    ])
    expect(tagged(deviations)[3]).toContain('`test/unit/club-directory-map-join.test.tsx`')
    expect(tagged(followUps)).toHaveLength(0)
    expect(bullet(block, '- **Follow-ups.**')).toContain('None added.')
  })

  it('keeps the plain-language rules in what the block and the entries wrote', () => {
    const checks = block.split('\n').findIndex((l) => l.startsWith('- Checks:'))
    const written = [block.split('\n').slice(0, checks).join('\n'), ...tagged(decisions), ...tagged(deviations)].join('\n')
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
