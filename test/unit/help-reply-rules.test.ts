// The rules of filing an emailed reply with its help request (domain/mail/helpReply.ts), and the helpReplies switch
// with its server half, HELP_REPLIES_ON in functions/utils/mail/helpRepliesSwitch.ts: the two are turned on in the
// same change, so they are held equal here, and both start off. Every name and address is made up.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  HELP_REPLIES_PER_DAY, HELP_REPLY_MAX, fromAddress, helpReplyAddress, helpReplyVerdict, helpTicketOf, isAutomatic, isMailMessage,
  mailMessageId, replyWords, type HelpReplyFacts,
} from '@domain/mail/helpReply'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'
import { HELP_REPLIES_ON } from '../../functions/utils/mail/helpRepliesSwitch'
import { helpReplyTo } from '../../functions/utils/mail/helpReplies'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const TICKET = 'ticket-1766000000000-ab12cd'

describe('the helpReplies switch and HELP_REPLIES_ON', () => {
  it('are equal, and both are on', () => {
    expect(HELP_REPLIES_ON).toBe(FEATURES.helpReplies)
    expect(DECLARED_SWITCHES.helpReplies).toBe(true)
    expect(HELP_REPLIES_ON).toBe(true)
  })

  it('each file writes its value once, and the server file reads nothing from its environment', () => {
    const server = read('functions/utils/mail/helpRepliesSwitch.ts')
    expect([...server.matchAll(/^export const HELP_REPLIES_ON = (true|false)$/gm)]).toHaveLength(1)
    expect([...read('src/lib/features.ts').matchAll(/^\s*helpReplies:\s*(true|false),/gm)]).toHaveLength(1)
    expect(server).not.toMatch(/\benv\b|process\.|import /)
  })

  it('while it is off, the site\'s emails keep their usual reply address', async () => {
    vi.resetModules()
    vi.doMock('../../functions/utils/mail/helpRepliesSwitch', () => ({ HELP_REPLIES_ON: false }))
    const off = await import('../../functions/utils/mail/helpReplies')
    expect(off.helpReplyTo({}, TICKET)).toBeUndefined()
    expect(off.helpReplyTo({ REPLY_TO_EMAIL: 'reply@example.org' }, TICKET)).toBeUndefined()
    vi.doUnmock('../../functions/utils/mail/helpRepliesSwitch')
  })

  it('while it is on, an email about a request carries the request\'s own reply address', () => {
    expect(helpReplyTo({ REPLY_TO_EMAIL: 'reply@example.org' }, TICKET)).toBe(`reply+help-${TICKET}@example.org`)
  })

  it('adds no migration and no column', () => {
    expect(read('functions/utils/mail/helpReplies.ts')).not.toMatch(/ALTER TABLE|CREATE TABLE/i)
  })
})

describe('the reply address', () => {
  it('puts the request\'s id after a plus sign, and reads it back', () => {
    const address = helpReplyAddress('info@louisianachess.org', TICKET)
    expect(address).toBe('info+help-ticket-1766000000000-ab12cd@louisianachess.org')
    expect(helpTicketOf(address as string)).toBe(TICKET)
    expect(helpTicketOf('INFO+Help-Ticket-1766000000000-AB12CD@LouisianaChess.org ')).toBe(TICKET)
  })

  it('is not made from an address that already has a tag, is not an address, or would be too long', () => {
    expect(helpReplyAddress('info+other@louisianachess.org', TICKET)).toBeNull()
    expect(helpReplyAddress('not an address', TICKET)).toBeNull()
    expect(helpReplyAddress('@louisianachess.org', TICKET)).toBeNull()
    expect(helpReplyAddress('info@', TICKET)).toBeNull()
    expect(helpReplyAddress('a-very-long-mailbox-name-for-the-association@louisianachess.org', TICKET)).toBeNull()
  })

  it('is not made for an id the tag cannot carry', () => {
    for (const id of ['', 'abc', 'Ticket-1', 'ticket 1', 'ticket+1766', 'ticket@x', '-ticket-1766000', `t${'x'.repeat(90)}`]) {
      expect(helpReplyAddress('info@louisianachess.org', id)).toBeNull()
    }
  })

  it('reads no request from an address with no tag, another tag, or a tag with no id', () => {
    for (const address of [
      'info@louisianachess.org', 'info+news@louisianachess.org', 'info+help-@louisianachess.org', 'info+help-ab@louisianachess.org',
      '+help-ticket-1766000000000-ab12cd@louisianachess.org', 'help-ticket-1766000000000-ab12cd@louisianachess.org', 'no address here', '',
    ]) expect(helpTicketOf(address)).toBeNull()
  })

  it('reads an id that tries to carry anything else as no request', () => {
    expect(helpTicketOf("info+help-ticket-1'; drop table x--@louisianachess.org")).toBeNull()
    expect(helpTicketOf('info+help-ticket-1766000000000-ab12cd+more@louisianachess.org')).toBeNull()
    expect(helpTicketOf('info+help-../../etc@louisianachess.org')).toBeNull()
  })
})

describe('who a message is from', () => {
  it('reads the one address of a From line, in lowercase', () => {
    expect(fromAddress('Ada Example <Ada@Example.org>')).toBe('ada@example.org')
    expect(fromAddress('ada@example.org')).toBe('ada@example.org')
    expect(fromAddress('"Example, Ada" <ada@example.org>')).toBe('ada@example.org')
  })

  it('reads none from an empty line, a name alone, or a line with two different addresses', () => {
    expect(fromAddress(null)).toBeNull()
    expect(fromAddress('')).toBeNull()
    expect(fromAddress('Ada Example')).toBeNull()
    expect(fromAddress('Ada <ada@example.org>, Ben <ben@example.org>')).toBeNull()
  })
})

describe('an automatic reply', () => {
  const headers = (map: Record<string, string>) => (name: string) => map[name] ?? null

  it('is told by its headers', () => {
    expect(isAutomatic(headers({ 'auto-submitted': 'auto-replied' }))).toBe(true)
    expect(isAutomatic(headers({ 'auto-submitted': 'auto-generated' }))).toBe(true)
    expect(isAutomatic(headers({ precedence: 'bulk' }))).toBe(true)
    expect(isAutomatic(headers({ precedence: 'Auto_Reply' }))).toBe(true)
    expect(isAutomatic(headers({ 'x-autoreply': 'yes' }))).toBe(true)
    expect(isAutomatic(headers({ 'x-auto-response-suppress': 'All' }))).toBe(true)
    expect(isAutomatic(headers({ 'list-id': '<list.example.org>' }))).toBe(true)
  })

  it('is not a person\'s own message', () => {
    expect(isAutomatic(headers({}))).toBe(false)
    expect(isAutomatic(headers({ 'auto-submitted': 'no' }))).toBe(false)
    expect(isAutomatic(headers({ precedence: 'normal' }))).toBe(false)
  })
})

describe('the reply\'s own words', () => {
  it('keeps the text above the quoted earlier message', () => {
    expect(replyWords('Thank you, that works.\r\n\r\nOn Sat, Oct 24, 2026 at 9:00 AM LCA <info@louisianachess.org> wrote:\r\n> Our reply\r\n> more')).toBe('Thank you, that works.')
    expect(replyWords('Yes please.\n\n-----Original Message-----\nFrom: LCA\nearlier words')).toBe('Yes please.')
    expect(replyWords('Fine by me.\n> quoted line\n> another')).toBe('Fine by me.')
    expect(replyWords('See below.\n\nFrom: LCA <info@louisianachess.org>\nSent: Saturday\nearlier')).toBe('See below.')
    expect(replyWords('Thanks!\n\nSent from my phone')).toBe('Thanks!')
  })

  it('finds "On ... wrote:" when the mail program wrapped it onto two lines', () => {
    expect(replyWords('Got it.\n\nOn Sat, Oct 24, 2026 at 9:00 AM Louisiana Chess Association\n<info@louisianachess.org> wrote:\n> earlier')).toBe('Got it.')
  })

  it('keeps a message with no quotation whole, with its paragraphs', () => {
    expect(replyWords('  First line.\n\n\n\nSecond paragraph.\n  ')).toBe('First line.\n\nSecond paragraph.')
    expect(replyWords('We are on our way to the hall.')).toBe('We are on our way to the hall.')
  })

  it('gives nothing for a message that is only a quotation, or empty', () => {
    expect(replyWords('> all quoted\n> more')).toBe('')
    expect(replyWords('On Sat, Oct 24, 2026 LCA wrote:\n> earlier')).toBe('')
    expect(replyWords('   \n\n')).toBe('')
  })

  it('cuts a very long reply to the limit of a reply written on the site', () => {
    expect(replyWords('x'.repeat(HELP_REPLY_MAX + 500))).toHaveLength(HELP_REPLY_MAX)
    expect(HELP_REPLY_MAX).toBe(10_000)
  })
})

describe('whether a reply is filed', () => {
  const facts = (over: Partial<HelpReplyFacts> = {}): HelpReplyFacts =>
    ({ ticketEmail: 'ada@example.org', headerFrom: 'Ada Example <ada@example.org>', automatic: false, likelyJunk: false, text: 'Thank you.', filedToday: 0, ...over })

  it('files a person\'s reply from the address the request was made with, whatever its case', () => {
    expect(helpReplyVerdict(facts())).toEqual({ verdict: 'filed', words: 'Thank you.' })
    expect(helpReplyVerdict(facts({ ticketEmail: ' Ada@Example.org ', headerFrom: 'ADA@EXAMPLE.ORG' })).verdict).toBe('filed')
  })

  it.each([
    ['the address names no request that exists', { ticketEmail: null }, 'no_ticket'],
    ['it is from another address', { headerFrom: 'Mallory <mallory@example.org>' }, 'other_sender'],
    ['it is from an address that only contains the right one', { headerFrom: 'xada@example.org' }, 'other_sender'],
    ['it has no From address', { headerFrom: null }, 'other_sender'],
    ['its From line names two addresses', { headerFrom: 'ada@example.org, mallory@example.org' }, 'other_sender'],
    ['it is an automatic reply', { automatic: true }, 'automatic'],
    ['it is likely junk', { likelyJunk: true }, 'junk'],
    ['it has no words of its own', { text: '> only a quotation' }, 'no_words'],
    ['the request has had its day\'s share', { filedToday: HELP_REPLIES_PER_DAY }, 'too_many'],
  ] as const)('does not file when %s', (_label, over, verdict) => {
    expect(helpReplyVerdict(facts(over))).toEqual({ verdict, words: '' })
  })

  it('still files the last one under the day\'s share', () => {
    expect(helpReplyVerdict(facts({ filedToday: HELP_REPLIES_PER_DAY - 1 })).verdict).toBe('filed')
  })

  it('checks who it is from before anything else about the message', () => {
    expect(helpReplyVerdict(facts({ headerFrom: 'mallory@example.org', automatic: true, likelyJunk: true, text: '' })).verdict).toBe('other_sender')
  })
})

describe('a filed message\'s id', () => {
  it('says it came by email, and nothing else does', () => {
    expect(mailMessageId('0123456789abcdef0123456789abcdef')).toBe('msg-mail-0123456789abcdef0123456789abcdef')
    expect(isMailMessage(mailMessageId('abc'))).toBe(true)
    expect(isMailMessage('msg-1766000000000-ab12cd')).toBe(false)
    expect(isMailMessage(undefined)).toBe(false)
    expect(isMailMessage(7)).toBe(false)
  })
})
