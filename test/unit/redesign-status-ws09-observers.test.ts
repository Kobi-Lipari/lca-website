// test/unit/redesign-status-ws09-observers.test.ts
//
// REDESIGN_STATUS.md records the change that decision 18 asks for on "LCA
// Observers and tournaments", an LCA Observer creates tournaments and runs the
// ones they created, in one block straight before the four lists while it is
// the latest: "WS09: LCA Observers create tournaments (decision 18)". Like the
// other record tests of WS09, this file reads only the WS09 section, from its
// heading to the WS10 heading. Pinned here: the block's place and its parts in
// order; the decision's words quoted in the block and in its entry; the facts
// of each part against the files; every file it names, with the counts of its
// new and rewritten tests; the moved pins against the files that hold them; the
// sentences of WS08's section that were given a closing clause; the Status and
// PR lines; the tagged entries of the four lists; the Checks line's place; and
// the plain-language rules over what the block wrote. It counts no file of the
// whole tree and holds no line of another file by its number.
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
const TAG = '(WS09 observers).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const PREVIOUS = '### WS09: clubs close together join into one circle (choice 12 of pull request 159)'
const BLOCK = '### WS09: LCA Observers create tournaments (decision 18)'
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

const SELF = 'test/unit/redesign-status-ws09-observers.test.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const writtenCount = (files: string, file: string) => Number(new RegExp(`\`${escape(file)}\` \\((\\d+)[:,) ]`).exec(files)?.[1])
const MARK = 'moved by the Observers\' creation (decision 18)'
const markedIn = (file: string) => read(file).split('\n').filter((l) => l.includes(`// ${MARK}`)).length

/** Each new test with the count of its written cases, which its run gives too. */
const NEW_TESTS: Record<string, number> = {
  'test/integration/observer-creates.test.ts': 13,
  'test/unit/observer-creates-pages.test.tsx': 8,
  'test/unit/observer-creation-grant.test.ts': 5,
}
/** The tests this change changes in place, with their written cases, which it neither adds to nor takes from. */
const CHANGED_TESTS: Record<string, number> = {
  'test/integration/contracts/me-creation.test.ts': 19,
  'test/integration/creation-grant.test.ts': 31,
  'test/integration/creation-pages-replay.test.ts': 4,
  'test/integration/entry-fees-edges.test.ts': 32,
  'test/integration/tournament-create-edges.test.ts': 11,
  'test/integration/tournament-create-rules.test.ts': 2,
  'test/integration/tournament-create.test.ts': 40,
  'test/integration/tournament-delete-edges.test.ts': 14,
}
const CHANGED = ['functions/utils/events/creation.ts', 'src/pages/AdminPage.tsx', 'domain/events/creation.ts']
/** The six tests that held that a seat holder whose term ended has no grant, each with the file that holds it. */
const SWAPPED: ReadonlyArray<readonly [string, string]> = [
  ['test/integration/creation-grant.test.ts', 'reads the grant as the member is now: a role taken away or a term ended takes the grant with it'],
  ['test/integration/creation-grant.test.ts', 'reads the grant the creator holds now, not the one they created with'],
  ['test/integration/entry-fees-edges.test.ts', 'the president whose term has ended is refused a raise on the event the president created and directs, and a new term gives it back'],
  ['test/integration/tournament-create-edges.test.ts', 'with the constant set, a term on the President seat that ends between two creates takes the second, and one that starts between them gives it'],
  ['test/integration/tournament-create-edges.test.ts', 'with the constant set, a current term on another seat, the Vice President\\\'s, gives no create'],
  ['test/integration/tournament-delete-edges.test.ts', 'the president\\\'s right goes with the term on the seat: refused once the term ends, the draft and its rows kept, and let through again with a new term'],
]
/** The closed record tests with a pin moved by this change, and how many lines each marks. */
const MOVED: Record<string, number> = { 'test/unit/redesign-status-ws09-step1.test.ts': 2 }
/** The decision's own words, as the decisions file gives them. */
const WORDS = '"1. LCA Observers and tournaments : a"'

describe('REDESIGN_STATUS.md, the Observers\' creation: the block', () => {
  it('sits once, straight after the map circles, and before the four lists while it is the latest', () => {
    expect(block).not.toBe('')
    expect(ws09.split(`\n${BLOCK}\n`)).toHaveLength(2)
    expect(headings.indexOf(BLOCK)).toBe(headings.indexOf(PREVIOUS) + 1)
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
  })

  it('opens with where it sits and what it is, and has every part, in order', () => {
    const opening = block.split('\n')[2] ?? ''
    for (const piece of ['decision 18', '"LCA Observers and tournaments"', '`redesign/observers-create-tournaments`', '`e731bb5`', '`4e2bc5e`', '`lca_observer`', 'no migration, no handler file, no switch and no new words a person reads']) {
      expect(opening, piece).toContain(piece)
    }
    const parts = [
      '- **What it builds and why.**', '- **What ships with the switches as they are.**', '- **What changes with both switches on.**', '- **Consequences, each a choice for decision 18\'s author.**',
      '- **Departures.**', '- **The sentences mended.**', '- **Files.**', '- **Pins moved.**', '- **Follow-ups.**', '- **Branch.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    for (const p of parts) expect(block.split(`\n${p}`), p).toHaveLength(2)
    expect(bullet(block, '- **What changes with both switches on.**').split('\n').filter((l) => /^\s+- /.test(l))).toHaveLength(3)
    expect(bullet(block, '- **Consequences, each a choice for decision 18\'s author.**').split('\n').filter((l) => /^\s+- /.test(l))).toHaveLength(6)
  })

  it('quotes the decision\'s words in the block and in its entry, and says what came before it', () => {
    const why = bullet(block, '- **What it builds and why.**')
    expect(why).toContain(WORDS)
    expect(block.split(WORDS)).toHaveLength(2)
    expect(tagged(decisions)[0]).toContain(WORDS)
    for (const piece of ['Friday, November 20, 2026', 'Pull request 147', '148', 'only their own', '`grantOf`', '`standing_director`', 'the President seat still wins over the role', 'An LCA officer, the other view-only role, gains nothing', '`canManageTournament` is unchanged']) {
      expect(why, piece).toContain(piece)
    }
  })

  it('has a Checks line in its place, once, to be filled with the full check\'s figures', () => {
    expect(block.split('\n').filter((l) => l.startsWith('- Checks:'))).toHaveLength(1)
    expect(block.trimEnd().split('\n').at(-1)?.startsWith('- Checks:')).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, the Observers\' creation: the parts against the files', () => {
  it('says what ships with the switches as they are, against the constant and the switch', () => {
    const ships = bullet(block, '- **What ships with the switches as they are.**')
    for (const piece of ['Nothing changes', '`CREATION_ROLES_ON`', '`standingDirectors`', 'is false']) expect(ships, piece).toContain(piece)
    expect(read('functions/utils/events/creation.ts')).toContain('export const CREATION_ROLES_ON = false')
    expect(read('src/lib/features.ts')).toMatch(/standingDirectors: false,/)
  })

  it('gives the grant as the code holds it, and leaves canManageTournament without an Observer line', () => {
    const grant = read('functions/utils/events/creation.ts')
    expect(grant).toContain("if (member.role === 'tournament_director' || member.role === 'lca_observer') return 'standing_director'")
    expect(grant.indexOf('holdsPresidentSeat(db, member.id)')).toBeLessThan(grant.indexOf("member.role === 'lca_observer'"))
    expect(grant.slice(grant.indexOf('if (rolesOn) {'), grant.indexOf('if (member.role === \'club_rep\'')), 'inside the gate').toContain("member.role === 'lca_observer'")
    expect(grant).not.toContain("'lca_officer') return 'standing_director'")
    expect(read('functions/utils/admin/permissions.ts')).not.toMatch(/lca_observer'\) return true/)
  })

  it('gives creating, managing and the page as the code and the tests hold them', () => {
    const creating = sub(block, '  - Creating.')
    for (const piece of ['LCA-run events only', '`LCA_RUN_ONLY`', 'first director', 'review email']) expect(creating, piece).toContain(piece)
    const managing = sub(block, '  - Managing.')
    for (const piece of ['refused every write', 'name no director', 'Removed as director']) expect(managing, piece).toContain(piece)
    const page = sub(block, '  - The page.')
    for (const piece of ['New tournament', '`standing_director`', 'View only', '`TournamentsSection`', '`src/pages/AdminPage.tsx`', 'Wednesday, December 2, 2026']) expect(page, piece).toContain(piece)
    const admin = read('src/pages/AdminPage.tsx')
    for (const code of [
      "answer?.grant === 'president' || answer?.grant === 'standing_director'", "const standing = FEATURES.standingDirectors && creation?.grant === 'standing_director'",
      '(standing && directed.has(t.id))', 'canCreate={!viewOnly || president || standing}',
    ]) expect(admin, code).toContain(code)
    expect(admin).toContain("canAssignDirectors={(t) => !viewOnly || (president && !!member && t.created_by === member.id && !t.club_id)}")
    const tests = read('test/integration/observer-creates.test.ts')
    for (const piece of ['is refused a club', 'with LCA_RUN_ONLY', 'names no director', 'is refused every write on another person', 'delete of an empty draft stays']) expect(tests, piece).toContain(piece)
  })

  it('lists the consequences as the tests pin them', () => {
    const consequences = bullet(block, '- **Consequences, each a choice for decision 18\'s author.**')
    for (const piece of ['may raise its fee', 'With `CREATION_ROLES_ON` off any director may set a fee', 'whose President seat ends keeps the standing director\'s grant', 'keeps the creator\'s delete', 'call them a "standing director"', 'help line under the role says nothing for an Observer', 'a club\'s events too, $0 only, or an LCA admin\'s approval before publishing']) {
      expect(consequences, piece).toContain(piece)
    }
    const tests = read('test/integration/observer-creates.test.ts')
    for (const name of ['raises its fee from $0 to $30 with the creation switch on', 'every director the manage check admits may set a fee', 'the President seat\\\'s end for an Observer']) expect(tests.toLowerCase(), name).toContain(name.toLowerCase())
    expect(read('functions/utils/events/publishedReview.ts')).toContain('standing director')
  })

  it('lists its departures, each as a tagged entry of the lists below', () => {
    const departures = bullet(block, '- **Departures.**')
    for (const piece of ['Three', '"(WS09 observers)"', 'Six existing tests', 'LCA officer', 'drafts an Observer directs', 'already editable']) expect(departures, piece).toContain(piece)
    expect(SWAPPED).toHaveLength(6)
  })
})

describe('REDESIGN_STATUS.md, the Observers\' creation: the files, the pins and the mended sentences', () => {
  it('names every file it adds and changes, each test with its count', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [...CHANGED, ...Object.keys(NEW_TESTS), ...Object.keys(CHANGED_TESTS), SELF, 'REDESIGN_STATUS.md']) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    for (const [file, count] of Object.entries(NEW_TESTS)) {
      expect(writtenCount(files, file), file).toBe(count)
      expect(casesIn(file), file).toBe(count)
    }
    expect(writtenCount(files, SELF)).toBe(casesIn(SELF))
    for (const [file, count] of Object.entries(CHANGED_TESTS)) {
      expect(files, file).toContain(`\`${file}\` (${count} as written and ${count} before`)
      expect(casesIn(file), file).toBe(count)
    }
    const untouched = files.slice(files.indexOf('Not touched:'))
    for (const name of ['functions/utils/admin/permissions.ts', 'functions/utils/auth.ts', 'functions/api/', 'migrations/', 'src/lib/features.ts', 'src/pages/TournamentManagePage.tsx', 'wrangler.toml']) expect(untouched, name).toContain(`\`${name}\``)
  })

  it('lists each swapped test by its file and name, and each file holds it, and each moved record pin is marked', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const [file, name] of SWAPPED) {
      expect(pins, name).toContain(`\`${file}\``)
      expect(pins, name).toContain(`"${name.replace(/\\'/g, '\'')}"`)
      expect(read(file), name).toContain(name)
    }
    for (const [file, count] of Object.entries(MOVED)) {
      expect(pins, file).toContain(`\`${file}\``)
      expect(markedIn(file), file).toBe(count)
    }
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
    expect(read('test/integration/creation-grant.test.ts')).toContain('const president = await seedMember({ role: \'lca_officer\' })')
    expect(read('test/integration/entry-fees-edges.test.ts')).toContain('const president = await seedMember({ role: \'lca_officer\' })')
  })

  it('gives each earlier sentence a closing clause and changes nothing else of it', () => {
    const mended = bullet(block, '- **The sentences mended.**')
    for (const piece of ['AC12', 'D20', '`creationGrant`', 'an officer or an observer with no seat']) expect(mended, piece).toContain(piece)
    expect(status).toContain('(Since changed by decision 18: with it set, an LCA Observer creates as a standing director does, and an officer who is not the president still gets 403.)')
    expect(status).toContain('(an observer who holds no seat is no longer among them, by decision 18)')
    expect(status).toContain('(Since changed by decision 18: an LCA Observer with no seat creates as a standing director does, LCA-run events only, and the others in this list are still refused.)')
    expect(status).toContain('`standing_director` for `tournament_director` (and, by decision 18, for `lca_observer`), then `club_rep`')
    expect(status).toContain('Since changed by decision 18: an `lca_observer` with no seat now answers `standing_director` with the constant set and `none` while it is unset; an `lca_officer` is as confirmed.')
  })
})

describe('REDESIGN_STATUS.md, the Observers\' creation: the Status and PR lines and the lists', () => {
  it('gives the Status and PR lines a clause each, keeping the older clauses and the tail', () => {
    for (const line of [statusLine, prLine]) {
      for (const piece of ['`redesign/observers-create-tournaments`', '`e731bb5`', '`4e2bc5e`', 'decision 18']) expect(line, piece).toContain(piece)
    }
    expect(statusLine).toContain('the Observers\' creation of tournaments, decision 18\'s answer to "LCA Observers and tournaments", is built on')
    expect(statusLine).toContain('both off as the code ships; the map\'s joined circles, choice 12 of pull request 159 as decision 18 answered it, are built on')
    expect(prLine).toContain('for a pull request of its own; the map\'s joined circles (decision 18, choice 12 of pull request 159) are built on')
    expect(statusLine.slice(statusLine.lastIndexOf('; ') + 2)).toMatch(/\bbuilt\.$/)
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('tags its decision, departures and follow-ups, in the places the other records hold their ends', () => {
    expect(tagged(decisions).map(head)).toEqual(['LCA Observers create tournaments and run the ones they created (WS09 observers).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['Decision 18', 'Friday, November 20, 2026', '`grantOf`', '`standing_director`', 'LCA-run events only', 'an LCA officer gains nothing', 'no migration, no handler file and no new words a person reads']) expect(decision, piece).toContain(piece)
    expect(tagged(deviations).map(head)).toEqual([
      'Six tests move from an Observer to an LCA officer (WS09 observers).', 'Admin\'s list shows the drafts an Observer directs (WS09 observers).', 'The manage page is not changed (WS09 observers).',
    ])
    expect(tagged(followUps).map(head)).toEqual([
      'The review email and the refusal call an Observer a standing director (WS09 observers).', 'The Members page\'s help line says nothing for an Observer (WS09 observers).',
    ])
    expect(tagged(followUps)[0]).toContain('"Standing directors and the president create LCA-run events, not a club\'s."')
    // The aside's two follow-ups stay last, as its own record test holds them, and the people rework's four stay just before them.
    const all = entries(followUps)
    expect(all.at(-6)?.startsWith('- **A child\'s removal can still fail')).toBe(true)
    expect(all.at(-7)?.startsWith('- **The Members page\'s help line says nothing')).toBe(true)
    expect(bullet(block, '- **Follow-ups.**')).toContain('Two, in the lists below')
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
