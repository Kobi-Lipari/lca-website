// test/unit/mail-switches.test.ts
//
// mailLists, the switch for the LCA newsletter list and its links, has a
// server half, since the functions and the workers cannot read
// src/lib/features.ts (brief 0.2): MAIL_LISTS_ON in
// functions/utils/mail/switches.ts. The two are turned on in the same
// change, so they are held equal here in the four ways
// test/unit/creation-switch.test.ts holds CREATION_ROLES_ON to
// standingDirectors: as the modules export them; as each file writes its
// value, once, the way vite.config.ts's switchInBuild reads
// src/lib/features.ts; by the comment above the constant, which says what
// it turns on and names the switch and this file; and by the constant's
// file reading no setting of its environment, so nothing outside the code
// can turn it on.
//
// mailPage, the newsletter's own page (WS16 part two, page step 3), has its
// server half in the same file, MAIL_PAGE_ON, held to mailPage the same
// four ways. The page rests on the newsletter list, so MAIL_PAGE_ON is on
// only while MAIL_LISTS_ON is, as the modules export them and as the file
// writes them: a change that turns the page on alone turns this file red.
// mailPageSend, the real Send on that page, has its server half there too,
// MAIL_PAGE_SEND_ON, held to mailPageSend the same four ways, and on only
// while MAIL_PAGE_ON is. mailLater, sending a letter later, has its server
// half there too, MAIL_LATER_ON, held to mailLater the same four ways, and on
// only while MAIL_PAGE_SEND_ON is.
//
// MAIL_TOURNAMENTS_ON, LCA tournament email on the Newsletter page's
// endpoints and in the worker (WS16 part 3, change A, decision 96), is held
// here as written once, as true or false, by a one-line comment that says
// what it turns on and what it waits for, reading no setting of its
// environment, and on only while MAIL_PAGE_ON is. Its page half,
// mailTournaments in src/lib/features.ts, came with the page (change E): the
// page's switch is on only while MAIL_TOURNAMENTS_ON is and mailPage is, as
// the modules export them and as the two files write them, so a change that
// turns the page half on alone turns this file red. The server's file is the
// worker's, so its comment is left as change A wrote it.
//
// mailAsk, asking LCA to announce an event (WS16 part 3, change F,
// decision 96 (5)), has its server half there too, MAIL_ASK_ON, held to
// mailAsk the same four ways, and on only while MAIL_TOURNAMENTS_ON is:
// a request is for an announcement that cannot be sent otherwise.
//
// mailTools, the mail tools of checkpoint N (decision 107: the Media manager
// seat's News posts and site banners, their Admin activity rows and the Not
// delivered list), has its server half there too, MAIL_TOOLS_ON, held to
// mailTools the same four ways. It rests on no other mail switch.
//
// letterPictures, pictures in a newsletter letter, has its server half
// there too, MAIL_PICTURES_ON, held to letterPictures the same four ways.
// It rests on no other mail switch.
//
// MAIL_SENDER, the service that sends every email, follows no switch: it
// changes only in a pull request of its own. It is held here as written
// once, in its one line, and assigned in no other file of the server or
// the workers. Since WS16 step 7 that line may name either service, so the
// cutover's change, the same line with 'ses', leaves this file green; and
// 'ses' only with WORKERS_PLAN 'paid', since the cutover waits for Workers
// Paid (Q42, settled): on the free plan the sender can only be
// 'resend'.
//
// The two settings of WS16 step 2 follow no switch either: WORKERS_PLAN,
// the hosting plan the mail engine's budgets are sized for, and
// COMPLAINT_STOPS_OTHER_SENDERS, what a spam report stops besides its own
// list. Each is held as written once, with either of its values, so the
// change that follows the word on Workers Paid and a change of the setting
// each leave this file green, and assigned in no other file.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import {
  COMPLAINT_STOPS_OTHER_SENDERS,
  MAIL_ASK_ON,
  MAIL_LATER_ON,
  MAIL_LISTS_ON,
  MAIL_PAGE_ON,
  MAIL_PAGE_SEND_ON,
  MAIL_SENDER,
  MAIL_PICTURES_ON,
  MAIL_ARCHIVE_ON,
  MAIL_TOOLS_ON,
  MAIL_TOURNAMENTS_ON,
  WORKERS_PLAN,
} from '../../functions/utils/mail/switches'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const FILE = 'functions/utils/mail/switches.ts'

/** The switch's value as src/lib/features.ts writes it: the one `name: true,` or `name: false,` line. */
function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

/** The constant's value as its file writes it: the one `export const NAME = true` or `= false` line. */
function constantWritten(path: string, name: string): boolean {
  const found = [...read(path).matchAll(new RegExp(`^export const ${name} = (true|false)$`, 'gm'))]
  expect(found, `${name} is set once in ${path}`).toHaveLength(1)
  return found[0][1] === 'true'
}

/** Every file of code under a folder, its own folders included, but for installed packages and build state. */
function codeUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : codeUnder(path)
    return /\.(?:ts|tsx|js|mjs)$/.test(entry.name) ? [path] : []
  })
}

/** A line that gives MAIL_SENDER a value: a declaration or an assignment, never a comparison. */
const ASSIGNS = /\bMAIL_SENDER\b(?:\s*:\s*[\w|' ]+?)?\s*=(?![=>])/

const PAIRS = [
  { feature: 'mailLists', constant: 'MAIL_LISTS_ON', file: FILE, value: MAIL_LISTS_ON },
  { feature: 'mailPage', constant: 'MAIL_PAGE_ON', file: FILE, value: MAIL_PAGE_ON },
  { feature: 'mailPageSend', constant: 'MAIL_PAGE_SEND_ON', file: FILE, value: MAIL_PAGE_SEND_ON },
  { feature: 'mailLater', constant: 'MAIL_LATER_ON', file: FILE, value: MAIL_LATER_ON },
  { feature: 'mailAsk', constant: 'MAIL_ASK_ON', file: FILE, value: MAIL_ASK_ON },
  { feature: 'mailTools', constant: 'MAIL_TOOLS_ON', file: FILE, value: MAIL_TOOLS_ON },
  // The mail archive: off, with its server half, until the archive Worker is running (docs/runbook.md, "Starting the mail archive").
  { feature: 'mailArchive', constant: 'MAIL_ARCHIVE_ON', file: FILE, value: MAIL_ARCHIVE_ON },
  { feature: 'letterPictures', constant: 'MAIL_PICTURES_ON', file: FILE, value: MAIL_PICTURES_ON },
] as const

describe.each(PAIRS)('$constant follows $feature', (pair) => {
  it(`${pair.constant} equals FEATURES.${pair.feature}`, () => {
    expect(typeof pair.value).toBe('boolean')
    expect(pair.value).toBe(FEATURES[pair.feature])
  })

  it(`functions/utils/mail/switches.ts writes ${pair.constant} as src/lib/features.ts writes ${pair.feature}`, () => {
    expect(constantWritten(pair.file, pair.constant)).toBe(switchWritten(pair.feature))
  })

  it(`${pair.constant} says what it turns on and names its switch and this file`, () => {
    const text = read(pair.file)
    const at = text.indexOf(`export const ${pair.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(pair.feature)
    expect(comment).toContain('test/unit/mail-switches.test.ts')
  })

  it('reads no setting of the environment: constants in the code alone', () => {
    expect(read(pair.file)).not.toMatch(/\benv\b|process\.|import\.meta/)
  })
})

describe('MAIL_PAGE_ON rests on MAIL_LISTS_ON', () => {
  /** What is wrong with the two constants as a file writes them: the page on while the newsletter list is off. */
  const pageFault = (text: string): string | null => {
    const lists = /^export const MAIL_LISTS_ON = (true|false)$/m.exec(text)?.[1]
    const page = /^export const MAIL_PAGE_ON = (true|false)$/m.exec(text)?.[1]
    if (lists === undefined || page === undefined) return 'each constant is written once'
    return page === 'true' && lists !== 'true' ? 'MAIL_PAGE_ON is on while MAIL_LISTS_ON is off' : null
  }

  it('is on only while MAIL_LISTS_ON is, as the module exports them and as the file writes them, and so are the two switches', () => {
    if (MAIL_PAGE_ON) expect(MAIL_LISTS_ON).toBe(true)
    if (FEATURES.mailPage) expect(FEATURES.mailLists).toBe(true)
    expect(pageFault(read(FILE))).toBeNull()
    // The same file with the page turned on alone is refused; with the list on as well it passes.
    const at = (lists: boolean, page: boolean) =>
      read(FILE)
        .replace(/^export const MAIL_LISTS_ON = (?:true|false)$/m, `export const MAIL_LISTS_ON = ${lists}`)
        .replace(/^export const MAIL_PAGE_ON = (?:true|false)$/m, `export const MAIL_PAGE_ON = ${page}`)
    expect(pageFault(at(false, true))).toBe('MAIL_PAGE_ON is on while MAIL_LISTS_ON is off')
    expect(pageFault(at(true, true))).toBeNull()
    expect(pageFault(at(true, false))).toBeNull()
    expect(pageFault(at(false, false))).toBeNull()
  })
})

describe('MAIL_PAGE_SEND_ON rests on MAIL_PAGE_ON', () => {
  /** What is wrong with the two constants as a file writes them: the page's Send on while the page is off. */
  const sendFault = (text: string): string | null => {
    const page = /^export const MAIL_PAGE_ON = (true|false)$/m.exec(text)?.[1]
    const send = /^export const MAIL_PAGE_SEND_ON = (true|false)$/m.exec(text)?.[1]
    if (page === undefined || send === undefined) return 'each constant is written once'
    return send === 'true' && page !== 'true' ? 'MAIL_PAGE_SEND_ON is on while MAIL_PAGE_ON is off' : null
  }

  it('is on only while MAIL_PAGE_ON is, as the module exports them and as the file writes them, and so are the two switches', () => {
    if (MAIL_PAGE_SEND_ON) expect(MAIL_PAGE_ON).toBe(true)
    if (FEATURES.mailPageSend) expect(FEATURES.mailPage).toBe(true)
    expect(sendFault(read(FILE))).toBeNull()
    // The same file with the Send turned on alone is refused; with the page on as well it passes.
    const at = (page: boolean, send: boolean) =>
      read(FILE)
        .replace(/^export const MAIL_PAGE_ON = (?:true|false)$/m, `export const MAIL_PAGE_ON = ${page}`)
        .replace(/^export const MAIL_PAGE_SEND_ON = (?:true|false)$/m, `export const MAIL_PAGE_SEND_ON = ${send}`)
    expect(sendFault(at(false, true))).toBe('MAIL_PAGE_SEND_ON is on while MAIL_PAGE_ON is off')
    expect(sendFault(at(true, true))).toBeNull()
    expect(sendFault(at(true, false))).toBeNull()
    expect(sendFault(at(false, false))).toBeNull()
  })
})

describe('MAIL_LATER_ON rests on MAIL_PAGE_SEND_ON', () => {
  /** What is wrong with the two constants as a file writes them: sending later on while the page's Send is off. */
  const laterFault = (text: string): string | null => {
    const send = /^export const MAIL_PAGE_SEND_ON = (true|false)$/m.exec(text)?.[1]
    const later = /^export const MAIL_LATER_ON = (true|false)$/m.exec(text)?.[1]
    if (send === undefined || later === undefined) return 'each constant is written once'
    return later === 'true' && send !== 'true' ? 'MAIL_LATER_ON is on while MAIL_PAGE_SEND_ON is off' : null
  }

  it('is on only while MAIL_PAGE_SEND_ON is, as the module exports them and as the file writes them, and so are the two switches', () => {
    if (MAIL_LATER_ON) expect(MAIL_PAGE_SEND_ON).toBe(true)
    if (FEATURES.mailLater) expect(FEATURES.mailPageSend).toBe(true)
    expect(laterFault(read(FILE))).toBeNull()
    // The same file with sending later turned on alone is refused; with the Send on as well it passes.
    const at = (send: boolean, later: boolean) =>
      read(FILE)
        .replace(/^export const MAIL_PAGE_SEND_ON = (?:true|false)$/m, `export const MAIL_PAGE_SEND_ON = ${send}`)
        .replace(/^export const MAIL_LATER_ON = (?:true|false)$/m, `export const MAIL_LATER_ON = ${later}`)
    expect(laterFault(at(false, true))).toBe('MAIL_LATER_ON is on while MAIL_PAGE_SEND_ON is off')
    expect(laterFault(at(true, true))).toBeNull()
    expect(laterFault(at(true, false))).toBeNull()
    expect(laterFault(at(false, false))).toBeNull()
  })
})

describe('MAIL_TOURNAMENTS_ON, LCA tournament email on the server (WS16 part 3, change A)', () => {
  it('is written once, as true or false, and the module answers what the file writes', () => {
    expect(typeof MAIL_TOURNAMENTS_ON).toBe('boolean')
    expect(constantWritten(FILE, 'MAIL_TOURNAMENTS_ON')).toBe(MAIL_TOURNAMENTS_ON)
  })

  it('says in one line above it what it turns on, what it waits for, and names this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const MAIL_TOURNAMENTS_ON =')
    expect(at).toBeGreaterThan(0)
    const line = text.slice(text.lastIndexOf('\n', at - 2) + 1, at)
    expect(line).toMatch(/^\/\*\* Set: .* \*\/\n$/)
    for (const piece of ['?kind=tournament', 'email choices page', "worker's later phase", 'change E', 'pictures', 'test/unit/mail-switches.test.ts']) {
      expect(line, piece).toContain(piece)
    }
  })

  it('has its page half in src/lib/features.ts since change E: mailTournaments, written once, as true or false', () => {
    expect(typeof FEATURES.mailTournaments).toBe('boolean')
    expect(switchWritten('mailTournaments')).toBe(FEATURES.mailTournaments)
  })

  it('the page half is on only while MAIL_TOURNAMENTS_ON is and mailPage is, as the modules export them and as the files write them', () => {
    if (FEATURES.mailTournaments) {
      expect(MAIL_TOURNAMENTS_ON).toBe(true)
      expect(FEATURES.mailPage).toBe(true)
    }
    /** What is wrong with the page's switch as the two files write it: on while the server's or the page's own is off. */
    const fault = (features: string, server: string): string | null => {
      const page = /^ {2}mailPage: (true|false),$/m.exec(features)?.[1]
      const tournaments = /^ {2}mailTournaments: (true|false),$/m.exec(features)?.[1]
      const serverOn = /^export const MAIL_TOURNAMENTS_ON = (true|false)$/m.exec(server)?.[1]
      if (page === undefined || tournaments === undefined || serverOn === undefined) return 'each switch is written once'
      if (tournaments === 'true' && serverOn !== 'true') return 'mailTournaments is on while MAIL_TOURNAMENTS_ON is off'
      return tournaments === 'true' && page !== 'true' ? 'mailTournaments is on while mailPage is off' : null
    }
    expect(fault(read('src/lib/features.ts'), read(FILE))).toBeNull()
    // Made-up copies: the page half turned on alone is refused; with the server's on as well it passes.
    const pages = (page: boolean, tournaments: boolean) =>
      read('src/lib/features.ts')
        .replace(/^ {2}mailPage: (?:true|false),$/m, `  mailPage: ${page},`)
        .replace(/^ {2}mailTournaments: (?:true|false),$/m, `  mailTournaments: ${tournaments},`)
    const server = (on: boolean) => read(FILE).replace(/^export const MAIL_TOURNAMENTS_ON = (?:true|false)$/m, `export const MAIL_TOURNAMENTS_ON = ${on}`)
    expect(fault(pages(true, true), server(false))).toBe('mailTournaments is on while MAIL_TOURNAMENTS_ON is off')
    expect(fault(pages(false, true), server(true))).toBe('mailTournaments is on while mailPage is off')
    expect(fault(pages(true, true), server(true))).toBeNull()
    expect(fault(pages(true, false), server(true))).toBeNull()
    expect(fault(pages(true, false), server(false))).toBeNull()
  })

  it('is on only while MAIL_PAGE_ON is, as the module exports them and as the file writes them', () => {
    if (MAIL_TOURNAMENTS_ON) expect(MAIL_PAGE_ON).toBe(true)
    const fault = (text: string): string | null => {
      const page = /^export const MAIL_PAGE_ON = (true|false)$/m.exec(text)?.[1]
      const tournaments = /^export const MAIL_TOURNAMENTS_ON = (true|false)$/m.exec(text)?.[1]
      if (page === undefined || tournaments === undefined) return 'each constant is written once'
      return tournaments === 'true' && page !== 'true' ? 'MAIL_TOURNAMENTS_ON is on while MAIL_PAGE_ON is off' : null
    }
    expect(fault(read(FILE))).toBeNull()
    const at = (page: boolean, tournaments: boolean) =>
      read(FILE)
        .replace(/^export const MAIL_PAGE_ON = (?:true|false)$/m, `export const MAIL_PAGE_ON = ${page}`)
        .replace(/^export const MAIL_TOURNAMENTS_ON = (?:true|false)$/m, `export const MAIL_TOURNAMENTS_ON = ${tournaments}`)
    expect(fault(at(false, true))).toBe('MAIL_TOURNAMENTS_ON is on while MAIL_PAGE_ON is off')
    expect(fault(at(true, true))).toBeNull()
    expect(fault(at(false, false))).toBeNull()
  })
})

describe('MAIL_ASK_ON rests on MAIL_TOURNAMENTS_ON (WS16 part 3, change F)', () => {
  /** What is wrong with the two constants as a file writes them: requests on while LCA tournament email is off. */
  const askFault = (text: string): string | null => {
    const tournaments = /^export const MAIL_TOURNAMENTS_ON = (true|false)$/m.exec(text)?.[1]
    const ask = /^export const MAIL_ASK_ON = (true|false)$/m.exec(text)?.[1]
    if (tournaments === undefined || ask === undefined) return 'each constant is written once'
    return ask === 'true' && tournaments !== 'true' ? 'MAIL_ASK_ON is on while MAIL_TOURNAMENTS_ON is off' : null
  }

  it('is on only while MAIL_TOURNAMENTS_ON is, as the module exports them and as the file writes them, and ships on with mailAsk', () => {
    if (MAIL_ASK_ON) expect(MAIL_TOURNAMENTS_ON).toBe(true)
    expect(askFault(read(FILE))).toBeNull()
    const at = (tournaments: boolean, ask: boolean) =>
      read(FILE)
        .replace(/^export const MAIL_TOURNAMENTS_ON = (?:true|false)$/m, `export const MAIL_TOURNAMENTS_ON = ${tournaments}`)
        .replace(/^export const MAIL_ASK_ON = (?:true|false)$/m, `export const MAIL_ASK_ON = ${ask}`)
    expect(askFault(at(false, true))).toBe('MAIL_ASK_ON is on while MAIL_TOURNAMENTS_ON is off')
    expect(askFault(at(true, true))).toBeNull()
    expect(askFault(at(true, false))).toBeNull()
    expect(askFault(at(false, false))).toBeNull()
    // The comment names the endpoint it switches and what it waits for.
    const text = read(FILE)
    const comment = text.slice(text.lastIndexOf('/**', text.indexOf('export const MAIL_ASK_ON')), text.indexOf('export const MAIL_ASK_ON'))
    for (const piece of ['functions/api/admin/mail/announce-requests.ts', 'a Start from a request', 'change G']) expect(comment, piece).toContain(piece)
  })
})

/** The values a file of the switches writes for the sender and the plan, each from its one line. */
function written(text: string): { sender: string | undefined; plan: string | undefined } {
  return {
    sender: /^export const MAIL_SENDER: MailSender = '(resend|ses)'$/m.exec(text)?.[1],
    plan: /^export const WORKERS_PLAN: WorkersPlan = '(free|paid)'$/m.exec(text)?.[1],
  }
}

/** What is wrong with a sender and a plan written together: Amazon SES sends only on Workers Paid. */
function cutoverFault({ sender, plan }: { sender: string | undefined; plan: string | undefined }): string | null {
  if (sender === undefined || plan === undefined) return 'the sender and the plan are each written once'
  return sender === 'ses' && plan !== 'paid' ? 'MAIL_SENDER is \'ses\' while WORKERS_PLAN is not \'paid\'' : null
}

describe('MAIL_SENDER, the one service that sends', () => {
  it('is written once, in the one line a cutover changes, with either service, and the module answers what the file writes', () => {
    const lines = read(FILE).split('\n').filter((line) => /\bMAIL_SENDER\b/.test(line) && ASSIGNS.test(line))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^export const MAIL_SENDER: MailSender = '(resend|ses)'$/)
    expect(MAIL_SENDER).toBe(written(read(FILE)).sender)
    expect(read(FILE)).toMatch(/^export type MailSender = 'resend' \| 'ses'$/m)
  })

  it('is \'ses\' only with WORKERS_PLAN \'paid\': the cutover waits for Workers Paid, so on the free plan Resend sends', () => {
    expect(cutoverFault(written(read(FILE)))).toBeNull()
    expect(cutoverFault({ sender: MAIL_SENDER, plan: WORKERS_PLAN })).toBeNull()
    if (WORKERS_PLAN === 'free') expect(MAIL_SENDER).toBe('resend')
    // The same file with the cutover's line on the free plan's sizes is refused; with Workers Paid it passes.
    const at = (sender: string, plan: string) =>
      read(FILE)
        .replace(/^export const MAIL_SENDER: MailSender = '(?:resend|ses)'$/m, `export const MAIL_SENDER: MailSender = '${sender}'`)
        .replace(/^export const WORKERS_PLAN: WorkersPlan = '(?:free|paid)'$/m, `export const WORKERS_PLAN: WorkersPlan = '${plan}'`)
    expect(cutoverFault(written(at('ses', 'free')))).toBe('MAIL_SENDER is \'ses\' while WORKERS_PLAN is not \'paid\'')
    expect(cutoverFault(written(at('ses', 'paid')))).toBeNull()
    expect(cutoverFault(written(at('resend', 'free')))).toBeNull()
    expect(cutoverFault(written(at('resend', 'paid')))).toBeNull()
  })

  it('is given a value by no other file of the server or the workers', () => {
    const files = ['functions', 'workers'].flatMap(codeUnder)
    expect(files).toContain('functions/utils/mail/send.ts')
    expect(files).toContain('workers/daily-emails/src/index.ts')
    const others = files.filter((file) => file !== FILE && read(file).split('\n').some((line) => ASSIGNS.test(line)))
    expect(others).toEqual([])
  })

  it('tells a value given from a comparison, so the search finds what it looks for', () => {
    for (const line of ["export const MAIL_SENDER: MailSender = 'ses'", "let MAIL_SENDER = 'ses'", "MAIL_SENDER = 'resend'"]) expect(ASSIGNS.test(line), line).toBe(true)
    for (const line of ["return MAIL_LISTS_ON || (MAIL_SENDER as string) === 'ses'", "return MAIL_LISTS_ON || MAIL_SENDER === 'ses'", 'if (MAIL_SENDER !== x) return', 'return MAIL_SENDER', "const f = () => MAIL_SENDER"]) {
      expect(ASSIGNS.test(line), line).toBe(false)
    }
  })
})

/** A line that gives the named constant a value: a declaration or an assignment, never a comparison. */
const assigns = (name: string) => new RegExp(`\\b${name}\\b(?:\\s*:\\s*[\\w|' ]+?)?\\s*=(?![=>])`)

/** The comment block right above a constant's line in the file. */
function commentAbove(name: string): string {
  const text = read(FILE)
  const at = text.indexOf(`export const ${name}`)
  expect(at, name).toBeGreaterThan(0)
  const start = text.lastIndexOf('/**', at)
  const comment = text.slice(start, at)
  expect(comment.trimEnd().endsWith('*/'), `${name}: the comment ends right above it`).toBe(true)
  return comment
}

describe('WORKERS_PLAN, the hosting plan the budgets are sized for', () => {
  it('is written once, as \'free\' or \'paid\', and the module answers what the file writes', () => {
    const found = [...read(FILE).matchAll(/^export const WORKERS_PLAN: WorkersPlan = '(free|paid)'$/gm)]
    expect(found, 'WORKERS_PLAN is set once').toHaveLength(1)
    expect(WORKERS_PLAN).toBe(found[0][1])
    expect(read(FILE).split('\n').filter((line) => assigns('WORKERS_PLAN').test(line))).toHaveLength(1)
  })

  it('names the two plans and no other in its type', () => {
    expect(read(FILE)).toMatch(/^export type WorkersPlan = 'free' \| 'paid'$/m)
  })

  it('says what it sizes and what waits for \'paid\' in a comment of its own', () => {
    const comment = commentAbove('WORKERS_PLAN')
    for (const piece of ['./plan', 'Workers Paid', 'Amazon SES', 'test/unit/mail-switches.test.ts']) expect(comment, piece).toContain(piece)
  })
})

describe('COMPLAINT_STOPS_OTHER_SENDERS, the setting for a spam report', () => {
  it('is written once, as true or false, and the module answers what the file writes', () => {
    expect(typeof COMPLAINT_STOPS_OTHER_SENDERS).toBe('boolean')
    expect(constantWritten(FILE, 'COMPLAINT_STOPS_OTHER_SENDERS')).toBe(COMPLAINT_STOPS_OTHER_SENDERS)
    expect(read(FILE).split('\n').filter((line) => assigns('COMPLAINT_STOPS_OTHER_SENDERS').test(line))).toHaveLength(1)
  })

  it('says what a report stops in a comment of its own', () => {
    const comment = commentAbove('COMPLAINT_STOPS_OTHER_SENDERS')
    for (const piece of ['spam report', 'main mailers', 'A setting', 'test/unit/mail-switches.test.ts']) expect(comment, piece).toContain(piece)
  })
})

describe('the two settings in the rest of the code', () => {
  it('are given a value by no other file of the server or the workers', () => {
    const files = ['functions', 'workers'].flatMap(codeUnder).filter((file) => file !== FILE)
    expect(files).toContain('functions/utils/mail/plan.ts')
    for (const name of ['WORKERS_PLAN', 'COMPLAINT_STOPS_OTHER_SENDERS']) {
      expect(files.filter((file) => read(file).split('\n').some((line) => assigns(name).test(line))), name).toEqual([])
    }
  })

  it('are told from a comparison by the same search, so it finds what it looks for', () => {
    expect(assigns('WORKERS_PLAN').test("export const WORKERS_PLAN: WorkersPlan = 'paid'")).toBe(true)
    expect(assigns('COMPLAINT_STOPS_OTHER_SENDERS').test('export const COMPLAINT_STOPS_OTHER_SENDERS = false')).toBe(true)
    expect(assigns('WORKERS_PLAN').test("if (WORKERS_PLAN === 'paid') return")).toBe(false)
    expect(assigns('COMPLAINT_STOPS_OTHER_SENDERS').test('if (contact.complained && COMPLAINT_STOPS_OTHER_SENDERS && !mainMailer) return')).toBe(false)
  })
})
