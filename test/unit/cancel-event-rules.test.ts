// The rules and words of cancelling an event (domain/events/cancel.ts), and the cancelEvent switch with its server
// half, CANCEL_EVENT_ON in functions/utils/events/cancelSwitch.ts: the two are turned on in the same change, so they
// are held equal here, and both start off. Every name is made up.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CANCEL_NOTE_MAX, CANCEL_WORDS, CANCELLED_NOTICE, cancelEmail, cancelNote, cancelRefusal, isCancelled, moneyWords, refundList,
  type PaidEntryRow,
} from '@domain/events/cancel'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'
import { CANCEL_EVENT_ON } from '../../functions/utils/events/cancelSwitch'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

describe('the cancelEvent switch and CANCEL_EVENT_ON', () => {
  it('are equal, and both are off', () => {
    expect(CANCEL_EVENT_ON).toBe(FEATURES.cancelEvent)
    expect(DECLARED_SWITCHES.cancelEvent).toBe(false)
    expect(CANCEL_EVENT_ON).toBe(false)
  })

  it('each file writes its value once, and the server file reads nothing from its environment', () => {
    const server = read('functions/utils/events/cancelSwitch.ts')
    expect([...server.matchAll(/^export const CANCEL_EVENT_ON = (true|false)$/gm)]).toHaveLength(1)
    expect([...read('src/lib/features.ts').matchAll(/^\s*cancelEvent:\s*(true|false),/gm)]).toHaveLength(1)
    expect(server).not.toMatch(/\benv\b|process\.|import /)
  })

  it('the handler reads the constant inside each of its three functions, straight after it has checked who asks', () => {
    const handler = read('functions/api/admin/tournaments/[id]/cancel.ts')
    expect([...handler.matchAll(/if \(isResponse\(authResult\)\) return authResult\n {2}if \(!CANCEL_EVENT_ON\) return errorResponse\(CANCEL_WORDS\.off, 409\)/g)]).toHaveLength(3)
  })

  it('the migration only adds the one column, and drops or rebuilds nothing', () => {
    const sql = read('migrations/0113_event_cancel.sql').split('\n').filter((l) => l.trim() && !l.startsWith('--'))
    expect(sql).toEqual(['ALTER TABLE `tournaments` ADD `cancelled_at` text;'])
  })
})

describe('whether an event is cancelled', () => {
  it('is a stored time, and nothing else', () => {
    expect(isCancelled('2026-10-20 14:05:00')).toBe(true)
    expect(isCancelled('2026-10-20T14:05:00.000Z')).toBe(true)
    for (const not of [null, undefined, '', 0, 1, true, 'yes', {}]) expect(isCancelled(not)).toBe(false)
  })

  it('is not the column\'s own name, which a database the migration has not reached answers', () => {
    expect(isCancelled('cancelled_at')).toBe(false)
  })
})

describe('why a cancel is refused', () => {
  const event = { name: 'Example Fall Open', status: 'upcoming', cancelled_at: null }

  it('takes the event\'s own name, with spaces around it or not, with or without a note', () => {
    expect(cancelRefusal(event, { confirmName: 'Example Fall Open' })).toBeNull()
    expect(cancelRefusal(event, { confirmName: '  Example Fall Open ' })).toBeNull()
    expect(cancelRefusal(event, { confirmName: 'Example Fall Open', note: 'The hall is closed.' })).toBeNull()
    expect(cancelRefusal(event, { confirmName: 'Example Fall Open', note: null })).toBeNull()
    expect(cancelRefusal({ ...event, status: 'active' }, { confirmName: 'Example Fall Open' })).toBeNull()
  })

  it('refuses any other name, in the page\'s words', () => {
    for (const confirmName of ['', 'example fall open', 'Example Fall', 'Example Fall Open 2', undefined, null, 7]) {
      expect(cancelRefusal(event, { confirmName })).toEqual({ words: CANCEL_WORDS.wrongName, status: 400 })
    }
  })

  it('refuses an event already cancelled and a finished one, whatever is typed, before the name is read', () => {
    expect(cancelRefusal({ ...event, cancelled_at: '2026-10-20 14:05:00' }, { confirmName: 'Example Fall Open' })).toEqual({ words: CANCEL_WORDS.already, status: 409 })
    expect(cancelRefusal({ ...event, cancelled_at: '2026-10-20 14:05:00' }, { confirmName: 'wrong' })).toEqual({ words: CANCEL_WORDS.already, status: 409 })
    expect(cancelRefusal({ ...event, status: 'completed' }, { confirmName: 'Example Fall Open' })).toEqual({ words: CANCEL_WORDS.finished, status: 409 })
  })

  it('refuses a note that is not text or is longer than the limit, counted after trimming', () => {
    expect(cancelRefusal(event, { confirmName: event.name, note: 12 })).toEqual({ words: CANCEL_WORDS.noteNotText, status: 400 })
    expect(cancelRefusal(event, { confirmName: event.name, note: 'x'.repeat(CANCEL_NOTE_MAX + 1) })).toEqual({ words: CANCEL_WORDS.noteTooLong, status: 400 })
    expect(cancelRefusal(event, { confirmName: event.name, note: 'x'.repeat(CANCEL_NOTE_MAX) })).toBeNull()
    expect(cancelRefusal(event, { confirmName: event.name, note: ` ${'x'.repeat(CANCEL_NOTE_MAX)} ` })).toBeNull()
  })

  it('reads the note as trimmed text, or as none', () => {
    expect(cancelNote('  The hall is closed. ')).toBe('The hall is closed.')
    expect(cancelNote(undefined)).toBe('')
    expect(cancelNote(null)).toBe('')
    expect(cancelNote(3)).toBe('')
  })
})

describe('the email to the entrants', () => {
  it('says the event is cancelled, carries the note, and asks nothing of the reader', () => {
    const mail = cancelEmail({ name: 'Example Fall Open', dateWords: 'Sat, Oct 24' }, 'The hall is closed for repairs.')
    expect(mail.subject).toBe('Cancelled: Example Fall Open')
    expect(mail.body.split('\n\n')).toEqual([
      'Example Fall Open, Sat, Oct 24, has been cancelled. It will not be played.',
      'The hall is closed for repairs.',
      'You do not need to do anything. If you paid an entry fee, the organizers will be in touch about it.',
      'We are sorry for the change of plans.',
    ])
  })

  it('leaves the note and the date out when there is none', () => {
    const mail = cancelEmail({ name: 'Example Fall Open', dateWords: '' }, '')
    expect(mail.body.split('\n\n')).toHaveLength(3)
    expect(mail.body.startsWith('Example Fall Open has been cancelled.')).toBe(true)
  })

  it('promises no refund and names no amount', () => {
    const mail = cancelEmail({ name: 'Example Fall Open', dateWords: 'Sat, Oct 24' }, '')
    expect(mail.body).not.toMatch(/\$|refund/i)
  })
})

describe('the refund list', () => {
  const row = (n: number, name: string, extra: Partial<PaidEntryRow> = {}): PaidEntryRow =>
    ({ registration_id: `r${n}`, full_name: name, section: 'Open', withdrawn_at: null, amount: 30, by_card: 1, ...extra })

  it('lists each paid entry by name, with what it paid and how', () => {
    const list = refundList([row(2, 'ben sample', { amount: 20, by_card: 0 }), row(1, 'Ada Example'), row(3, 'Cleo Example', { withdrawn_at: '2026-10-01 10:00:00', section: 'Reserve' })])
    expect(list.lines).toEqual([
      { registrationId: 'r1', name: 'Ada Example', section: 'Open', amount: 30, method: 'card', withdrawn: false },
      { registrationId: 'r2', name: 'ben sample', section: 'Open', amount: 20, method: 'door', withdrawn: false },
      { registrationId: 'r3', name: 'Cleo Example', section: 'Reserve', amount: 30, method: 'card', withdrawn: true },
    ])
    expect(list.totals).toEqual({ card: 60, door: 20 })
  })

  it('leaves a free entry out, and keeps one whose amount is not known without adding it to a total', () => {
    const list = refundList([row(1, 'Free Example', { amount: 0 }), row(2, 'Hand Example', { amount: null, by_card: null })])
    expect(list.lines).toEqual([{ registrationId: 'r2', name: 'Hand Example', section: 'Open', amount: null, method: 'door', withdrawn: false }])
    expect(list.totals).toEqual({ card: 0, door: 0 })
  })

  it('adds cents without drift, and is empty for no rows', () => {
    expect(refundList([row(1, 'A', { amount: 0.1 }), row(2, 'B', { amount: 0.2 })]).totals.card).toBe(0.3)
    expect(refundList([])).toEqual({ lines: [], totals: { card: 0, door: 0 } })
  })

  it('keeps two entries of one name in a steady order', () => {
    const a = refundList([row(2, 'Sam Twin'), row(1, 'Sam Twin')]).lines.map((l) => l.registrationId)
    const b = refundList([row(1, 'Sam Twin'), row(2, 'Sam Twin')]).lines.map((l) => l.registrationId)
    expect(a).toEqual(['r1', 'r2'])
    expect(b).toEqual(a)
  })

  it('writes an amount with cents only when it has them', () => {
    expect(moneyWords(30)).toBe('$30')
    expect(moneyWords(12.5)).toBe('$12.50')
    expect(moneyWords(0)).toBe('$0')
  })
})

describe('the public notice', () => {
  it('says plainly that the event is off', () => {
    expect(CANCELLED_NOTICE).toBe('This event has been cancelled. It will not be played.')
  })
})
