// test/unit/redesign-status-ws09-z-people.test.ts
//
// REDESIGN_STATUS.md records the rework of WS09 step 37 that decision 19
// asks for, the people who run a club stay, in one block straight before the
// four lists while it is the latest: "WS09 checkpoint Z: the people who run a
// club stay (step 37 reworked)". Like the other record tests of WS09, this
// file reads only the WS09 section, from its heading to the WS10 heading.
// Pinned here: the block's place and its parts in order; the two
// answers quoted as the decision gives them; the facts of each part against
// the files; every file it names, with the counts of its new and grown
// tests; the moved pins against the files that hold them; the sentences of
// the earlier blocks that were mended; the Status and PR lines; the tagged
// entries of the four lists; the Checks line's place; and the plain-language
// rules over what the block wrote. It counts no file of the whole tree and
// holds no line of another file by its number.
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
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored', 'assis' + 'tant'].join('|')})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(`${'@' + '@'}|${'_' + '_'}|${'%' + '[A-Z]'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}\\b|${'FIG' + 'URE'}|<<|>>`)
/** The words that would make a person a he. */
const HE = /\b(?:he|his|him)\b/i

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
const TAG = '(WS09 checkpoint Z: people).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const PREVIOUS = '### WS09 checkpoint Z: the review of the whole and its fixes'
const BLOCK = '### WS09 checkpoint Z: the people who run a club stay (step 37 reworked)'
const SECTION = '### Checkpoint Z: WS09 steps 37 and 38, the close'
const STEP37 = '### WS09 step 37: players are not tied to clubs'
const STEP38 = '### WS09 step 38: the browser matrix and the switch-on notes'
const LISTS = ['### WS09 decisions', '### WS09 deviations from the brief', '### WS09 verify items resolved', '### WS09 follow-ups']
const block = part(BLOCK)
const section = part(SECTION)
const step37 = part(STEP37)
const step38 = part(STEP38)
const decisions = part(LISTS[0])
const deviations = part(LISTS[1])
const verify = part(LISTS[2])
const followUps = ws09.includes(`\n${LISTS[3]}\n`) ? ws09.slice(ws09.indexOf(`\n${LISTS[3]}\n`) + 1) : ''
const lines = ws09.split('\n')
const statusLine = lines.find((l) => l.startsWith('**Status:**')) ?? ''
const prLine = lines.find((l) => l.startsWith('**PR:**')) ?? ''
const headings = lines.filter((l) => l.startsWith('### '))
const latest = headings[headings.indexOf(LISTS[0]) - 1] === BLOCK

const SELF = 'test/unit/redesign-status-ws09-z-people.test.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const writtenCount = (files: string, file: string) => Number(new RegExp(`\`${escape(file)}\` \\((\\d+)[:,)]`).exec(files)?.[1])
const MARK = 'moved by the people rework (WS09 checkpoint Z)'
const markedIn = (file: string) => read(file).split('\n').filter((l) => l.includes(`// ${MARK}`)).length

/**
 * A new test that gained cases after this block was written, with its count now; the block keeps the count it gave.
 * `test/integration/club-people.test.ts` gains one with Add past members (decision 103): the keeper's search leaves
 * out accounts that still carry the placeholder name. It gains another: a keeper who is not an LCA admin is answered
 * only the start of a twin's address.
 */
const GROWN_SINCE: Record<string, number> = { 'test/integration/club-people.test.ts': 26 }
/** Each new test with the count of its written cases, which its run gives too. */
const NEW_TESTS: Record<string, number> = {
  'test/integration/club-people.test.ts': 24,
  'test/unit/club-people-panel.test.tsx': 13,
  'test/unit/club-page-people.test.tsx': 4,
  'test/unit/my-region-club-people.test.tsx': 2,
  'test/unit/audit-log-club-people-label.test.tsx': 2,
}
/** The product files this change adds. */
const NEW_FILES = ['src/areas/clubs/clubPeople.ts', 'src/areas/clubs/components/ClubPeople.tsx', 'src/areas/clubs/components/ClubPeoplePanel.tsx']
const CHANGED = [
  'domain/clubs/pageWords.ts', 'domain/clubs/sections.ts', 'domain/contracts/clubPage.ts', 'domain/contracts/clubs.ts', 'functions/api/admin/clubs/[id].ts',
  'functions/api/admin/clubs/[id]/officers.ts', 'functions/api/admin/clubs/[id]/officers/[officerId].ts', 'functions/api/clubs/[id]/page.ts', 'functions/api/me/children/[id].ts',
  'functions/utils/clubs/memberView.ts', 'functions/utils/clubs/pageAnswer.ts', 'functions/utils/clubs/pageHtml.ts', 'src/areas/admin/components/AuditLogPanel.tsx', 'src/areas/clubs/api.ts',
  'src/areas/clubs/clubPage.ts', 'src/areas/clubs/components/ClubPage.tsx', 'src/areas/clubs/components/SectionNav.tsx', 'src/pages/AdminClubPage.tsx', 'src/pages/MyRegionClubPage.tsx',
  'src/pages/WorkspacePage.tsx',
]
/** The tests of other blocks that this change rewords, with their written cases, which it neither adds to nor takes from. */
const REWORDED: Record<string, number> = {
  'test/integration/club-permissions.test.ts': 50, 'test/integration/club-page.test.ts': 21, 'test/integration/club-page-route.test.ts': 12, 'test/integration/club-page-review-fixes.test.ts': 8,
  'test/integration/club-reports-region.test.ts': 6, 'test/unit/club-page-html.test.tsx': 11, 'test/unit/club-page-review-fixes.test.tsx': 14, 'test/unit/workspace-club-no-roster.test.tsx': 2,
  'test/unit/workspace-club-tile-width.test.tsx': 2,
}
/** The closed record tests with a pin moved by this change, and how many lines each marks. */
const MOVED: Record<string, number> = {
  'test/unit/redesign-status-ws09-step1.test.ts': 1,
  'test/unit/redesign-status-ws09-step21.test.ts': 1,
  'test/unit/redesign-status-ws09-step22.test.ts': 2,
  'test/unit/redesign-status-ws09-step26.test.ts': 2,
  'test/unit/redesign-status-ws09-x-takes-w-2.test.ts': 2,
  'test/unit/redesign-status-ws09-step37.test.ts': 5,
  'test/unit/redesign-status-ws09-step38.test.ts': 2,
}
/** The decision's own words, as the decisions file gives them. */
const WORDS_3 = '"b if they have any (none dont right now but it should be a feature we offer for more active clubs to manage it better"'
const WORDS_5 = '"b rework for the club managers to use it for the clubs people who are running the club instead of single members being associated with the club, etc"'

describe('REDESIGN_STATUS.md, the rework of step 37: the block', () => {
  it('sits once, straight after checkpoint Z\'s review, and before the four lists while it is the latest', () => {
    expect(block).not.toBe('')
    expect(ws09.split(`\n${BLOCK}\n`)).toHaveLength(2)
    expect(headings[headings.indexOf(PREVIOUS) + 1]).toBe(BLOCK)
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
  })

  it('opens with where it sits and what it is, and has every part, in order', () => {
    const opening = block.split('\n')[2] ?? ''
    for (const piece of ['decision 19', '`redesign/ws09-clubs-z`', '`a9dbcfe`', '`a475a73`', 'Saturday, November 28, 2026', 'pull request 160', 'no migration, no handler file and no switch']) {
      expect(opening, piece).toContain(piece)
    }
    const parts = [
      '- **What it builds and why.**', '- **What ships with the switches as they are.**', '- **What changes with `CLUB_PAGES_ON` and the club pages on.**', '- **The sentences mended.**', '- **Files.**',
      '- **Pins moved.**', '- **Judgement calls.**', '- **Follow-ups.**', '- **Branch.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    for (const p of parts) expect(block.split(`\n${p}`), p).toHaveLength(2)
    expect(bullet(block, '- **Judgement calls.**').split('\n').filter((l) => /^\s+- /.test(l)).length).toBeGreaterThanOrEqual(8)
  })

  it('quotes the two answers as the decision gives them, once each, and says what stays as built', () => {
    const why = bullet(block, '- **What it builds and why.**')
    expect(why).toContain(WORDS_3)
    expect(why).toContain(WORDS_5)
    expect(status.split(WORDS_3)).toHaveLength(2)
    expect(status.split(WORDS_5)).toHaveLength(2)
    for (const piece of ['Choice 1 (a)', 'choice 2 (a)', 'stand as built', 'Choice 3 (b)', 'Choice 5 (b)', '`canManageClub`', '`functions/utils/admin/permissions.ts`', 'No migration: `club_officers` stays as it is.']) {
      expect(why, piece).toContain(piece)
    }
    expect(read('functions/utils/admin/permissions.ts')).toContain('export async function canManageClub(')
  })

  it('has a Checks line in its place, once', () => {
    expect(block.split('\n').filter((l) => l.startsWith('- Checks:'))).toHaveLength(1)
    expect(block.trimEnd().split('\n').at(-1)?.startsWith('- Checks:')).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, the rework of step 37: the parts against the files', () => {
  it('says what ships with the switches as they are, and the one case behind no switch, against the file', () => {
    const ships = bullet(block, '- **What ships with the switches as they are.**')
    for (const piece of ['Nothing a person meets changes but one case', '`functions/api/me/children/[id].ts`', '`club_officers`', 'drawn only with `clubPagesOn()`']) expect(ships, piece).toContain(piece)
    const children = read('functions/api/me/children/[id].ts')
    expect(children.match(/DELETE FROM club_officers WHERE member_id = \?/g)).toHaveLength(2)
  })

  it('gives the officers\' endpoints as the files hold them', () => {
    const officers = read('functions/api/admin/clubs/[id]/officers.ts')
    const removal = read('functions/api/admin/clubs/[id]/officers/[officerId].ts')
    const endpoints = sub(block, '  - The officers\' endpoints')
    expect(endpoints).not.toBe('')
    for (const piece of [
      'no longer answer 410', '`id`, `member_id`, `role` and `full_name`', '`requireClubView`', '`?find=`', 'up to 10 members', '`{ id, full_name }`, ordered', '`no-store`', '2 to 100 characters',
      'an observer gets 403', 'walk-in rows and a guardian\'s child profiles are left out', '300 finds an hour', '`limit()`', '429 and 503 in words', 'the region\'s representative too',
      'in one statement', '"Choose a person and write their role."', '"The role must be 60 characters or fewer."', '"That person was not found. Search for them by name and choose them again."',
      '"That person already runs this club. Remove them first to change their role."', '"Club not found"', '"That person is not listed for this club. Reload the page."', '`officer_add` and `officer_remove`',
      '`OFFICERS_NOT_KEPT` is gone', '`find` is not read',
    ]) expect(endpoints, piece).toContain(piece)
    for (const constant of ['FIND_LIMIT = 10', 'FIND_MIN = 2', 'FIND_MAX = 100', 'FINDS_AN_HOUR_FROM_ONE_MEMBER = 300', '\'Cache-Control\': \'no-store\'', 'guardian_id IS NULL', 'WHERE NOT EXISTS']) {
      expect(officers, constant).toContain(constant)
    }
    for (const words of [
      'Choose a person and write their role.', 'The role must be 60 characters or fewer.', 'That person was not found. Search for them by name and choose them again.',
      'That person already runs this club. Remove them first to change their role.', 'Club not found', 'You have searched too many times this hour. Try again in an hour.',
    ]) expect(officers, words).toContain(words)
    expect(removal).toContain('That person is not listed for this club. Reload the page.')
    expect(officers).not.toContain('OFFICERS_NOT_KEPT')
    expect(removal).not.toContain('OFFICERS_NOT_KEPT')
  })

  it('gives the admin club answer, the new page\'s answer and the page as the files hold them', () => {
    const answer = sub(block, '  - The admin club answer')
    for (const piece of ['`officers` again', '`rosterKeptBack`', '`clubPersonSchema`', '`adminClubWithoutRosterResponseSchema`', '`adminClubAnswerSchema`', 'pending list', '`PENDING_COUNT` stays 104']) {
      expect(answer, piece).toContain(piece)
    }
    const contracts = read('domain/contracts/clubs.ts')
    expect(contracts).toContain('export const clubPersonSchema = z.strictObject({')
    expect(contracts).toContain('officers: z.array(clubPersonSchema),')
    expect(contracts).toContain('export const adminClubAnswerSchema = z.union([adminClubResponseSchema, adminClubWithoutRosterResponseSchema])')
    expect(read('functions/api/admin/clubs/[id].ts')).toContain('listClubPeople')
    const page = sub(block, '  - The new club page\'s answer')
    for (const piece of ['`people`', '`[{ role, name }]`', 'never an email or a member\'s id', 'even when empty', 'keeps `officers: []`', '`src/App.tsx`']) expect(page, piece).toContain(piece)
    expect(read('domain/contracts/clubPage.ts')).toContain('people: z.array(z.strictObject({ role: z.string(), name: z.string() })).optional(),')
    const answerCode = read('functions/utils/clubs/pageAnswer.ts')
    expect(answerCode).not.toMatch(/FROM club_officers/)
    expect(answerCode).toContain('await listPublicClubPeople(db, club.id)')
    expect(read('functions/utils/clubs/memberView.ts').match(/export async function listPublicClubPeople/g)).toHaveLength(1)
    expect(answerCode).toContain('...(people ? { people } : {}),')
    expect(read('functions/api/clubs/[id].ts')).toContain('officers')
    const drawn = sub(block, '  - The new club page,')
    for (const piece of ['"People who run the club"', 'id `people`', 'between News and Contact', 'only when the list is not empty', 'in plain HTML before Contact', '`PEOPLE_HEADING` and `PEOPLE_SECTION_ID`']) expect(drawn, piece).toContain(piece)
    const words = read('domain/clubs/pageWords.ts')
    expect(words).toContain('export const PEOPLE_HEADING = \'People who run the club\'')
    expect(words).toContain('export const PEOPLE_SECTION_ID = \'people\'')
    expect(read('src/areas/clubs/clubPage.ts')).toContain('export const DRAWN_SECTIONS = [\'about\', \'when_and_where\', \'events\', \'news\', \'photos\', \'people\', \'contact\'] as const') // moved by club photos (WS09 step 36)
    expect(read('functions/utils/clubs/pageHtml.ts')).toContain('...peopleHtml(answer), ...contactHtml()')
    expect(read('src/areas/clubs/components/ClubPage.tsx')).toContain('<ClubPeople id={SECTION_IDS.people} people={people} />')
  })

  it('gives the keepers\' panel, the Workspace and the audit log as the files hold them', () => {
    const panel = sub(block, '  - The keepers\' panel')
    for (const piece of [
      '`?tab=people`', 'in place of the Roster & officers tab', 'after News on a club\'s page in My region', 'a Remove that asks first in words', 'after two letters and a pause', 'leaving out anyone already listed',
      'at most 60 characters', 'every Add and Remove waits', 'else the heading', 'an LCA observer sees the list and no form', '`findClubPeopleCandidates`',
    ]) expect(panel, piece).toContain(piece)
    const words = read('src/areas/clubs/clubPeople.ts')
    for (const sentence of [
      'The people listed here show on the club\\\'s page with their role. Their email address is never shown on the club\\\'s page.',
      'No one is listed yet. Add the people who run this club, such as its president or its coach.',
    ]) {
      expect(words, sentence).toContain(sentence)
      expect(panel, sentence).toContain(sentence.replaceAll('\\\'', '\''))
    }
    expect(read('src/areas/clubs/api.ts')).toContain('export async function findClubPeopleCandidates(')
    const admin = read('src/pages/AdminClubPage.tsx')
    expect(admin).toContain('label: \'People who run the club\'')
    expect(admin).toContain('<ClubPeoplePanel clubId={club.id} people={officers}')
    expect(read('src/pages/MyRegionClubPage.tsx')).toContain('{ id: \'people\', label: PEOPLE_HEADING }')
    const workspace = sub(block, '  - The Workspace\'s My club tab')
    for (const piece of ['"People who run the club"', '`/admin/clubs/<id>?tab=people`', '`grid gap-4 sm:grid-cols-2`', 'today\'s three']) expect(workspace, piece).toContain(piece)
    const page = read('src/pages/WorkspacePage.tsx')
    expect(page).toContain('to={keepersOn() ? `${editTo}?tab=people` : `/admin/clubs/${club.id}?tab=people`}')
    expect(page).toContain('<div className={clubPagesOn() ? \'grid gap-4 sm:grid-cols-2\' : \'grid gap-4 sm:grid-cols-3\'}>')
    const audit = sub(block, '  - The audit log')
    for (const piece of ['"Added a person who runs a club"', '"Removed a person who runs a club"', '`FEATURES`']) expect(audit, piece).toContain(piece)
    const log = read('src/areas/admin/components/AuditLogPanel.tsx')
    expect(log).toContain('Added a person who runs a club')
    expect(log).toContain('Removed a person who runs a club')
  })

  it('leaves the contracts\' pending list and the handlers as they were, while it is the latest', () => {
    if (!latest) return
    const pending = read('test/unit/contracts-pending.ts')
    for (const line of ['GET admin/clubs/[id]/officers', 'POST admin/clubs/[id]/officers', 'DELETE admin/clubs/[id]/officers/[officerId]']) expect(pending, line).toContain(`'${line}'`)
    expect(existsSync(join(ROOT, 'functions/api/admin/clubs/[id]/officers.ts'))).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, the rework of step 37: the files, the pins and the mended sentences', () => {
  it('names every file it adds and changes, each new test with its count, and the tests it rewords', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [...NEW_FILES, ...CHANGED, ...Object.keys(NEW_TESTS), ...Object.keys(REWORDED), SELF, 'REDESIGN_STATUS.md', 'test/unit/fixtures/api-added-since-split.json']) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    for (const [file, count] of Object.entries(NEW_TESTS)) {
      expect(writtenCount(files, file), file).toBe(count)
      expect(casesIn(file), file).toBe(GROWN_SINCE[file] ?? count)
    }
    expect(writtenCount(files, SELF)).toBe(casesIn(SELF))
    expect(files).toContain('`test/unit/admin-club-page-no-roster.test.tsx` (9 to 13: ')
    expect(casesIn('test/unit/admin-club-page-no-roster.test.tsx')).toBe(9)
    expect(files).toContain('`test/unit/club-page-helpers.test.ts` (30 to 31 as written: ')
    expect(casesIn('test/unit/club-page-helpers.test.ts')).toBe(31)
    for (const [file, count] of Object.entries(REWORDED)) {
      expect(files, file).toContain(`\`${file}\` (${count})`)
      expect(casesIn(file), file).toBe(count + (file === 'test/integration/club-page-route.test.ts' ? 3 : 0)) // moved by club photos (WS09 step 36): club-page-route holds three cases more
    }
    expect((JSON.parse(read('test/unit/fixtures/api-added-since-split.json')) as { exports: Record<string, string> }).exports).toHaveProperty('findClubPeopleCandidates', 'clubs')
    const untouched = files.slice(files.indexOf('Not touched:'))
    for (const name of ['test/unit/contracts-pending.ts', 'migrations/', 'wrangler.toml', 'src/lib/features.ts', 'functions/utils/clubs/pages.ts', 'src/pages/YourClubPage.tsx', 'src/pages/AdminPage.tsx']) {
      expect(untouched, name).toContain(`\`${name}\``)
    }
  })

  it('lists each moved pin by its file, and each file marks its lines with the comment', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const [file, count] of Object.entries(MOVED)) {
      expect(pins, file).toContain(`\`${file}\``)
      expect(existsSync(join(ROOT, file)), file).toBe(true)
      expect(markedIn(file), file).toBe(count)
    }
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
  })

  it('mends the sentences of step 37, checkpoint Z\'s section and step 38 that the rework made false, and keeps the pins that hold the rest', () => {
    const mended = bullet(block, '- **The sentences mended.**')
    for (const piece of ['As first built', 'Owed before newClubs goes on', 'the switch-on note for `newClubs`', 'the list of choices put up for decision', '"The tile row"', 'The roster\'s removal and the pairing rule stay true as written.']) expect(mended, piece).toContain(piece)
    expect(step37.split('\n')[2]).toContain('Decision 19 reworked the officers part afterwards')
    for (const label of ['What the step builds', 'The admin club page', 'The three endpoints', 'The admin club answer', 'The Workspace\'s counts']) {
      expect(bullet(step37, `- **${label}.**`), label).toMatch(/^- \*\*[^*]+\*\* As first built, /)
    }
    expect(bullet(step37, '- **Both states.**')).toContain('As first built, with the constant set and the club pages on, the roster and the officers are gone')
    expect(bullet(step37, '- **Owed in held files.**')).toContain('reads "and the people who run the club" in place of "and officers" with the club pages on')
    const owed = bullet(step37, '- **Owed before newClubs goes on.**')
    expect(owed).toContain('answered since, by decision 19')
    expect(owed).toContain('it still carries none; the new club page shows the people who run the club by role and name')
    expect(section).toContain('but for the one case the block ' + `"${BLOCK.slice(4)}"` + ' names')
    expect(bullet(section, '- **The steps.**')).toContain('the roster endpoint answering 410 in words')
    expect(bullet(section, '- **What the merge carries.**')).toContain('the 410 of `functions/api/admin/clubs/[id]/roster.ts`; the admin club answer without its roster')
    expect(bullet(section, '- **The switch-on note for newClubs.**')).toContain('the Workspace\'s two counts becoming one count of them')
    const asked = bullet(section, '- **What is asked.**').split('\n').filter((l) => /^ {2}\d+\. /.test(l))
    expect(asked).toHaveLength(7)
    expect(asked[0]).toContain('decision 19, which answers choice 1 (a) for the roster and keeps the officers')
    expect(asked[2]).toContain('choice 3 (b) of decision 19')
    expect(asked[4]).toContain('choice 5 (b) of decision 19')
    expect(bullet(step38, '- **The tile row.**')).toMatch(/^- \*\*The tile row\.\*\* As first built, /)
    expect(entries(decisions).find((l) => l.startsWith('- **The Workspace\'s tile row follows what is drawn (WS09 step 38).**'))).toContain('Since the people rework (decision 19) the row holds two tiles')
    expect(entries(decisions).find((l) => l.startsWith('- **Players are not tied to clubs, with the club pages (WS09 step 37).**'))).toContain('as first built it took the officers away too, which decision 19 reworked')
    expect(entries(deviations).find((l) => l.startsWith('- **The roster kept back still said (WS09 step 37).**'))).toContain('the officers being back in it since decision 19')
    expect(entries(deviations).find((l) => l.startsWith('- **The Workspace\'s two counts (WS09 step 37).**'))).toContain('one count of the people who run the club taking their place since decision 19')
  })
})

describe('REDESIGN_STATUS.md, the rework of step 37: the Status and PR lines and the lists', () => {
  it('gives the Status and PR lines a clause each and says what has merged, keeping the older clauses', () => {
    const merges = 'checkpoint W merged into `main` as pull request 154, `bc8d971`, and the question marks\' words as pull request 151, `075e5a2`, both on Sat, Nov 28, 2026, checkpoint X as pull request 158, `b6f8cb2`, and checkpoint Y as pull request 159, `ff9ec03`, both on Tue, Dec 1, 2026, the two dashes on today\'s Clubs page as pull request 162, `d1e5795`, and the tests\' temporary folders as pull request 161, `a475a73`, the same day, and checkpoint Z, holding `main` at `a475a73`, waits in draft pull request 160, its merge decided (decision 19), so the clauses of this line that say they wait stand as they were written before those merges;'
    for (const line of [statusLine, prLine]) {
      expect(line.split(merges), line.slice(0, 12)).toHaveLength(2)
      expect(line).not.toContain('checkpoint Y, holding `main` at `e99d0f2`')
    }
    expect(statusLine).toContain('WS09 step 37 reworked, the people who run a club stay, as decision 19 asks, is built on `redesign/ws09-clubs-z`')
    expect(prLine).toContain('the rework of step 37, the people who run a club staying (decision 19), is built on `redesign/ws09-clubs-z` and goes with checkpoint Z;')
    expect(statusLine).toContain('takes the admin club page\'s Roster & officers tab, the roster endpoint, the roster of the admin club answer, the officers of today\'s public club answer')
    expect(statusLine).not.toContain('the roster and officers endpoints, the two lists of the admin club answer')
    const tail = statusLine.slice(statusLine.lastIndexOf('; ') + 2)
    expect(tail).toContain('checkpoint Z\'s review and its fixes, step 37 reworked, the answers')
    expect(tail).toMatch(/\bbuilt\.$/)
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('tags its decision, deviations, verify item and follow-ups', () => {
    expect(tagged(decisions).map(head)).toEqual([
      'The people who run a club stay, kept by the three keepers, chosen from members by name (WS09 checkpoint Z: people).',
      'Members who share a full name are told apart by their email, on the keepers\' pages alone (WS09 checkpoint Z: people).',
    ])
    const sameName = tagged(decisions)[1]
    for (const piece of ['Tuesday, December 1, 2026', 'in parentheses', 'on the keepers\' pages only', 'the public club page shows the name alone', 'greyed-out Remove', 'every other view-only page']) {
      expect(sameName, piece).toContain(piece)
    }
    expect(read('functions/api/admin/clubs/[id]/officers.ts')).toContain('THEN m.email END AS email')
    expect(read('functions/api/admin/clubs/[id]/officers.ts')).toContain('AND t.guardian_id IS NULL AND t.id != ?) > 1')
    expect(sub(block, '  - The officers\' endpoints')).toContain('The searching keeper\'s own account is never counted as a twin')
    expect(sub(block, '  - The new club page\'s answer')).toContain('A row whose member is a child\'s profile or a walk-in row is left out of `people`')
    expect(read('functions/utils/clubs/memberView.ts')).toContain('WHERE co.club_id = ? AND m.guardian_id IS NULL AND m.role != \'guest\'')
    expect(bullet(section, '- **The switch-on note for newClubs.**')).toContain('A keeper can list any member among the people who run a club on its public page, and the person is not told')
    expect(read('src/areas/clubs/components/ClubPeoplePanel.tsx')).toContain('`${member.full_name} (${member.email})`')
    expect(tagged(deviations).map(head)).toEqual([
      'The brief\'s YourClubPage (WS09 checkpoint Z: people).', 'The page contract is in clubPage.ts (WS09 checkpoint Z: people).', 'Guests and children refused (WS09 checkpoint Z: people).',
      'No contracts for the officers endpoints (WS09 checkpoint Z: people).', 'The audit labels read the switches directly (WS09 checkpoint Z: people).', 'The search is bounded (WS09 checkpoint Z: people).',
      'A child\'s removal clears the child\'s officer rows, behind no switch (WS09 checkpoint Z: people).',
    ])
    expect(tagged(verify).map(head)).toEqual(['Which answer the new club page reads (WS09 checkpoint Z: people).'])
    expect(tagged(followUps).map(head)).toEqual([
      'A child\'s removal can still fail on an audit row (WS09 checkpoint Z: people).', 'The new club form\'s sentence (WS09 checkpoint Z: people).',
      'The search\'s case-blind match covers A to Z only (WS09 checkpoint Z: people).', 'A second account can still match a name (WS09 checkpoint Z: people).',
    ])
    const followUpEntries = tagged(followUps).join('\n')
    for (const piece of ['decision 95', '`src/pages/AdminPage.tsx`', 'A to Z alone', 'mask the address', 'count only accounts older than the search']) expect(followUpEntries, piece).toContain(piece)
    // The aside's two follow-ups stay last, as its own record test holds them, so these four stand just before them.
    expect(entries(followUps).at(-6)?.startsWith('- **A child\'s removal can still fail')).toBe(true)
    expect(tagged(verify).join('\n')).toContain('`src/pages/ClubDetailPage.tsx`')
    if (latest) expect(read('src/App.tsx')).toContain('? <Route path="/clubs/:id" element={<ClubListingPage />} />')
  })

  it('keeps the plain-language rules in what the block and the entries wrote', () => {
    const written = [block, ...tagged(decisions), ...tagged(deviations), ...tagged(verify), ...tagged(followUps)].join('\n')
    for (const [name, rule] of [['dashes', DASHES], ['working words', BANNED], ['tools', TOOLS], ['bare letters', BARE], ['old initials', OLD_INITIALS], ['unfilled', UNFILLED], ['he', HE]] as const) {
      expect(name === 'working words' || name === 'bare letters' || name === 'he' ? proseOf(written) : written, name).not.toMatch(rule)
    }
    for (const date of written.matchAll(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 2026\b/g)) {
      expect(written.slice(Math.max(0, date.index - 12), date.index), date[0]).toMatch(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), $/)
    }
    expect(proseOf(block)).not.toMatch(/\bK\b/)
    expect(read(SELF)).not.toMatch(DASHES)
    const files = Object.keys(NEW_TESTS).map((f) => read(f)).join('\n')
    expect(files).not.toMatch(DASHES)
    expect(files).not.toMatch(OLD_INITIALS)
  })
})
