// test/unit/redesign-status-ws16-p3-c.test.ts
//
// REDESIGN_STATUS.md records WS16 part 3's change C: the tournament
// announcement's look and its sender. Light, as change B's record test is,
// this file reads only this block, from its heading to the next heading.
// Pinned: the place, once, after change B and before the WS16 decisions;
// the bold names of its bullets, in order; that every file it names is in
// the tree; the claims that keep the record and the code from drifting,
// each read from the source: the sender, the fixed words of the look, the
// words of the switch and the look guards, the switch still off, the
// handler count and the worker's two sizes against the guard; and the
// plain-language rules over what the block wrote. Its date is the commit's
// day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectRoutes } from './routes'
import { DEFAULT_REPLY_TO, LIST_SENDERS } from '../../domain/mail/addresses'
import { EVENT_UNUSABLE_WORDS, TEST_CLUB_GONE_WORDS, TEST_NO_EVENT_WORDS } from '../../domain/mail/eventFacts'
import { TOURNAMENT_FROM_PAGE_WORDS } from '../../domain/mail/letterKinds'
import { TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { TOURNAMENT_WORDS } from '../../domain/mail/tournamentLayout'
import { EVENT_OVER_WORDS, LOOK_UNKNOWN_WORDS, TOURNAMENTS_OFF_WORDS, TOURNAMENT_LIST_LOOK_WORDS, TOURNAMENT_LOOK_ELSEWHERE_WORDS } from '../../functions/utils/admin/campaigns'
import { ANNOUNCEMENT_SEND_WORDS } from '../../domain/mail/sendLater'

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
/** The site's person spoken of from outside, by title or by a lone capital K used as a name; a decision is named by its number. */
const OWNER_SPOKEN_OF = /\b[Tt]he [Oo]wner\b|\bK\b|\bK's\b/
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

const BEFORE = '#### WS16 part 3, change B: a tournament letter carries its club and its event'
const BLOCK = "#### WS16 part 3, change C: the tournament announcement's look and sender"
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraphs, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The sender.', 'The look.', 'The registration box.', 'The site and the worker.', 'The test send.', 'The switch on sending.', 'The paths checked.',
  'The switch.', "The worker's size.", 'What it waits for.', 'Before the switch goes on.', 'Judgement calls.', 'Files.', 'Tests.', 'The way back.',
]

/** The handler files under functions/api, as test/unit/routes.test.ts counts them. */
const handlerFiles = () => collectRoutes(join(ROOT, 'functions')).map((s) => s.join('/')).filter((r) => r.startsWith('api/'))

describe('REDESIGN_STATUS.md, WS16 part 3, change C: its place and its parts', () => {
  it('sits once, inside WS16, after change B and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const before = status.indexOf(`\n${BEFORE}\n`)
    const at = status.indexOf(`\n${BLOCK}\n`)
    const after = status.indexOf(`\n${AFTER}\n`)
    expect(before).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(before)
    expect(after).toBeGreaterThan(at)
    expect(status.slice(before, at)).not.toContain('\n### ')
    expect(status.slice(status.indexOf('\n## WS16: Mail') + 1, at)).not.toMatch(/\n## /)
  })

  it('gives its plan, its decisions, and where the changes stand', () => {
    for (const piece of ['`docs/redesign/ws16-p3-plan.md`', '`redesign/docs-phase2`', 'decisions 79 and 96', 'pull requests 169 and 171', 'change C waits in a draft pull request, switched off', 'changes D to G are not built']) {
      expect(opening, piece).toContain(piece)
    }
  })

  it('has the bullets it names, in order, once each', () => {
    const found = [...block.matchAll(/\n- \*\*([^*]+)\*\*/g)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src|migrations|drizzle|docs)\/[^`]+?\.(?:ts|tsx|md|sql|json|html))`/g)].map((m) => m[1]).filter((f) => !f.startsWith('docs/'))
    expect(named.length).toBeGreaterThan(20)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday", () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, records change C of part 3')
    expect(block).toContain('`e731bb5`')
    expect(block).toContain('`redesign/ws16-p3-c-look`')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change C: the claims, read from the code', () => {
  it('names the sender as the code writes it, with replies where the newsletter\'s go', () => {
    const sender = LIST_SENDERS[TOURNAMENTS_LIST_ID]!
    expect(sender.name).toBe('LCA Tournaments')
    expect(sender.from.startsWith('tournaments@news.')).toBe(true)
    for (const piece of [`"${sender.name}"`, 'the `tournaments` address on the news subdomain', 'decisions 36 and 37', '`REPLY_TO_EMAIL`', '`DEFAULT_REPLY_TO`', "LCA's mailbox"]) expect(bullet('The sender.'), piece).toContain(piece)
    // Replies go to LCA's one mailbox: every list message and the page's test set the reply-to from it.
    expect(DEFAULT_REPLY_TO).toMatch(/^LouisianaChess@/)
    expect(read('functions/utils/admin/campaigns.ts')).toContain('replyTo: env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO')
    expect(read('functions/api/admin/mail/newsletter/test.ts')).toContain('replyTo: context.env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO')
  })

  it('quotes the look\'s fixed words as TOURNAMENT_WORDS holds them', () => {
    const look = bullet('The look.')
    for (const words of [TOURNAMENT_WORDS.bandLabel, TOURNAMENT_WORDS.glance, TOURNAMENT_WORDS.jump, TOURNAMENT_WORDS.questions, TOURNAMENT_WORDS.sentFor]) expect(look, words).toContain(`"${words}`)
    const box = bullet('The registration box.')
    for (const words of [TOURNAMENT_WORDS.registration, TOURNAMENT_WORDS.registerOn, TOURNAMENT_WORDS.fallback, TOURNAMENT_WORDS.organizerSite]) expect(box, words).toContain(`"${words}`)
  })

  it('quotes the words a person reads as the code writes them', () => {
    expect(bullet('The site and the worker.')).toContain(`"${LOOK_UNKNOWN_WORDS}"`)
    expect(bullet('The test send.')).toContain(`"${TEST_NO_EVENT_WORDS}"`)
    expect(bullet('The test send.')).toContain(`"${TOURNAMENT_FROM_PAGE_WORDS}"`)
    expect(bullet('The switch on sending.')).toContain(`"${TOURNAMENTS_OFF_WORDS}"`)
    expect(bullet('The switch on sending.')).toContain(`"${EVENT_OVER_WORDS}"`)
    expect(bullet('The test send.')).toContain(`"${ANNOUNCEMENT_SEND_WORDS.eventUnusable}"`)
    expect(bullet('The site and the worker.')).toContain(`"${EVENT_UNUSABLE_WORDS}"`)
    expect(bullet('The switch on sending.')).toContain(`"${TOURNAMENT_LIST_LOOK_WORDS}"`)
    expect(bullet('The switch on sending.')).toContain(`"${TOURNAMENT_LOOK_ELSEWHERE_WORDS}"`)
    expect(bullet('Judgement calls.')).toContain(`"${TEST_CLUB_GONE_WORDS}"`)
  })

  it('the switch stayed off in this change, and is on now', () => {
    // On since the pair's switch-on change; the block records it as it stood.
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_TOURNAMENTS_ON = true$/m)
    expect(bullet('The switch.')).toContain('`MAIL_TOURNAMENTS_ON` stays false')
    expect(bullet('The switch.')).toContain('a constant built into both the site and the worker, so both change in the same merge')
    // The page's switch came with change E, shipped off, and is on now with the server's.
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailTournaments: true,$/m)
  })

  it('keeps the handler count it gives', { timeout: 30_000 }, () => {
    expect(bullet('Files.')).toContain('The handler files stay 119.')
    expect(handlerFiles()).toHaveLength(203) // moved to 203 by the control room's read (functions/api/admin/control-room.ts), after being moved to 202 by the morning Needs attention email's recipients endpoint (functions/api/admin/queue/recipients.ts), after being moved by change F, which adds functions/api/admin/mail/announce-requests.ts, and by club photos (WS09 step 36), then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the sponsors' one handler file, then by the mail archive's three routes (mailArchive), then by the mail archive's forwarding addresses route (mailArchive), then by the mail archive's one-attachment download (mailArchive)
  })

  it("gives both of the worker's sizes exactly as measured, each under the guard of decision 94, and what is left", () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toHaveLength(2)
    expect(sizes[0]).toEqual([137.21, 37.58])
    // Measured by the full check on the final head, after the second round of mends.
    expect(sizes[1]).toEqual([152.74, 41.09])
    expect(size).toContain('160 KiB, gzip 48 KiB (decision 94)')
    expect(size).toContain('about 7.2 KiB is left')
    for (const [total, gzip] of sizes) {
      expect(total).toBeLessThan(160)
      expect(gzip).toBeLessThan(48)
    }
  })

  it('says what it waits for, what to check before the switch goes on, and how to undo it', () => {
    for (const piece of ['Change D', 'change E', 'pictures of the real page', 'change F', 'DKIM', 'a newsletter telling members']) expect(bullet('What it waits for.'), piece).toContain(piece)
    expect(bullet('Before the switch goes on.')).toContain('No campaign on LCA tournament email may be sending or pending')
    expect(bullet('Before the switch goes on.')).toContain('stop any first')
    expect(bullet('Before the switch goes on.')).toContain('(`sweepCampaigns` 1)')
    expect(read('functions/utils/mail/plan.ts')).toMatch(/sweepBatch: 20, sweepCampaigns: 1 \}/)
    expect(bullet('The switch on sending.')).toContain('The first step inside `listFault`, whatever the switch')
    expect(bullet('Judgement calls.')).toContain('catch all but one: a club set on the letter beside facts that name no club')
    for (const piece of ['stays off', "`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push", 'No migration']) {
      expect(bullet('The way back.'), piece).toContain(piece)
    }
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change C: plain language', () => {
  const written = block

  it('keeps the dashes, the working words, any tool, a person spoken of from outside, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, OWNER_SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    // The person rule finds what it looks for, and passes the block's own words.
    for (const words of ['as the ' + 'owner asked', 'K' + "'s answer", 'asked by ' + 'K.']) expect(words, words).toMatch(OWNER_SPOKEN_OF)
    for (const words of ['152.74 KiB', 'the Newsletter page', 'LCA Tournaments', 'a k on its own']) expect(words, words).not.toMatch(OWNER_SPOKEN_OF)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
