// test/unit/redesign-status-ws09-step36.test.ts
//
// REDESIGN_STATUS.md records WS09 step 36, club photos, in one block straight
// before the four lists while it is the latest: "WS09 step 36: club photos".
// Like the other record tests of WS09, this file reads only the WS09 section,
// from its heading to the WS10 heading. Pinned here: the block's place and its
// parts in order; the figures each part gives against the files that hold them
// (every new test with its written cases, the grown tests with theirs, the
// migration, the table, the journal, the handler count, the constants, the
// preview's bucket and the switch pair); the pins this step moved, each marked
// in its file; the Status and PR lines; the two sentences of the map; the
// closing clauses on the sentences that said step 36 waits; the tagged entries
// of the four lists and where they sit; the Checks line's place; and the
// plain-language rules over what the step wrote. It counts no file of the
// whole tree and holds no line of another file by its number. The Checks
// line's figures are not pinned here: they are measured by the full check.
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
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored', 'assis' + 'tant'].join('|')})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its text was filled in. */
const UNFILLED = new RegExp(`@${'@'}|${'_' + '_'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}\\b|<<|>>|${'CASES' + '-TO-'}|${'PINS' + '-TO-'}`)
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
const TAG = '(WS09 step 36).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const BLOCK = '### WS09 step 36: club photos'
const LISTS = ['### WS09 decisions', '### WS09 deviations from the brief', '### WS09 verify items resolved', '### WS09 follow-ups']
const MAP = '### WS09 map: what proves each acceptance criterion and decision'
const block = part(BLOCK)
const map = part(MAP)
const decisions = part(LISTS[0])
const deviations = part(LISTS[1])
const verify = part(LISTS[2])
const followUps = ws09.includes(`\n${LISTS[3]}\n`) ? ws09.slice(ws09.indexOf(`\n${LISTS[3]}\n`) + 1) : ''
const lines = ws09.split('\n')
const statusLine = lines.find((l) => l.startsWith('**Status:**')) ?? ''
const prLine = lines.find((l) => l.startsWith('**PR:**')) ?? ''
const headings = lines.filter((l) => l.startsWith('### '))
/** Read as the latest block only while no later block stands between it and the lists. */
const latest = headings[headings.indexOf(LISTS[0]) - 1] === BLOCK

const SELF = 'test/unit/redesign-status-ws09-step36.test.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const writtenCount = (files: string, file: string) => Number(new RegExp(`\`${escape(file)}\` \\((\\d+)[:,) ]`).exec(files)?.[1])
const MARK = 'moved by club photos (WS09 step 36)'

/** Each new test with the count of its written cases. */
const NEW_TESTS: Record<string, number> = {
  'test/integration/club-photos.test.ts': 19,
  'test/integration/contracts/club-photos.test.ts': 5,
  'test/unit/migration-0077-club-photos.test.ts': 7,
  'test/unit/club-editor-photos.test.tsx': 16,
  'test/unit/club-photos-rules.test.ts': 6,
  'test/unit/club-photos-switch.test.ts': 5,
  'test/a11y/clubs-photos.spec.ts': 1,
}
/** The tests that grew, with their cases now and on the base. */
const GROWN: Record<string, readonly [number, number]> = {
  'test/integration/club-delete.test.ts': [12, 8],
  'test/integration/member-delete-club-refs.test.ts': [11, 8],
  'test/integration/club-page-route.test.ts': [15, 12],
  'test/unit/club-page-full.test.tsx': [26, 23],
}
const NEW_PRODUCT = [
  'migrations/0077_club_photos.sql', 'drizzle/meta/0022_snapshot.json', 'domain/clubs/photos.ts', 'domain/contracts/clubPhotos.ts',
  'functions/api/admin/clubs/[id]/photos.ts', 'functions/api/clubs/[id]/photos/[photoId].ts', 'functions/utils/clubs/photos.ts',
  'functions/utils/clubs/photoSwitch.ts', 'src/areas/clubs/components/EditorPhotos.tsx', 'src/areas/clubs/components/ClubPhotos.tsx',
]
/** The held files this step leaves alone. */
const UNTOUCHED = [
  'functions/api/admin/clubs/[id]/logo.ts', 'src/components/ResponsiveImage.tsx', 'test/unit/contracts-pending.ts', 'test/a11y/baseline.json',
  'test/a11y/builds.spec.ts', 'test/a11y/signedIn.ts', 'src/pages/AdminEmailPage.tsx', 'src/pages/AdminPage.tsx', 'src/components/layout/Navbar.tsx',
  'functions/utils/admin/campaigns.ts',
]
/** The record tests this step moved, each with the comment beside the line it moved. */
const MOVED_RECORDS = [
  'ws02-step2', 'ws09-board-photos', 'ws09-regions', 'ws09-step16', 'ws09-step20', 'ws09-step21', 'ws09-step22', 'ws09-step23', 'ws09-step24',
  'ws09-step26', 'ws09-step28', 'ws09-step30', 'ws09-step31', 'ws09-step37', 'ws09-step4', 'ws09-step7', 'ws09-switch-on-keepers',
  'ws09-switch-on-region', 'ws09-w-robots', 'ws09-w-takes-main', 'ws09-x-takes-w-2', 'ws09-z-people', 'ws09-map-join', 'ws09-t-merge2',
  'ws16-later', 'ws16-p2-senders', 'ws16-p2-templates', 'ws16-p3-a', 'ws16-p3-b', 'ws16-p3-c',
].map((name) => `test/unit/redesign-status-${name}.test.ts`)
/** The product tests this step moved. */
const MOVED_PRODUCT = [
  'test/unit/drizzle-baseline.test.ts', 'test/unit/db-generate-guard.test.ts', 'test/unit/db-generate-real-kit.test.ts',
  'test/unit/migration-0071-rate-limits.test.ts', 'test/unit/schema-drift.test.ts', 'test/unit/seed-fixtures.test.ts', 'test/unit/routes.test.ts',
  'test/unit/features.test.ts', 'test/unit/contract-coverage.test.ts', 'test/unit/contracts-status.test.ts', 'test/unit/wrangler-config.test.ts',
  'test/unit/fixtures/api-added-since-split.json', 'test/unit/api-split-modules.test.ts', 'test/unit/club-page-helpers.test.ts',
  'test/unit/club-page-review-fixes.test.tsx', 'test/unit/club-editor-edges.test.tsx', 'test/integration/club-page.test.ts',
]

describe('REDESIGN_STATUS.md, WS09 step 36: the block\'s place and parts', () => {
  it('sits once, as the heading straight before the four lists while it is the latest, and the section has no other heading of the name', () => {
    expect(block).not.toBe('')
    expect(headings.filter((h) => h === BLOCK)).toHaveLength(1)
    for (const list of LISTS) expect(headings.filter((h) => h === list), list).toHaveLength(1)
    expect(headings.indexOf(BLOCK)).toBeGreaterThan(headings.indexOf(MAP))
    expect(headings.indexOf(BLOCK)).toBeLessThan(headings.indexOf(LISTS[0]))
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
    expect(ws09.split('\n## WS10:')).toHaveLength(1)
    expect(status.indexOf('\n## WS10:')).toBeGreaterThan(status.indexOf(BLOCK))
  })

  it('has every part, in order, and the Checks line last', () => {
    const parts = [
      '- **Files.**', '- **What the step builds.**', '- **The table.**', '- **The keepers\' endpoint.**', '- **A photo served.**',
      '- **Cover and photos in the editor.**', '- **On the page.**', '- **The share card.**', '- **The preview bucket.**', '- **The deletes.**',
      '- **The switches.**', '- **The browser run.**', '- **The reads.**', '- **The map (criteria 7 and 9 for photos).**', '- **The branch.**',
      '- **What the merge does.**', '- **What `main`\'s code does on this step\'s database.**', '- **What a revert leaves.**',
      '- **What ships with every switch off.**', '- **Pins moved.**', '- **Judgement calls.**', '- **Lint.**', '- **Build.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    const last = block.split('\n').filter((l) => l.trim() !== '').at(-1) ?? ''
    expect(last.startsWith('- Checks:')).toBe(true)
    expect(bullet(block, '- **Files.**')).toContain('  - Grown with no change:')
    expect(bullet(block, '- **Files.**')).toContain('  - Files beyond the step\'s list:')
    expect(bullet(block, '- **Judgement calls.**').split('\n').filter((l) => /^\s+- /.test(l)).length).toBeGreaterThanOrEqual(10)
  })

  it('says where it comes from: the branch, its base and what a person meets with every switch off', () => {
    expect(block).toContain('`redesign/ws09-club-photos`, cut from `main` at `2078432`')
    expect(bullet(block, '- **The branch.**')).toContain('this step\'s diff is against `2078432`')
    const off = bullet(block, '- **What ships with every switch off.**')
    for (const piece of ['One empty table and endpoints that refuse', '`CLUB_PHOTOS_ON` and `clubPhotos` are off', '403', '404', 'The two delete paths read the table']) expect(off, piece).toContain(piece)
    const merge = bullet(block, '- **What the merge does.**')
    for (const piece of ['`0077_club_photos.sql`', 'Apply database migrations run must be seen green before the live check', '122 handler files', '`PENDING_COUNT` stays 104']) expect(merge, piece).toContain(piece) // moved by the mail stream's pull requests 170 to 182, which came in first
    expect(bullet(block, '- **What `main`\'s code does on this step\'s database.**')).toContain('catches a missing table with one log line')
  })
})

describe('REDESIGN_STATUS.md, WS09 step 36: the figures against the files', () => {
  it('names every file it adds and changes, each new test with its written cases and each grown test with its cases now and on the base', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [...NEW_PRODUCT, ...Object.keys(NEW_TESTS), ...Object.keys(GROWN), SELF, 'REDESIGN_STATUS.md']) expect(files, name).toContain(`\`${name}\``)
    for (const name of [...NEW_PRODUCT, ...Object.keys(NEW_TESTS), ...Object.keys(GROWN), SELF]) expect(existsSync(join(ROOT, name)), name).toBe(true)
    for (const [file, count] of Object.entries(NEW_TESTS)) {
      expect(writtenCount(files, file), file).toBe(count)
      expect(casesIn(file), file).toBe(count)
    }
    for (const [file, [now, was]] of Object.entries(GROWN)) {
      expect(files, file).toContain(`\`${file}\` (${now}, ${was} on the base:`)
      expect(casesIn(file), file).toBe(now)
    }
    expect(files).toContain('`test/unit/club-tables-lagging-run.test.ts` (10, 7 on the base:')
    expect(casesIn('test/unit/club-tables-lagging-run.test.ts')).toBe(10)
    expect(files).toContain('`test/a11y/clubs-photos.spec.ts` (1 as written, for each of two window sizes, so 2 as run')
    expect(read('test/a11y/clubs-photos.spec.ts')).toMatch(/const SIZES = \[\{ width: 1280, height: 800 \}, \{ width: 390, height: 844 \}\]/)
    const beyond = files.slice(files.indexOf('  - Files beyond the step\'s list:'))
    for (const name of UNTOUCHED) expect(beyond, name).toContain(`\`${name}\``)
  })

  it('gives the migration, the table, the journal and the handler count as the files hold them', () => {
    const sql = read('migrations/0077_club_photos.sql')
    expect(sql).toMatch(/^CREATE TABLE club_photos \(/m)
    expect(sql).toContain('CREATE INDEX idx_club_photos_club ON club_photos (club_id, sort);')
    for (const column of ['id', 'club_id', 'r2_key', 'caption', 'share_crop', 'sort', 'added_by', 'created_at']) expect(sql, column).toMatch(new RegExp(`^  ${column} `, 'm'))
    expect(sql.split('\n').filter((l) => !l.startsWith('--')).join('\n')).not.toMatch(/ON DELETE/i)
    const table = bullet(block, '- **The table.**')
    for (const piece of ['`migrations/0077_club_photos.sql`', '`drizzle/0022_club_photos.sql`', '`drizzle/meta/0022_snapshot.json`', 'twenty-third entry', '46 tables and 465 columns', 'in place of 45 and 457']) expect(table, piece).toContain(piece) // moved by the mail stream's pull requests 170 to 182, which came in first
    const journal = JSON.parse(read('drizzle/meta/_journal.json')) as { entries: Array<{ tag: string }> }
    expect(journal.entries).toHaveLength(55) // moved by the mail stream's pull requests 170 to 182, which came in first, then by the newsletter hidden column (0078, entry 23), then by the entrant sends (migration 0079), then by the kept mail (migration 0081), then by the newsletter's logo (migration 0086), then by the payments indexes (migration 0082) and the board bios (migration 0085), merged after it, then by a member's first and last name (migration 0087), then by the Instagram feed's copy (migration 0089), then by a letter to chosen people sent later (migration 0090), then by the rating's checked time (migration 0091), then by the player's US Chess state (migration 0092), then by live mode's data model (migration 0094), then by the scanned games (migration 0098), then by a news post's last day to show (migration 0110), then by the mail archive (migration 0111), then by the mail archive's searchable text and junk flag (migration 0112), then by the price tick on payments (migration 0114), then by the refunds table (migration 0115)
    expect(journal.entries[22]?.tag).toBe('0022_club_photos') // moved by the mail stream's pull requests 170 to 182, which came in first, then by the newsletter hidden column, whose entry follows it
    const drift = read('test/unit/schema-drift.test.ts')
    expect(drift).toContain('expect(userTables(db)).toHaveLength(69)') // moved by the entrant sends (migration 0079), then by the kept mail (migration 0081), then by the Instagram feed's copy (migration 0089), then by a letter to chosen people sent later (migration 0090), then by live mode's data model (migration 0094), then by the scanned games (migration 0098)
    expect(drift).toContain('expect(counted).toBe(727)') // moved by the mail stream's pull requests 170 to 182, which came in first, then by the newsletter hidden column's one column, then by the entrant sends (migration 0079), then by the kept mail (migration 0081), then by the newsletter's logo (migration 0086), then by the payments indexes (migration 0082) and the board bios (migration 0085), merged after it, then by a member's first and last name (migration 0087), then by the Instagram feed's copy (migration 0089), then by a letter to chosen people sent later (migration 0090), then by the rating's checked time (migration 0091), then by the player's US Chess state (migration 0092), then by live mode's data model (migration 0094), then by the scanned games (migration 0098), then by a news post's last day to show (migration 0110, two columns), then by the price tick on payments (migration 0114)
    expect(read('test/unit/routes.test.ts')).toContain('expect(real.filter((r) => r.startsWith(\'api/\')).length).toBe(207)') // moved by the mail stream's pull requests 170 to 182, which came in first, then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the control room's read, then by the Money page
    for (const route of ['functions/api/admin/clubs/[id]/photos.ts', 'functions/api/clubs/[id]/photos/[photoId].ts']) expect(existsSync(join(ROOT, route)), route).toBe(true)
    expect(read('test/unit/contracts-pending.ts')).toContain('export const PENDING_COUNT = 87') // moved to 93 by the mail tools' eleven News post and site banner contracts (decision 107), then by the Group email preview's removal (decision 107), then to 91 by the members list's contract (the paging plan's first part), then by Group email's two contracts (a letter to chosen people sent later)
    expect(read('domain/contracts/registry.ts')).toContain("'admin/clubs/[id]/photos': {")
    expect(read('test/unit/contract-coverage.test.ts')).toContain("'GET /api/clubs/[id]/photos/[photoId]':")
  })

  it('gives the keepers\' endpoint and the serve as the code holds them', () => {
    const rules = read('domain/clubs/photos.ts')
    expect(rules).toContain('export const CLUB_PHOTOS_MAX = 6')
    expect(rules).toContain('export const CLUB_PHOTO_MAX_BYTES = 2 * 1024 * 1024')
    expect(rules).toContain('export const CLUB_PHOTO_MAX_WIDTH = 1600')
    expect(rules).toContain('export const CLUB_PHOTO_CAPTION_MAX = 200')
    const endpoint = read('functions/api/admin/clubs/[id]/photos.ts')
    for (const piece of ['requireClubView', 'requireClubRep', 'photos/${clubId}/${crypto.randomUUID()}.jpg', 'if (!CLUB_KEEPERS_ON || !CLUB_PHOTOS_ON) return errorResponse(CLUB_PHOTO_WORDS.closed, 403)']) expect(endpoint, piece).toContain(piece)
    for (const method of ['onRequestGet', 'onRequestPost', 'onRequestPatch', 'onRequestDelete']) expect(endpoint, method).toContain(`export const ${method}`)
    const keepers = bullet(block, '- **The keepers\' endpoint.**')
    for (const piece of ['403 in words', '409 in words', '413 before a byte of the body is read', 'FF D8 FF', '`photos/{club}/{random}.jpg`', 'fewer than six', 'one log line that names no club and no key']) expect(keepers, piece).toContain(piece)
    const serve = read('functions/api/clubs/[id]/photos/[photoId].ts')
    expect(serve).toContain("export const PUBLIC_PHOTO_CACHE = 'public, max-age=86400'")
    expect(serve).toContain("export const KEEPERS_PHOTO_CACHE = 'private, no-store'")
    expect(serve).toContain("'X-Content-Type-Options': 'nosniff'")
    const served = bullet(block, '- **A photo served.**')
    for (const piece of ['`private, no-store`', '`public, max-age=86400`', '`X-Content-Type-Options: nosniff`', 'never the row\'s number']) expect(served, piece).toContain(piece)
  })

  it('gives the editor, the page and the share card as the components hold them', () => {
    const editor = bullet(block, '- **Cover and photos in the editor.**')
    for (const piece of ['`photosOn()`', 'one extra GET', 'Describe this photo for people who can\'t see it', 'People need to OK their photo; no children\'s names.', '"A photo"']) expect(editor, piece).toContain(piece)
    expect(read('src/areas/clubs/components/EditorHelp.tsx')).toContain('People need to OK their photo; no children\'s names.')
    expect(read('src/areas/clubs/components/EditorHelp.tsx')).toContain('Describe this photo for people who can\\\'t see it')
    expect(read('src/areas/clubs/previews.ts')).toContain("{ label: 'A photo', done: photos > 0 }")
    const onPage = bullet(block, '- **On the page.**')
    for (const piece of ['1,440 by 340 pixels, 180 tall on a phone', '4 by 3 frame', 'after News and before the people who run the club and Contact', '`photoSrc`']) expect(onPage, piece).toContain(piece)
    const cover = read('src/areas/clubs/components/ClubCover.tsx')
    expect(cover).toContain('const PHOTO_COVER = { width: 1440, height: 340 } as const')
    expect(cover).toContain("'h-[180px] @3xl:h-[340px]'")
    expect(read('src/areas/clubs/components/ClubPhotos.tsx')).toContain('const FRAME = { width: 480, height: 360 } as const')
    expect(read('src/areas/clubs/clubPage.ts')).toContain("export const DRAWN_SECTIONS = ['about', 'when_and_where', 'events', 'news', 'photos', 'people', 'contact'] as const")
    const share = bullet(block, '- **The share card.**')
    for (const piece of ['photo 1 by its address, else the logo', 'else the site\'s own card', '`image` only with a photo', 'draws no photos']) expect(share, piece).toContain(piece)
    expect(read('functions/utils/clubs/pageHtml.ts')).toContain("...(photo ? { image: `${site}${photo}` } : {})")
  })

  it('gives the preview bucket, the deletes and the switch pair as the files hold them', () => {
    const wrangler = read('wrangler.toml')
    const preview = wrangler.slice(wrangler.indexOf('[env.preview]'))
    expect(preview).toContain('bucket_name = "lca-club-logos-preview"')
    expect(preview).not.toContain('bucket_name = "lca-club-logos"')
    expect(read('README.md')).toContain('`lca-club-logos-preview`')
    const bucket = bullet(block, '- **The preview bucket.**')
    for (const piece of ['`lca-club-logos-preview`', 'decision 23 of Wednesday, December 2, 2026, about 3:00 PM CST', 'nothing is copied into it first']) expect(bucket, piece).toContain(piece)
    expect(read('functions/api/admin/clubs/[id].ts')).toContain('CLUB_PHOTOS_UNCLEARED_LOG')
    expect(read('functions/api/admin/members/[id].ts')).toContain('UPDATE club_photos SET added_by = NULL WHERE added_by = ?')
    const deletes = bullet(block, '- **The deletes.**')
    for (const piece of ['one log line, naming no club and no member', '`added_by`', 'reads `club_photos` first with a read that changes nothing']) expect(deletes, piece).toContain(piece)
    // Both on since the pair's switch-on change.
    expect(read('functions/utils/clubs/photoSwitch.ts')).toContain('export const CLUB_PHOTOS_ON = true')
    expect(FEATURES.clubPhotos).toBe(true)
    expect(Object.keys(FEATURES)).toHaveLength(141) // moved by recordsPage, and the four member switches, moved by the five director switches (checkInList, walkInCheckIn, roundsResultsFirst, cancelEvent, helpReplies), after moved by jobRuns, scheduledChanges and wellnessView, after moved by newsLeadCard, after the newsletter's mailExtrasThousand reached main first, and the mail stream's mailTournaments and mailAsk came in first with its pull requests 170 to 182, then Add past members' memberImport, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios' boardBios (#220), then by Group email's stop (groupEmailStop), then by the name parts, then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the tidier news feed (newsTidy), then by the mail archive (mailArchive)
    expect(read('src/areas/clubs/switches.ts')).toContain('return features.clubPhotos && features.clubKeepers')
    const switches = bullet(block, '- **The switches.**')
    for (const piece of ['`clubPhotos` in `src/lib/features.ts`', '`CLUB_PHOTOS_ON` in `functions/utils/clubs/photoSwitch.ts`', '`CLUB_KEEPERS_ON`', '`CLUB_PAGES_ON`']) expect(switches, piece).toContain(piece)
  })

  it('gives the browser run as the spec holds it, with the page\'s own shift as the base it is measured against', () => {
    const run = bullet(block, '- **The browser run.**')
    for (const piece of ['`test/a11y/clubs-photos.spec.ts`', '1,280 by 800 and 390 by 844', 'about 0.53 at 1,280 and 0.78 at 390', 'less than 0.1', 'add 0 at both sizes']) expect(run, piece).toContain(piece)
    const spec = read('test/a11y/clubs-photos.spec.ts')
    expect(spec).toContain('about 0.53 at 1,280 and 0.78')
    expect(spec).toContain('0.1')
  })

  it('moves the pins it names, each record test marked in its file and each product test named in the block', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const file of [...MOVED_RECORDS, ...MOVED_PRODUCT]) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
      expect(pins, file).toContain(`\`${file}\``)
    }
    for (const file of MOVED_RECORDS) expect(read(file).split('\n').some((l) => l.includes(`// ${MARK}`) || l.includes(`and by club photos (WS09 step 36)`)), file).toBe(true)
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
    expect(pins).toContain('30 files and 37 cases')
    expect(pins).toContain('`test/unit/migration-safety.test.ts`, whose 29 links stay')
    expect(pins).toContain('`test/unit/redesign-status-ws08-step2-claims.test.ts` holds with `migrations/README.md`')
  })
})

describe('REDESIGN_STATUS.md, WS09 step 36: the Status and PR lines, the map and the sentences it closes', () => {
  it('gives the Status line a clause for the step, ahead of the tail, which stays last and ends "built."', () => {
    for (const piece of ['WS09 step 36, club photos, is built on `redesign/ws09-club-photos`, cut from `main` at `2078432`', '`CLUB_PHOTOS_ON` and `clubPhotos` set, both off as the code ships', '`lca-club-logos-preview`', '(decision 23)', 'so the clauses of this line that say step 36 waits for the preview bucket stand as they were written before it']) {
      expect(statusLine, piece).toContain(piece)
    }
    expect(statusLine.indexOf('WS09 step 36, club photos, is built')).toBeLessThan(statusLine.indexOf('; steps 1 to 14 and 16 to 23,'))
    const tail = statusLine.slice(statusLine.lastIndexOf('; ') + 2)
    expect(tail.startsWith('steps 1 to 14 and 16 to 23,')).toBe(true)
    expect(tail).toContain('the map\'s joined circles, step 36, are built.')
    expect(tail).toMatch(/\bbuilt\.$/)
  })

  it('gives the PR line a clause for the step, naming what it needs before it merges', () => {
    for (const piece of ['WS09 step 36, club photos, is built on `redesign/ws09-club-photos`, cut from `main` at `2078432`, for a pull request of its own', 'merges only once that bucket exists', '`HANDOFF-ws09.md`', 'Apply database migrations run seen green before the live check', 'so the clauses of this line that say step 36 waits for the preview bucket stand as they were written before it']) {
      expect(prLine, piece).toContain(piece)
    }
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('gives criteria 7 and 9 one sentence each before their planned step, and the map keeps its 20 items', () => {
    const items = entries(map)
    const seven = items.find((l) => l.startsWith('- **Criterion 7.**')) ?? ''
    const nine = items.find((l) => l.startsWith('- **Criterion 9.**')) ?? ''
    expect(seven).toContain('Built in WS09 step 36: the share card is the club\'s photo 1 by its address when it has photos, else the logo as today\'s rule draws it, else the site\'s own card')
    expect(seven).toContain('`test/integration/club-page-route.test.ts`')
    expect(seven.endsWith('Planned: WS09 step 26.')).toBe(true)
    expect(nine).toContain('Built in WS09 step 36: an LCA admin, the club\'s rep and the region\'s representative add, describe, order and remove a club\'s photos, up to six')
    for (const test of ['`test/integration/club-photos.test.ts`', '`test/integration/club-delete.test.ts`', '`test/integration/member-delete-club-refs.test.ts`']) expect(nine, test).toContain(test)
    expect(nine.endsWith('Planned: WS09 step 6.')).toBe(true)
    expect(items).toHaveLength(20)
    for (const item of items) expect(item.match(/Planned: WS09 step \d+\.$/), item.slice(0, 20)).not.toBeNull()
  })

  it('closes, with a narrow clause each, the sentences that said step 36 waits or the preview bucket is not bound', () => {
    expect(ws09).toContain('Whether the bucket exists was not checked: no remote read was made. WS09 step 36 has since bound it, to `lca-club-logos-preview`, with no copy of today\'s pictures (decision 23).')
    expect((ws09.match(/waits for the preview bucket as a checkpoint of its own, until WS09 step 36 was built\./g) ?? []).length).toBe(4)
    expect(ws09).toContain('WS09 step 36 has since built the photos and the share card\'s photo 1, and left the crop.')
    for (const piece of [
      'WS09 step 36 has since made the binding.', 'WS09 step 36 has since been built, with decision 23 having the bucket bound and nothing copied into it.',
      'The binding is now made, in WS09 step 36; the bucket must exist before that step merges.',
      'WS09 step 36 has made the binding; the line to the mail stream in `HANDOFF-ws09.md` is still owed before it merges.',
      'WS09 step 36 has since been built, with a block of its own; the bucket it binds must exist before that step merges.',
      'WS09 step 36 has since built the centre crop, with no control, and asks again only once a board draws one.',
      'WS09 step 36 has since bound the preview\'s `CLUB_LOGOS` to `lca-club-logos-preview`, so the clause that says step 36 waits stands as it was written before it.',
    ]) expect(ws09, piece).toContain(piece)
  })
})

describe('REDESIGN_STATUS.md, WS09 step 36: the lists', () => {
  it('records the decision, with its day and the answer by number', () => {
    expect(tagged(decisions).map(head)).toEqual(['Club photos as the plan and decision 23 say (WS09 step 36).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['Up to six photos a club', 'decision 23 of Wednesday, December 2, 2026, about 3:00 PM CST ("a")', '`clubPhotos` and `CLUB_PHOTOS_ON`', '`CLUB_PAGES_ON`']) expect(decision, piece).toContain(piece)
  })

  it('records the departures, in order', () => {
    expect(tagged(deviations).map(head)).toEqual([
      'The number of the migration (WS09 step 36).', 'A switch pair of its own (WS09 step 36).', 'The bucket key and the photo\'s address (WS09 step 36).',
      'The caption in the query (WS09 step 36).', 'A GET for the editor (WS09 step 36).', 'The serve has no contract (WS09 step 36).',
      'The share card\'s last fallback (WS09 step 36).', 'The server-written body draws no photos (WS09 step 36).', 'Photos save at once (WS09 step 36).',
      'Plain images (WS09 step 36).', 'No crop control (WS09 step 36).', 'The layout shift measured against the page without photos (WS09 step 36).',
    ])
    expect(tagged(deviations)[0]).toContain('`migrations/0077_club_photos.sql`')
    expect(tagged(deviations)[1]).toContain('`CLUB_KEEPERS_ON`, which is on already')
    expect(tagged(deviations)[11]).toContain('about 0.53 at 1,280 pixels and 0.78 at 390')
  })

  it('resolves the four verify items of the plan', () => {
    expect(tagged(verify).map(head)).toEqual(['Today\'s upload (WS09 step 36).', 'The bucket\'s own limits (WS09 step 36).', 'ResponsiveImage (WS09 step 36).', 'The crop (WS09 step 36).'])
    expect(tagged(verify)[0]).toContain('caps the body at 2 MB')
    expect(read('functions/api/admin/clubs/[id]/logo.ts')).toContain('const MAX_BYTES = 2 * 1024 * 1024')
    expect(tagged(verify)[1]).toContain('Not checked')
  })

  it('records the follow-ups it adds, and none for the press or the timed monthly check', () => {
    expect(tagged(followUps).map(head)).toEqual([
      'The club page\'s own layout shift on load (WS09 step 36).', 'The preview bucket starts empty (WS09 step 36).', 'No crop control until a board draws one (WS09 step 36).',
    ])
    expect(tagged(followUps)[0]).toContain('about 0.53 at 1,280 pixels and 0.78 at 390')
    expect(tagged(followUps)[1]).toContain('decision 23')
    expect(bullet(block, '- **Pins moved.**')).not.toContain('monthly check')
  })

  it('sits each list\'s entries after the last entry of step 38 and before the later streams\' entries', () => {
    for (const list of [decisions, deviations, verify, followUps]) {
      const all = entries(list)
      const first = all.findIndex((l) => head(l).endsWith(TAG))
      expect(first, 'the first entry of step 36').toBeGreaterThan(0)
      expect(head(all[first - 1]), 'the entry before it').toMatch(/\(WS09 step 38\)\.$/)
      const afterLast = all.reduce((last, l, i) => (head(l).endsWith(TAG) ? i : last), -1) + 1
      expect(head(all[afterLast]), 'the entry after them').not.toMatch(/\(WS09 step \d+\)\.$/)
    }
  })
})

describe('REDESIGN_STATUS.md, WS09 step 36: plain language', () => {
  const written = () => {
    const checks = block.split('\n').findIndex((l) => l.startsWith('- Checks:'))
    return [block.split('\n').slice(0, checks).join('\n'), ...tagged(decisions), ...tagged(deviations), ...tagged(verify), ...tagged(followUps), statusLine, prLine].join('\n')
  }

  it('keeps the dashes, the working words, any tool\'s name, the old initials, unfilled marks, a he and the role word out of what the step wrote', () => {
    const text = written()
    expect(text).not.toBe('')
    expect(text).not.toMatch(DASHES)
    expect(text).not.toMatch(BANNED)
    expect(text).not.toMatch(TOOLS)
    expect(text).not.toMatch(BARE)
    expect(text).not.toMatch(OLD_INITIALS)
    expect(text).not.toMatch(UNFILLED)
    const own = [block.split('\n').slice(0, block.split('\n').findIndex((l) => l.startsWith('- Checks:'))).join('\n'), ...tagged(decisions), ...tagged(deviations), ...tagged(verify), ...tagged(followUps)].join('\n')
    expect(proseOf(own)).not.toMatch(HE)
    expect(ws09).not.toMatch(/\(step \d+[;),]/)
  })

  it('names steps as "WS09 step N", writes every time on the twelve-hour clock and gives every date its weekday', () => {
    const prose = proseOf(written())
    for (const time of prose.matchAll(/\b\d{1,2}:\d{2}(?::\d{2})?(?: ?[A-Za-z]+)?/g)) expect(time[0]).toMatch(/^(?:1[0-2]|[1-9]):[0-5]\d(?::[0-5]\d)? (?:AM|PM)$/)
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    for (const found of prose.matchAll(new RegExp(`\\b(?:${MONTHS.join('|')}) \\d{1,2}\\b`, 'g'))) {
      expect(prose.slice(Math.max(0, (found.index ?? 0) - 11), found.index), found[0]).toMatch(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, $/)
    }
    expect(prose).toContain('Wednesday, December 2, 2026')
    expect(new Date(Date.UTC(2026, 11, 2)).getUTCDay()).toBe(3)
  })

  it('writes no Checks figure of its own into the other parts: Lint and Build point to the Checks line', () => {
    expect(bullet(block, '- **Lint.**')).toContain('Checks line')
    expect(bullet(block, '- **Build.**')).toContain('Checks line')
  })
})
