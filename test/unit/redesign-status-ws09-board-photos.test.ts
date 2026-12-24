// test/unit/redesign-status-ws09-board-photos.test.ts
//
// REDESIGN_STATUS.md records the change that decision 19 asks for on pictures
// for the people on the governance page, a seat holder puts up their own Board
// page photo, in one block straight before the four lists while it is the
// latest: "WS09: seat holders put up their own Board page photo (decision
// 19)". Like the other record tests of WS09, this file reads only the WS09
// section, from its heading to the WS10 heading. Pinned here: the block's
// place and its parts in order; the decision's words quoted in the block and
// in its entry; the facts of each part against the files; every file it
// names, with the counts of its new and changed tests; the moved pins against
// the files that hold them; the Status and PR lines; the tagged entries of
// the four lists; the Checks line's place; and the plain-language rules over
// what the block wrote. It counts no file of the whole tree and holds no line
// of another file by its number.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'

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
const UNFILLED = new RegExp(`@${'@'}|${'_' + '_'}|${'%' + '[A-Z]'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}\\b|${'FIG' + 'URE'}|<<|>>|N_${'CASES'}|${'CASES' + '-TO-'}|${'PINS' + '-TO-'}`)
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
const TAG = '(WS09 board photos).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const PREVIOUS = '### WS09: LCA Observers create tournaments (decision 18)'
const BLOCK = '### WS09: seat holders put up their own Board page photo (decision 19)'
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


const SELF = 'test/unit/redesign-status-ws09-board-photos.test.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const writtenCount = (files: string, file: string) => Number(new RegExp(`\`${escape(file)}\` \\((\\d+)[:,) ]`).exec(files)?.[1])
const MARK = 'moved by the Board page photos (decision 19)'
const markedIn = (file: string) => read(file).split('\n').filter((l) => l.includes(`// ${MARK}`)).length

/** Each new test with the count of its written cases. */
const NEW_TESTS: Record<string, number> = {
  'test/integration/contracts/board-my-photo.test.ts': 18,
  'test/unit/board-photo-card.test.tsx': 11,
  'test/unit/board-photos-switch.test.ts': 4,
}
/** A new test's cases today, where later work has added to it: moved by the Board page bios (boardBios), four cases for the bio box beside the photo card. */
const GROWN: Record<string, number> = {
  'test/unit/board-photo-card.test.tsx': 15,
}
/** The tests this change changes in place, with their written cases, which it neither adds to nor takes from. */
const CHANGED_TESTS: Record<string, number> = {
  'test/integration/officer-photos.test.ts': 2,
  'test/unit/features.test.ts': 2,
}
const NEW_PRODUCT = ['domain/contracts/board.ts', 'functions/utils/admin/officerPhoto.ts', 'functions/utils/boardPhotos.ts', 'src/areas/governance/components/BoardPhotoCard.tsx']
const CHANGED_PRODUCT = [
  'domain/contracts/index.ts', 'domain/contracts/registry.ts', 'functions/api/admin/officer-photo.ts', 'functions/api/board/my-seats.ts', 'functions/api/officer-photos/[key].ts',
  'functions/utils/admin/audit.ts', 'src/areas/admin/components/AuditLogPanel.tsx', 'src/areas/governance/api.ts', 'src/lib/features.ts', 'src/pages/DashboardPage.tsx',
]
/** The closed record tests with a pin moved by this change, and how many lines each marks. */
const MOVED: Record<string, number> = {
  'test/unit/redesign-status-ws02-step2.test.ts': 2,
  'test/unit/redesign-status-ws16-later.test.ts': 1,
  'test/unit/redesign-status-ws09-step1.test.ts': 2,
}
/** The decision's own words, as the decisions file gives them. */
const WORDS = '"4. a, a"'
const GLOSS = 'pictures for the people on the governance page: a box on each person\'s own Profile page, for those who hold a seat listed there; a new picture shows at once, and LCA admins can still replace or remove it'

describe('REDESIGN_STATUS.md, the Board page photos: the block', () => {
  it('sits once, straight after the Observers\' block, and before the four lists while it is the latest', () => {
    expect(block).not.toBe('')
    expect(ws09.split(`\n${BLOCK}\n`)).toHaveLength(2)
    expect(headings.indexOf(BLOCK)).toBe(headings.indexOf(PREVIOUS) + 1)
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
  })

  it('opens with where it sits and what it is, and has every part, in order', () => {
    const opening = block.split('\n')[2] ?? ''
    for (const piece of ['decision 19', '`redesign/board-photos`', '`4e2bc5e`', '`6aa41ee`', 'My Profile', 'no migration and no new handler file']) expect(opening, piece).toContain(piece)
    const parts = [
      '- **What it builds and why.**', '- **What ships with the switch off.**', '- **What changes with `BOARD_PHOTOS_SELF_ON` and `boardPhotosSelf` on.**', '- **Choices made.**',
      '- **Departures.**', '- **Files.**', '- **Pins moved.**', '- **Follow-ups.**', '- **Branch.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    for (const p of parts) expect(block.split(`\n${p}`), p).toHaveLength(2)
    expect(bullet(block, '- **What changes with `BOARD_PHOTOS_SELF_ON` and `boardPhotosSelf` on.**').split('\n').filter((l) => /^\s+- /.test(l))).toHaveLength(4)
    expect(bullet(block, '- **Choices made.**').split('\n').filter((l) => /^\s+- /.test(l))).toHaveLength(6)
  })

  it('quotes the decision\'s words in the block and in its entry, and says what came before it', () => {
    const why = bullet(block, '- **What it builds and why.**')
    expect(why).toContain(WORDS)
    expect(why).toContain(GLOSS)
    expect(block.split(WORDS)).toHaveLength(2)
    expect(tagged(decisions)[0]).toContain(WORDS)
    for (const piece of ['Saturday, November 28, 2026', '`functions/api/admin/officer-photo.ts`', '`POST /api/board/my-seats`', '`officers/member-<id>.jpg`', '`CLUB_LOGOS`', '`members.photo_url`', '`?v=`']) {
      expect(why, piece).toContain(piece)
    }
  })

  it('has a Checks line in its place, once, to be filled with the full check\'s figures', () => {
    expect(block.split('\n').filter((l) => l.startsWith('- Checks:'))).toHaveLength(1)
    expect(block.trimEnd().split('\n').at(-1)?.startsWith('- Checks:')).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, the Board page photos: the parts against the files', () => {
  it('says what the switch off does, against the constant, the switch and the serve, with both now on', () => {
    const ships = bullet(block, '- **What ships with the switch off.**')
    for (const piece of ['One header and nothing else', '`BOARD_PHOTOS_SELF_ON`', '`boardPhotosSelf`', 'is false', '404', '`X-Content-Type-Options: nosniff`', '`functions/api/officer-photos/[key].ts`']) {
      expect(ships, piece).toContain(piece)
    }
    expect(read('functions/utils/boardPhotos.ts')).toContain('export const BOARD_PHOTOS_SELF_ON = true')
    expect(read('src/lib/features.ts')).toMatch(/boardPhotosSelf: true,/)
    expect(read('functions/api/officer-photos/[key].ts')).toContain("'X-Content-Type-Options': 'nosniff'")
    expect(read('functions/api/board/my-seats.ts')).toContain("if (!BOARD_PHOTOS_SELF_ON) return errorResponse('Not found', 404)")
  })

  it('gives the endpoint, the box, the Board page and the admins as the code holds them', () => {
    const on = bullet(block, '- **What changes with `BOARD_PHOTOS_SELF_ON` and `boardPhotosSelf` on.**')
    const endpoint = sub(on, '  - The endpoint.')
    const handler = read('functions/api/board/my-seats.ts')
    for (const piece of ['401', '403', 'Only a member who holds a seat listed on the Board page can put up a photo there. Ask an LCA admin if you need help.', '413', 'first bytes are a JPEG\'s', '`{ photoUrl }`', '`{ success: true }`']) {
      expect(endpoint, piece).toContain(piece)
    }
    expect(handler).toContain('Only a member who holds a seat listed on the Board page can put up a photo there. Ask an LCA admin if you need help.')
    expect(handler).toContain('OFFICER_PHOTO_MAX_BYTES')
    expect(handler).toContain('looksLikeJpeg(upload.body)')
    const box = sub(on, '  - The box.')
    for (const piece of ['"Your photo on the Board page"', '`DashboardPage`', '`BoardPhotoCard`', 'Upload', '"Yes, remove it"', '"Keep it"', '"See the Board page"']) expect(box, piece).toContain(piece)
    const card = read('src/areas/governance/components/BoardPhotoCard.tsx')
    for (const words of ['Your photo on the Board page', 'Yes, remove it', 'Keep it', 'See the Board page', 'Choose a photo']) expect(card, words).toContain(words)
    expect(read('src/pages/DashboardPage.tsx')).toContain('FEATURES.boardPhotosSelf && seats.length > 0 && member')
    expect(sub(on, '  - LCA admins.')).toContain('`?member=<id>`')
  })

  it('gives the choices as the code and the tests hold them', () => {
    const choices = bullet(block, '- **Choices made.**')
    for (const piece of [
      'One photo for each person, shown for every seat they hold', '`?member=`', 'The member\'s own audit rows, while the admin path writes none', '`board_photo_self_added`', '`board_photo_self_removed`',
      'A seat holder of any role', 'six roles tried', 'an LCA Observer who holds a listed seat is let in', 'Removal is for any member\'s own photo, seat or no seat', 'makes no call to the bucket and writes no audit row',
      '`functions/utils/admin/officerPhoto.ts`', '"Expected an image upload" 400', '"Empty upload" 400', '"Image too large" 413', '`domain/contracts/board.ts`', '`domain/contracts/registry.ts`', '`test/unit/contracts-pending.ts`',
    ]) expect(choices, piece).toContain(piece)
    const handler = read('functions/api/board/my-seats.ts')
    expect(handler).toContain("action: 'board_photo_self_added'")
    expect(handler).toContain("action: 'board_photo_self_removed'")
    expect(read('functions/utils/admin/audit.ts')).toContain("| 'board_photo_self_added'")
    // The photo's POST and DELETE write no audit row; the bio's PUT after them, added by the Board page bios (boardBios), does.
    const photoHandlers = read('functions/api/admin/officer-photo.ts')
    expect(photoHandlers.slice(photoHandlers.indexOf('export const onRequestPost'), photoHandlers.indexOf('export const onRequestPut'))).not.toContain('recordAdminAction')
    const admin = read('functions/api/admin/officer-photo.ts')
    for (const words of ['Expected an image upload', 'Empty upload', 'Image too large']) expect(admin, words).toContain(words)
    const contracts = read('domain/contracts/registry.ts')
    expect(contracts).toContain('POST: { response: boardPhotoSavedResponseSchema }')
    expect(contracts).toContain('DELETE: { response: boardPhotoRemovedResponseSchema }')
    const tests = read('test/integration/contracts/board-my-photo.test.ts')
    for (const piece of ['lets a seat holder of any role put up their own photo, an LCA Observer among them', 'refuses a %s who holds no seat', 'writes no audit row', 'own photo alone, never another member']) expect(tests, piece).toContain(piece)
  })

  it('lists its departures, each as a tagged entry of the lists below, against the files', () => {
    const departures = bullet(block, '- **Departures.**')
    for (const piece of ['Three', '"(WS09 board photos)"', '`functions/api/board/my-seats.ts`', '`holdsListedSeat`', '`test/unit/redesign-status-ws16-p2-unlisted-seat.test.ts`', '`is_listed`', '`actionMeta`', '`ACTION_META`']) {
      expect(departures, piece).toContain(piece)
    }
    expect(read('functions/utils/admin/officerPhoto.ts')).toContain('export async function holdsListedSeat')
    expect(read('functions/api/board/my-seats.ts')).not.toContain('is_listed')
    const panel = read('src/areas/admin/components/AuditLogPanel.tsx')
    expect(panel.indexOf('const OWN_PHOTO_META')).toBeGreaterThan(panel.indexOf('function actionMeta'))
    expect(panel).toContain('Put up own Board page photo')
    expect(panel).toContain('Removed own Board page photo')
  })
})

describe('REDESIGN_STATUS.md, the Board page photos: the files and the pins', () => {
  it('names every file it adds and changes, each test with its count', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [...NEW_PRODUCT, ...CHANGED_PRODUCT, ...Object.keys(NEW_TESTS), ...Object.keys(CHANGED_TESTS), 'test/unit/fixtures/api-added-since-split.json', SELF, 'REDESIGN_STATUS.md']) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    for (const [file, count] of Object.entries(NEW_TESTS)) {
      expect(writtenCount(files, file), file).toBe(count)
      expect(casesIn(file), file).toBe(GROWN[file] ?? count)
    }
    expect(files).toContain(`\`${SELF}\` (the record test of this block)`)
    for (const [file, count] of Object.entries(CHANGED_TESTS)) {
      expect(files, file).toContain(`\`${file}\` (${count} as written and ${count} before`)
      expect(casesIn(file), file).toBe(count)
    }
    const untouched = files.slice(files.indexOf('Not touched:'))
    for (const name of ['migrations/', 'functions/db/schema.ts', 'functions/api/board/seats.ts', 'test/a11y/builds.spec.ts', 'wrangler.toml']) expect(untouched, name).toContain(`\`${name}\``)
    expect(read('functions/api/board/my-seats.ts')).toContain('export const onRequestPost')
    expect(read('test/unit/fixtures/api-added-since-split.json')).toContain('"uploadMyBoardPhoto": "governance"')
    expect(read('src/areas/governance/api.ts')).toContain('export async function removeMyBoardPhoto')
  })

  it('lists each moved pin by its file, and each file marks it', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const [file, count] of Object.entries(MOVED)) {
      expect(pins, file).toContain(`\`${file}\``)
      expect(markedIn(file), file).toBe(count)
    }
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
    expect(pins).toContain('`mailSendWiden` and `mailLater` notes')
    const count = read('test/unit/redesign-status-ws02-step2.test.ts')
    // Moved to 52 by the tournament announcements' page switch, then to 53 by change F's mailAsk, then to 54 by club photos, then to 55 by Add past members (decision 103), then to 56 by familyView, a parent switching to a child's page (decision 104).
    expect(count).toContain("it('holds 97 switches, and the eighteen") // moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by Group email's stop (groupEmailStop), then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings
    expect(count).toContain('expect(declared).toHaveLength(134)') // moved by jobRuns, scheduledChanges and wellnessView, after moved by newsLeadCard, after moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by the name parts, then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the mail archive (mailArchive)
    expect(count).toContain('expect(Object.keys(FEATURES)).toHaveLength(134)') // moved by jobRuns, scheduledChanges and wellnessView, after moved by newsLeadCard, after moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by the name parts, then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the mail archive (mailArchive)
    expect(read('test/unit/redesign-status-ws16-later.test.ts')).toContain("toContain('holds 97 switches')") // moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by Group email's stop (groupEmailStop), then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings
    expect(Object.keys(FEATURES)).toHaveLength(134) // moved by jobRuns, scheduledChanges and wellnessView, after moved by newsLeadCard, after moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by the name parts, then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the mail archive (mailArchive)
  })
})

describe('REDESIGN_STATUS.md, the Board page photos: the Status and PR lines and the lists', () => {
  it('gives the Status and PR lines a clause each, keeping the older clauses and the tail', () => {
    for (const line of [statusLine, prLine]) {
      for (const piece of ['`redesign/board-photos`', '`4e2bc5e`', '`6aa41ee`', 'decision 19']) expect(line, piece).toContain(piece)
    }
    expect(statusLine).toContain('the seat holders\' own Board page photo, decision 19\'s answer to "4. a, a", is built on')
    expect(statusLine).toContain('with one header on the public serve the only change while they are off; the Observers\' creation of tournaments')
    expect(prLine).toContain('the seat holders\' own Board page photo (decision 19) is built on `redesign/board-photos`')
    expect(prLine).toContain('for a pull request of its own; the Observers\' creation of tournaments (decision 18) is built on')
    expect(statusLine.slice(statusLine.lastIndexOf('; ') + 2)).toMatch(/\bbuilt\.$/)
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('tags its decision, departures and follow-ups, in the places the other records hold their ends', () => {
    expect(tagged(decisions).map(head)).toEqual(['Seat holders put up their own Board page photo (WS09 board photos).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['Decision 19', 'Saturday, November 28, 2026', '`BOARD_PHOTOS_SELF_ON`', '`boardPhotosSelf`', '`POST` and `DELETE` on `/api/board/my-seats`', '`X-Content-Type-Options: nosniff`', 'no migration and no new handler file']) {
      expect(decision, piece).toContain(piece)
    }
    expect(tagged(deviations).map(head)).toEqual([
      'The methods are on an existing handler (WS09 board photos).', 'The listed-seat check is in the shared helper (WS09 board photos).',
      'The audit labels are placed after `actionMeta` (WS09 board photos).',
    ])
    expect(tagged(followUps).map(head)).toEqual([
      'The browser accessibility builds do not turn `boardPhotosSelf` on (WS09 board photos).', 'A photo stays in the bucket when a term ends (WS09 board photos).',
      'The admin upload checks the declared type only (WS09 board photos).',
    ])
    expect(bullet(block, '- **Follow-ups.**')).toContain('Three, in the lists below')
    // The switch is on since its switch-on change, which added it to the spec's SHIPPED_ON, its one line there.
    expect(read('test/a11y/builds.spec.ts').match(/boardPhotosSelf/g)).toEqual(['boardPhotosSelf'])
    expect(read('test/a11y/builds.spec.ts')).toMatch(/^const SHIPPED_ON = \[[^\]]*'boardPhotosSelf'[^\]]*\]$/m)
    // The Observers' two follow-ups, the people rework's four and the aside's two stay last, as their own record tests hold them.
    const all = entries(followUps)
    expect(all.at(-6)?.startsWith('- **A child\'s removal can still fail')).toBe(true)
    expect(all.at(-7)?.startsWith('- **The Members page\'s help line says nothing')).toBe(true)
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
