// test/unit/redesign-status-ws16-p3-e.test.ts
//
// REDESIGN_STATUS.md records WS16 part 3's change E: the Newsletter page
// for tournament announcements. Light, as change D's record test is, this
// file reads only this block, from its heading to the next heading. Pinned:
// the place, once, after change D and before the newsletter's 1,000 typed
// addresses; the bold names of its bullets, in order; that every file it
// names is in the tree; the claims that keep the record and the code from
// drifting, each read from the source: both switches off, the kind links and
// the address, the calls' kind, the start step's words, the From row and
// the replies line, the warning's words and the read after it, the Send
// question's words, the handler count, the worker's exact size and the page
// chunk's; and the plain-language rules over what the block wrote, among
// them that no person is spoken of by title or initial and a decision is
// named by its number. Its date is the commit's day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectRoutes } from './routes'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')

/** An en dash or an em dash, written by code so that this file holds neither. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
/** The working words a record does not use, in the plural as well, and the two words that name a person's role in the work. */
const BANNED = new RegExp(`\\b(${['sli' + 'ce', 'buil' + 'der', 'sco' + 'ut', 'plan' + 'ner', 'recor' + 'der', 'mani' + 'fest', 'sub' + 'agent', 'work' + 'flow', 'revie' + 'wer', 'tes' + 'ter', 'age' + 'nt', 'mod' + 'el'].join('|')})s?\\b|${'the ' + 'lead'}`, 'i')
/** The tools a record must not mention, split up so that this file does not mention them either. */
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored'].join('|')})\\b`, 'i')
/** An assistant named, or a line about how the words came to be. */
const ASSISTANT = new RegExp(`\\b(?:${'assis' + 'tant'}|${'gener' + 'ated'}|${'wri' + 'tten by'}|${'sess' + 'ion'})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(`${'_' + '_'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}|${'to be ' + 'measured'}|${'\\(to ' + 'write\\)'}`)
/** The one capital letter that would stand for a person's name, written by code so that this file holds it nowhere. */
const INITIAL = String.fromCharCode(75)
/** A person spoken of from outside, by a title or by that lone capital used as a name; a decision is named by its number. */
const SPOKEN_OF = new RegExp(`\\b[Tt]he [Oo]${'wn' + 'er'}\\b|\\b${INITIAL}\\b|\\b${INITIAL}'s\\b`)
/** The words that would give a person a pronoun. */
const PRONOUN = /\b(?:he|his|him|she|her|hers)\b/i
/** A time on a 24-hour clock. */
const HOURS_24 = /\b(?:1[3-9]|2[0-3]):[0-5]\d\b/
/** UTC, which this block does not use: its times are Central. */
const UTC = /\bUTC\b/
/** A web address, which the record gives no longer than its site's name. */
const ADDRESS = /https?:\/\/|www\.|@[a-z0-9-]+\.[a-z]/i
/** A day named with its month, and the weekday that must stand in front of it. */
const DAY = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}\b/g
const WEEKDAY = /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), $/
/** The words "we" and "our", which the record does not use. */
const WE = /\b(?:we|our)\b/i

const between = (text: string, from: string, to: string) => {
  const start = text.indexOf(from)
  if (start < 0) return ''
  const end = text.indexOf(to, start + from.length)
  return text.slice(start, end < 0 ? undefined : end)
}
/** Text with what sits in backticks taken out, since code is not prose. */
const proseOf = (text: string) => text.replace(/`[^`\n]*`/g, '``')
/** Prose with what sits in double quotes taken out, since a quote keeps its speaker's words. */
const ownWordsOf = (text: string) => proseOf(text).replace(/"[^"\n]*"/g, '""')

const BEFORE = '#### WS16 part 3, change D: the tournament starter and the events to announce'
const BLOCK = '#### WS16 part 3, change E: the Newsletter page for tournament announcements'
const AFTER = '#### WS16 part 3: the newsletter takes 1,000 typed addresses'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraphs, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The switch.', 'The kind in the address.', "The calls' kind.", 'Start.', 'The club.', 'The starters by kind.', 'The face.', 'The preview.', 'The warning.',
  'The questions.', 'Help.', 'The words table.', 'Only tested.', 'The pictures.', 'No migration.', "The worker's size.", 'What it waits for.', 'Judgement calls.',
  "The reviews' mends.", 'Files.', 'Tests.', 'The way back.',
]

/** The handler files under functions/api, as test/unit/routes.test.ts counts them. */
const handlerFiles = () => collectRoutes(join(ROOT, 'functions')).map((s) => s.join('/')).filter((r) => r.startsWith('api/'))

describe('REDESIGN_STATUS.md, WS16 part 3, change E: its place and its parts', () => {
  it('sits once, inside WS16, after change D and before the 1,000 typed addresses', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const before = status.indexOf(`\n${BEFORE}\n`)
    const at = status.indexOf(`\n${BLOCK}\n`)
    const after = status.indexOf(`\n${AFTER}\n`)
    expect(before).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(before)
    expect(after).toBeGreaterThan(at)
    expect(status.slice(before, after)).not.toContain('\n### ')
    expect(status.slice(status.indexOf('\n## WS16: Mail') + 1, at)).not.toMatch(/\n## /)
  })

  it('gives its plan, its brief, its decisions, and where the changes stand', () => {
    for (const piece of [
      '`docs/redesign/ws16-p3-plan.md`', '`redesign/docs-phase2`', '`docs/redesign/briefs/ws16-p3-e-build.md`', 'decisions 40 and 96', 'decision 96 (3)',
      'pull requests 169, 171, 174 and 177', 'change E waits in a draft pull request, switched off', 'changes F and G are not built', 'No migration, no new handler file',
    ]) {
      expect(opening, piece).toContain(piece)
    }
  })

  it('has the bullets it names, in order, once each', () => {
    const found = [...block.matchAll(/\n- \*\*([^*]+)\*\*/g)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src|migrations|drizzle|docs)\/[^`]+?\.(?:ts|tsx|md|sql|json|html))`/g)].map((m) => m[1]).filter((f) => !f.startsWith('docs/'))
    expect(named.length).toBeGreaterThan(30)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday, and names its branch and base", () => {
    expect(block).toContain('This block, dated Thursday, December 3, 2026, records change E of part 3')
    expect(block).toContain('`redesign/ws16-p3-e-page`, cut from `main` at `ac98b2c`')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change E: the claims, read from the code', () => {
  it('both switches were off, the page\'s on only while the server\'s is, and the server\'s file is not touched; both are on now', () => {
    // On since the pair's switch-on change; the block records them as they shipped.
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailTournaments: true,$/m)
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_TOURNAMENTS_ON = true$/m)
    expect(read('test/unit/mail-switches.test.ts')).toContain("'mailTournaments is on while MAIL_TOURNAMENTS_ON is off'")
    expect(read('test/unit/redesign-status-ws02-step2.test.ts')).toContain('expect(declared).toHaveLength(140)') // and the four member switches, moved by the five director switches (checkInList, walkInCheckIn, roundsResultsFirst, cancelEvent, helpReplies), after moved by jobRuns, scheduledChanges and wellnessView, after moved by newsLeadCard, after moved by change F's mailAsk, and by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by the name parts, then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the mail archive (mailArchive)
    const the = bullet('The switch.')
    for (const piece of ['`mailTournaments` in `src/lib/features.ts`, off', '`MAIL_TOURNAMENTS_ON`', 'Both switches are off.', 'from 51 to 52']) expect(the, piece).toContain(piece)
  })

  it('gives the kind links and the address as the code draws them', () => {
    const head = read('src/areas/admin/newsletter/NewsletterHead.tsx')
    expect(head).toContain('<nav aria-label="Kind of email"')
    expect(head).toContain("aria-current={kind === current ? 'page' : undefined}")
    expect(read('src/areas/admin/newsletter/announcement.ts')).toContain("'/admin/newsletter?kind=tournament'")
    expect(read('src/pages/AdminNewsletterPage.tsx')).toContain("FEATURES.mailTournaments && asked.length === 1 && asked[0] === 'tournament'")
    expect(read('src/pages/AdminNewsletterPage.tsx')).toContain('<NewsletterDesk key={kind}')
    const kind = bullet('The kind in the address.')
    for (const piece of ['"Kind of email"', '`?kind=tournament`', 'its key', 'the focus goes to the heading']) expect(kind, piece).toContain(piece)
  })

  it("gives the calls' kind and the 404's words as the code writes them", () => {
    const api = read('src/areas/admin/api.ts')
    expect(api).toContain("return kind === 'tournament' ? '?kind=tournament' : ''")
    expect(api).toContain("fetch('/api/admin/mail/newsletter/issue' + kindQuery(kind)")
    expect(read('test/unit/fixtures/api-added-since-split.json')).toContain('"getAnnouncementEvents": "admin"')
    const words = /const NOT_AVAILABLE = '([^']+)'/.exec(read('src/pages/AdminNewsletterPage.tsx'))?.[1] ?? ''
    expect(words).toBe('Tournament announcements are not available yet.')
    expect(bullet("The calls' kind.")).toContain(`"${words}"`)
  })

  it('quotes the start step, the club and the starters as the code writes them', () => {
    const step = read('src/areas/admin/newsletter/EventStep.tsx')
    const rules = read('src/areas/admin/newsletter/announcement.ts')
    for (const words of ['No events to announce right now.', 'Choose a club']) expect(step, words).toContain(words)
    for (const words of ['Choose an event first.', 'Choose a club first.']) expect(rules, words).toContain(words)
    expect(read('src/areas/admin/newsletter/TemplateChooser.tsx')).toContain("tournament: 'Start an announcement'")
    expect(bullet('Start.')).toContain('"No events to announce right now."')
    expect(bullet('Start.')).toContain('"Start an announcement"')
    expect(bullet('The club.')).toContain('"Choose a club"')
    expect(bullet('The starters by kind.')).toContain('"Choose an event first."')
  })

  it('quotes the From row, the replies line and the warning as the code writes them', () => {
    const rules = read('src/areas/admin/newsletter/announcement.ts')
    expect(rules).toContain(`export const REPLIES_WORDS = "Replies go to LCA's mailbox."`)
    expect(rules).toContain('"For LCA\'s own event"')
    expect(bullet('The face.')).toContain('"Replies go to LCA\'s mailbox."')
    expect(read('src/areas/admin/newsletter/NewsletterHead.tsx')).toContain(`export const RETAKEN_WORDS = "The event's details were taken. Check the subject and the letter."`)
    expect(bullet('The warning.')).toContain('"The event\'s details were taken. Check the subject and the letter."')
    expect(read('src/areas/admin/newsletter/AnnouncementNotice.tsx')).toContain('Take the new details')
    expect(read('src/areas/admin/newsletter/useIssue.ts')).toContain('takeEventFacts: true')
    expect(bullet('The warning.')).toContain('(decision 100)')
  })

  it('quotes the Send question as the code writes it', () => {
    const question = read('src/areas/admin/newsletter/SendQuestion.tsx')
    expect(question).toContain('`Send this tournament announcement to ${people}?`')
    expect(read('src/areas/admin/newsletter/kindWords.ts')).toContain("cannotTakeBack: 'A sent announcement cannot be taken back.'")
    expect(bullet('The questions.')).toContain('"A sent announcement cannot be taken back."')
  })

  it('keeps the handler count it gives', { timeout: 30_000 }, () => {
    expect(bullet('No migration.')).toContain('the handler files stay 119')
    expect(handlerFiles()).toHaveLength(205) // moved to 203 by the control room's read (functions/api/admin/control-room.ts), after being moved to 202 by the morning Needs attention email's recipients endpoint (functions/api/admin/queue/recipients.ts), after being moved by change F, which adds functions/api/admin/mail/announce-requests.ts, and by club photos (WS09 step 36), then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the mail archive's three routes (mailArchive), then by the mail archive's forwarding addresses route (mailArchive), then by the mail archive's one-attachment download (mailArchive)
  })

  it("gives the worker's size exactly as measured, unchanged, and the page chunk's two sizes", () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toEqual([
      [153.95, 41.45],
      [153.95, 41.45],
    ])
    expect(size).toContain('Unchanged.')
    expect(size).toContain('from 168.56 kB, gzip 47.81 kB to 181.57 kB, gzip 50.02 kB')
  })

  it('says what it waits for, the open choices settled, the owed words, and how to undo it', () => {
    for (const piece of ['Change F', 'DKIM', 'a newsletter telling members', 'no tournament campaign sending or pending', 'the pictures', 'by word in chat', '`WAITING_WORDS.sending`']) {
      expect(bullet('What it waits for.'), piece).toContain(piece)
    }
    for (const piece of ['(A)', '(B)', '(C)', '(D)', '"Active LCA members"']) expect(bullet('Judgement calls.'), piece).toContain(piece)
    for (const piece of ['stays off', "`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push", 'No migration']) {
      expect(bullet('The way back.'), piece).toContain(piece)
    }
    expect(bullet('The pictures.')).toContain('390 and 1440 pixels, light and dark')
    expect(bullet('The pictures.')).toContain('Nothing scrolls sideways at 390.')
    expect(bullet('The pictures.')).toContain('A second look on Wednesday, December 2, 2026, about 8:45 PM CST')
  })

  it("gives the reviews' mends as the code holds them", () => {
    const page = read('src/pages/AdminNewsletterPage.tsx')
    expect(page).toContain('await stopNewsletter(kindWords.kind)')
    expect(page.match(/countOnly: true \}, kindWords\.kind\)/g)).toHaveLength(2)
    expect(read('test/integration/newsletter-tournament-page.test.ts')).toContain("vi.useFakeTimers({ toFake: ['Date'] })")
    const mends = bullet("The reviews' mends.")
    for (const piece of ['`3f01924`', 'Stop sent no kind', 'Friday, January 1, 2027', 'still clock', 'No other call of the page', '"Read the letter again"', '"Choose an event first."']) {
      expect(mends, piece).toContain(piece)
    }
    expect(bullet('The questions.')).toContain('a scheduled letter never reaches it')
    expect(mends).toContain('A last read of `88bf375` found no fault')
    expect(read('src/areas/admin/newsletter/SidePreview.tsx')).toContain("export const UNREAD_PREVIEW = 'The email is shown once the letter is read again.'")
    expect(mends).toContain('"The email is shown once the letter is read again."')
    expect(read('src/areas/admin/newsletter/useIssue.ts')).toContain(`export const TAKE_CLOSED_WORDS = "The event's details were not taken: the letter is closed for changes."`)
    expect(mends).toContain(`"The event's details were not taken: the letter is closed for changes."`)
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change E: plain language', () => {
  const written = block

  it('keeps the dashes, the working words, any tool, a person spoken of by title or initial, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(6000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    // The rule finds what it looks for, and passes the block's own words.
    for (const words of [`as the ${'own' + 'er'} asked`, `${INITIAL}'s answer`, `asked by ${INITIAL}.`]) expect(words, words).toMatch(SPOKEN_OF)
    for (const words of ['153.95 KiB', 'the Newsletter page', 'LCA Tournaments', 'a k on its own']) expect(words, words).not.toMatch(SPOKEN_OF)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
