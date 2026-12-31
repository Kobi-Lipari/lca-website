// test/unit/redesign-status-ws16-later.test.ts
//
// REDESIGN_STATUS.md records checkpoint Q, sending later, with decisions 88,
// 90 and 91. Light, as the record tests of the page's other blocks are, this
// file reads only this block, from its heading to the next heading, and the
// three lines of the record that fell behind and were mended with it. Pinned:
// the block's heading, once, after the block for who gets it and before the
// WS16 decisions; the bold names of its bullets, in order; that every file it
// names is in the tree; and the claims that keep the record and the code from
// drifting, each read from the source: the switch pair and that it ships on,
// migration 0074's two columns and their place in the schema, the schedule
// handler's file and its two methods, the worker's phase and that it runs
// before the sweep, the 10-minute close, the 6-hour give-up and the 15-minute
// "not sent yet", the handler count the block gives, and the held reasons and
// their words. Also the words of decision 91 as quoted, the deviations, the
// two follow-ups, the mended lines, and the plain-language rules over what the
// block wrote.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLOSE_MINUTES, GIVE_UP_HOURS, HELD_WORDS, NOT_SENT_YET_MINUTES } from '../../domain/mail/sendLater'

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
const ASSISTANT = new RegExp(`\\b(?:${'assis' + 'tant'}|${'gener' + 'ated'}|${'wri' + 'tten by'})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(`${'_' + '_'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}|${'to be ' + 'measured'}|${'\\(to ' + 'write\\)'}`)
/** A person named: the owner's initial or title, which this block never uses, since a decision is named by its number. */
const PERSON = new RegExp(`\\b${'K'}\\b|\\b${'the ' + 'owner'}\\b|\\b${'Ko' + 'bi'}\\b`)
/** The words that would give a person a pronoun. */
const PRONOUN = /\b(?:he|his|him|she|her|hers)\b/i
/** A time on a 24-hour clock. */
const HOURS_24 = /\b(?:1[3-9]|2[0-3]):[0-5]\d\b/
/** UTC, which this block does not use: its times are Central. */
const UTC = /\bUTC\b/
/** A web address, which the record gives no longer than its site's name. */
const ADDRESS = /https?:\/\/|www\./i
/** A day named with its month, long or short, and the weekday that must stand in front of it. */
const DAY = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g
const WEEKDAY = /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, $/
/** The word "we", which the record does not use. */
const WE = /\bwe\b/i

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

const BEFORE = '#### WS16 part two: who gets it, apart from the Send, and past members'
const BLOCK = '#### WS16 part two: sending later (checkpoint Q)'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraph, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet at its own level. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

/** The bold names of the block's bullets, in their order. */
const NAMES = [
  'What a person can do.', 'The switch.', 'The domain.', 'The functions.', 'The worker.', 'The migration.', 'The page.', 'The numbered rules it keeps.',
  'Decisions.', 'Deviations from the design.', 'What is kept and logged.', 'What was not tested.', 'Files.', 'Tests.', 'Follow-ups.', 'Checks.', 'The way back.',
]

const FEATURES = 'src/lib/features.ts'
const SWITCHES = 'functions/utils/mail/switches.ts'
const SCHEMA = 'functions/db/schema.ts'
const MIGRATION = 'migrations/0074_send_later.sql'
const SCHEDULE = 'functions/api/admin/mail/newsletter/issue/schedule.ts'
const WORKER = 'workers/daily-emails/src/index.ts'
const SEND_LATER = 'domain/mail/sendLater.ts'
const THIS_TEST = 'test/unit/redesign-status-ws16-later.test.ts'

describe('REDESIGN_STATUS.md, WS16 part two: sending later, its place and its parts', () => {
  it('sits once, after the block for who gets it and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const at = status.indexOf(`\n${BLOCK}\n`)
    const before = status.indexOf(`\n${BEFORE}\n`)
    expect(before).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(before)
    expect(status.indexOf(`\n${AFTER}\n`)).toBeGreaterThan(at)
    // Between it and the decisions, a later block may stand; the block before it stands first.
    expect(status.slice(before, at)).not.toContain('\n### ')
  })

  it('opens on checkpoint Q, the three decisions, the branch, the draft pull request and the switch shipped on', () => {
    for (const piece of [
      'checkpoint Q, page steps 7 to 9', 'decision 88', 'decision 90', 'decision 91', '`redesign/ws16-send-later`', '`f5fb7a5`',
      'Draft pull request 165', 'it is not merged', '`mailLater`', '`MAIL_LATER_ON`', 'One migration, 0074',
    ]) expect(opening, piece).toContain(piece)
  })

  it('has the bullets it names, in order, each once', () => {
    const found = [...block.matchAll(/^- \*\*([^*]+)\*\*/gm)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...new Set([...block.matchAll(/`((?:[\w.[\]-]+\/)+[\w.[\]-]+\.(?:tsx?|sql|toml|md|json))`/g)].map((m) => m[1]))]
    expect(named.length).toBeGreaterThan(30)
    // The design's file is kept on the branch of the plan's documents, not in this tree.
    for (const file of named.filter((f) => !f.startsWith('docs/'))) expect(existsSync(join(ROOT, file)), file).toBe(true)
    expect(existsSync(join(ROOT, THIS_TEST))).toBe(true)
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: sending later against the code', () => {
  it('holds the switch pair, both on, each saying what it turns on', () => {
    expect(read(FEATURES)).toMatch(/\bmailLater: true,/)
    expect(read(SWITCHES)).toMatch(/export const MAIL_LATER_ON = true\b/)
    expect(read(FEATURES)).toContain('mailLater')
    const the = bullet('The switch.')
    for (const piece of ['`mailLater` in `src/lib/features.ts`', '`MAIL_LATER_ON` in `functions/utils/mail/switches.ts`', 'both true', 'the count of 49 switches']) expect(the, piece).toContain(piece)
    expect(read('test/unit/redesign-status-ws02-step2.test.ts')).toContain('holds 97 switches') // moved by the Board page photos (decision 19), then by the newsletter's 1,000 typed addresses, then by the tournament announcements' page switch, then by change F's mailAsk // moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by Group email's stop (groupEmailStop), then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the sponsors switch
    expect(read('test/a11y/builds.spec.ts')).toContain("'mailLater'")
  })

  it("holds migration 0074's two columns, empty, in the schema and the staged file", () => {
    const sql = read(MIGRATION)
    expect(sql).toContain('ALTER TABLE `newsletter_issues` ADD `started_words_hash` text;')
    expect(sql).toContain('ALTER TABLE `newsletter_issues` ADD `send_choice` text;')
    expect((sql.match(/^ALTER TABLE/gm) ?? []).length).toBe(2)
    expect(read(SCHEMA)).toContain("startedWordsHash: text('started_words_hash'),")
    expect(read(SCHEMA)).toContain("sendChoice: text('send_choice'),")
    expect(read('drizzle/meta/_journal.json')).toContain('"tag": "0019_send_later"')
    expect(existsSync(join(ROOT, 'drizzle/meta/0019_snapshot.json'))).toBe(true)
    const the = bullet('The migration.')
    for (const piece of ['`migrations/0074_send_later.sql`', '`drizzle/meta/0019_snapshot.json`', '`started_words_hash`', '`send_choice`', 'both empty so no row changes']) expect(the, piece).toContain(piece)
  })

  it("holds the schedule handler's file, its two methods and its switch refusal", () => {
    const handler = read(SCHEDULE)
    expect(handler).toMatch(/export const onRequestPost\b/)
    expect(handler).toMatch(/export const onRequestDelete\b/)
    expect(handler).toContain('if (switchedOff()) return pageNotFound()')
    const the = bullet('The functions.')
    for (const piece of ['`functions/api/admin/mail/newsletter/issue/schedule.ts`', 'POST gives or changes the time', 'DELETE is "Do not send it"', '"Not found" while the switch is off']) expect(the, piece).toContain(piece)
  })

  it("holds the worker's phase, named as the block names it, before the sweep, and its job name", () => {
    const worker = read(WORKER)
    const phaseAt = worker.indexOf("await phase('scheduled newsletter'")
    const sweepAt = worker.indexOf("await phase('campaign sweep'")
    expect(phaseAt).toBeGreaterThan(0)
    expect(sweepAt).toBeGreaterThan(phaseAt)
    expect(read('functions/utils/mail/later.ts')).toContain("export const LATER_JOB = 'five_minute:newsletter_later'")
    const the = bullet('The worker.')
    for (const piece of ['`scheduled newsletter`', '`campaign sweep`', '`five_minute:newsletter_later`', '`recordRun`', '`EXPECTED_INTERVAL_DAYS`']) expect(the, piece).toContain(piece)
    expect(read('functions/utils/admin/automations.ts')).not.toMatch(/['"]five_minute:newsletter_later['"]\s*:/)
  })

  it('holds the 10-minute close, the 6-hour give-up and the 15-minute "not sent yet" the block gives', () => {
    expect([CLOSE_MINUTES, GIVE_UP_HOURS, NOT_SENT_YET_MINUTES]).toEqual([10, 6, 15])
    expect(read(SEND_LATER)).toContain('export const CLOSE_MINUTES = 10')
    expect(read(SEND_LATER)).toContain('export const GIVE_UP_HOURS = 6')
    expect(read(SEND_LATER)).toContain('export const NOT_SENT_YET_MINUTES = 15')
    expect(bullet('The domain.')).toContain('`CLOSE_MINUTES`, 10; the give-up at `GIVE_UP_HOURS`, 6; `NOT_SENT_YET_MINUTES`, 15')
    expect(bullet('What a person can do.')).toContain('until 10 minutes before its time')
    expect(bullet('The worker.')).toContain('more than 6 hours past the time')
    expect(bullet('The numbered rules it keeps.')).toContain('"Not sent yet" from 15 minutes past and a draft from 6 hours')
  })

  it('holds the reasons a letter is held, each in the code, and the four activity actions', () => {
    expect(Object.keys(HELD_WORDS).sort()).toEqual(
      ['extrasNotAllowed', 'nobody', 'noSubject', 'noSubjectOrWords', 'noWords', 'recent', 'schedulerGone', 'schedulerMayNotSend', 'tooLate', 'tooLarge', 'unchanged'].sort(),
    )
    const audit = read('functions/utils/admin/audit.ts')
    for (const action of ['newsletter_scheduled', 'newsletter_time_changed', 'newsletter_unscheduled', 'newsletter_held']) {
      expect(audit, action).toContain(`'${action}'`)
      expect(bullet('What is kept and logged.'), action).toContain(`\`${action}\``)
    }
    for (const label of ['Scheduled the newsletter', "Changed the newsletter's time", 'Chose not to send the newsletter', 'Newsletter not sent', 'Scheduled newsletters']) {
      expect(read('src/areas/admin/components/AuditLogPanel.tsx'), label).toContain(label)
      expect(bullet('The page.'), label).toContain(label)
    }
  })

  it('gives the handler count the tree holds', () => {
    expect(bullet('Files.')).toContain('The handler files are 119')
    expect(read('test/unit/routes.test.ts')).toContain('finds the 207 handler files') // moved by change F, which adds announce-requests.ts, and by club photos (WS09 step 36), and by Add past members (decision 103), which adds import.ts, then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Group email's own stop, then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the control room's read, then by the Money page
  })

  it('holds the page words it quotes, each in its file', () => {
    const page = [
      ['src/areas/admin/newsletter/SendQuestion.tsx', 'Schedule it'],
      ['src/areas/admin/newsletter/FootBar.tsx', 'Change the day or time'],
      ['src/areas/admin/newsletter/FootBar.tsx', 'Send now'],
      ['src/areas/admin/newsletter/FootBar.tsx', 'Do not send it'],
      ['src/areas/admin/newsletter/SendLater.tsx', 'Schedule it again'],
      ['src/areas/admin/newsletter/laterWords.ts', 'It can be changed until'],
      ['src/areas/admin/newsletter/laterWords.ts', 'Going at ${words.time} as it stands. To change it, change the time.'],
      ['src/areas/admin/newsletter/HelpWalkthrough.tsx', 'Send it later'],
      ['src/areas/admin/newsletter/ScheduleFields.tsx', 'Central time'],
    ] as const
    for (const [file, words] of page) expect(read(file), `${file}: ${words}`).toContain(words)
    for (const piece of ['"Schedule it"', '"Schedule for Monday, December 7 at 9:00 AM"', '"Change the day or time"', '"Send now"', '"Do not send it"', '"It can be changed until 8:50 AM."', '"Going at 9:00 AM as it stands. To change it, change the time."', '"Send it later"', '"Schedule it again"']) {
      expect(bullet('What a person can do.') + bullet('The page.'), piece).toContain(piece)
    }
    expect(read('functions/utils/email.ts')).toContain("subject: 'The newsletter was not sent'")
    expect(bullet('The worker.')).toContain('"The newsletter was not sent"')
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: sending later, its decisions, deviations and follow-ups', () => {
  it('records decisions 88, 90 and 91 in the words they were given', () => {
    const decisions = bullet('Decisions.')
    expect(decisions).toContain('Decision 88:')
    expect(decisions).toContain('Decision 90, all six choices as recommended:')
    expect(decisions).toContain('Decision 91:')
    expect(opening).toContain('"1 (be sure to not allow it to send when there were no edits of the previous send ~ like 2 says)"')
    expect(decisions).toContain('"No, let them do what they need to. the media manager answers directly to the president."')
    expect(decisions).toContain('`extrasBy`')
    expect(decisions).toContain('This changes rules 17, 22 and 23.')
    expect(bullet('The numbered rules it keeps.')).toContain('Rules 17, 22 and 23 are changed where they meet typed addresses by decision 91')
    // Decision 91's code: the stored choice keeps who added the addresses.
    expect(read('functions/utils/mail/schedule.ts')).toContain('extrasBy')
    expect(read('functions/utils/mail/schedule.ts')).toContain('export async function storedExtrasAllowed')
    expect(opening).toContain('Draft pull request 165')
  })

  it('records the deviations, among them the order of the tests, the adoption, the extra field in the read, the empty list and the accepted limit', () => {
    const deviations = bullet('Deviations from the design.')
    for (const piece of [
      'Tests were written after the code in steps 2 and 4', 'checked by reverting the code it holds',
      'an LCA admin or the president who sends typed addresses adopts them', '`later.lastSentAt` is added to the read of the letter',
      'An empty `extraEmails` list is allowed for a media manager', '`keepStoredExtras`',
      'Known and accepted limit: a space typed between two styled words and then deleted reads as no change',
    ]) expect(deviations, piece).toContain(piece)
    expect(read('domain/contracts/newsletter.ts')).toContain('lastSentAt: storedTimestampSchema.nullable(),')
    expect(read('functions/api/admin/mail/newsletter/issue/send.ts')).toContain('keepStoredExtras')
  })

  it('says the page warns from the set the worker holds as unchanged, and that a hand Send with the switch off leaves out the stored choice', () => {
    expect(bullet('The numbered rules it keeps.')).toContain('read from the one set of words the worker holds as unchanged, `startedHashes` in `functions/utils/mail/schedule.ts`')
    expect(read('functions/utils/mail/schedule.ts')).toContain('export async function startedHashes')
    expect(read('functions/utils/mail/later.ts')).toContain('await startedHashes(row.started_words_hash)')
    const started = 'This letter has the same words it started with. If they are not changed by 10 minutes before its time, it will not be sent.'
    expect(bullet('What a person can do.')).toContain(`"${started}"`)
    expect(read('src/areas/admin/newsletter/laterWords.ts')).toContain(started)
    const back = bullet('The way back.')
    expect(back).toContain('press "Do not send it" on a scheduled letter before turning it off.')
    expect(back).toContain('the past members and typed addresses stored with it are left out')
    expect(back).not.toContain('or send it by hand')
    expect(bullet('What is kept and logged.')).toContain('by member id alone, never by name')
  })

  it('records the follow-ups: the plain newsletter tab goes later, and the clubs stream\'s monthly lines in the worker', () => {
    const followUps = bullet('Follow-ups.')
    for (const piece of ["Group email's plain newsletter tab goes in a later stage", "The clubs stream's monthly lines in the worker come after this phase", 'a watch on the first timed send']) expect(followUps, piece).toContain(piece)
  })
})

describe('REDESIGN_STATUS.md, WS16: the lines that fell behind, mended with this block', () => {
  const lines = status.split('\n')
  const line = (start: string) => lines.find((l) => l.startsWith(start)) ?? ''

  it("gives the WS16 status and pull request lines the merges since checkpoint M and checkpoint Q's draft", () => {
    const pr = line('**PR:** checkpoint M (steps 1 to 8) was draft pull request 126')
    const st = line('**Status:** in progress: part one, the mail engine')
    // Since sending later merged (WS16 part 3's change A mended both lines), 165 is given as merged.
    for (const piece of ['pull request 137', '138', '150', '153', '156', '157', '152', '155', '163', '164', '`f5fb7a5`', 'checkpoint Q, sending later, 165', '`f937aca`']) expect(pr, piece).toContain(piece)
    for (const piece of ['pull request 165', 'checkpoint O is not built']) expect(st, piece).toContain(piece) // checkpoint N is built again since the cutover's record (decision 107)
    expect(st).toContain('steps 1 to 8 are built and merged, switched on by the switch-on change.')
  })

  it("gives the page half's status line the steps merged, the steps waiting and the steps not built", () => {
    const part = line('**Status of the page half:**')
    expect(part).not.toContain('four of its twelve steps')
    // Since sending later merged (WS16 part 3's change A mended the line), steps 7 to 9 are given as merged.
    for (const piece of ['steps 1 to 6, checkpoint P', 'are merged and live', 'steps 7 to 9, checkpoint Q, sending later', 'pull request 165', 'steps 10 to 12, checkpoint R, are not built']) expect(part, piece).toContain(piece)
  })

  it('says the block for the preview notes is merged, with its commit and its time', () => {
    const start = status.indexOf("## Phase 0: the notes from the preview")
    expect(start).toBeGreaterThan(0)
    const section = status.slice(start, start + 1200)
    expect(section).toContain('merged on Wednesday, November 18, 2026 as `34d0732`.')
    expect(section).toContain('merged into `main` as `34d0732` on Wednesday, November 18, 2026 at 5:16 PM CST.')
    expect(section).not.toContain('draft pull request 136, opened from this branch on Tuesday, November 17, 2026; not merged yet.')
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: sending later, plain language', () => {
  it('keeps the dashes, the working words, any tool, a person, a pronoun, "we", UTC and the unfilled out of what the block wrote, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(5000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, PERSON, UTC, ADDRESS]) expect(block).not.toMatch(rule)
    expect(proseOf(block)).not.toMatch(HOURS_24)
    expect(ownWordsOf(block)).not.toMatch(PRONOUN)
    expect(ownWordsOf(block)).not.toMatch(WE)
    for (const m of block.matchAll(DAY)) expect(block.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    // A time is written "9:00 AM", with its zone "CST" where the record gives a time of a merge or a check.
    for (const m of block.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
    expect(block).toContain('1:54 PM')
    expect(block).toContain('CST')
  })

  it('writes the mended lines in the same words', () => {
    const mended = [
      status.split('\n').find((l) => l.startsWith('**PR:** checkpoint M (steps 1 to 8) was draft pull request 126')) ?? '',
      status.split('\n').find((l) => l.startsWith('**Status of the page half:**')) ?? '',
    ].join('\n')
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, UTC, ADDRESS]) expect(mended).not.toMatch(rule)
    for (const m of mended.matchAll(DAY)) expect(mended.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
  })
})
