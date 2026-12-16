// test/unit/announce-requests.test.ts
//
// WS16 part 3, change F: the states and words of a representative's request
// (domain/mail/announceRequests.ts), the requests' contract
// (domain/contracts/announceRequests.ts) and the Start's new source, and
// that the scheduled-jobs worker takes in none of them. Every word here is
// made up.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ANNOUNCE_REQUEST_STATUSES,
  DECLINE_REASONS,
  REQUEST_STATES,
  WHY_NOT,
  askRefusalWords,
  isDeclineReason,
  longDay,
  requestStateOf,
  requestStateWords,
  withdrawnReason,
} from '../../domain/mail/announceRequests'
import {
  announceRequestAskSchema,
  announceRequestCloseSchema,
  announceRequestReadSchema,
  announceRequestSaveSchema,
} from '../../domain/contracts/announceRequests'
import { newsletterIssueStartRequestSchema } from '../../domain/contracts/newsletter'
import { contracts } from '../../domain/contracts/registry'
import { SUBJECT_MAX } from '../../domain/mail/letter'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

describe('the states and their words', () => {
  it('keeps the five stored statuses and reads five states from them', () => {
    expect(ANNOUNCE_REQUEST_STATUSES).toEqual(['asked', 'being_written', 'sent', 'withdrawn', 'declined'])
    expect(REQUEST_STATES).toEqual(['none', 'asked', 'being_written', 'being_sent', 'sent'])
    expect(requestStateOf(null)).toBe('none')
    expect(requestStateOf({ status: 'asked', sent_count: null })).toBe('asked')
    expect(requestStateOf({ status: 'being_written', sent_count: null })).toBe('being_written')
    expect(requestStateOf({ status: 'sent', sent_count: null })).toBe('being_sent')
    expect(requestStateOf({ status: 'sent', sent_count: 0 })).toBe('sent')
    expect(requestStateOf({ status: 'withdrawn', sent_count: null })).toBe('none')
    expect(requestStateOf({ status: 'declined', sent_count: null })).toBe('none')
  })

  it('says each state plainly, a weekday on every date, and never "Sent to 0 people"', () => {
    expect(requestStateWords({ state: 'asked', askedAt: '2027-01-09 18:00:00' })).toBe('Asked on Sat, Jan 9, 2027')
    expect(requestStateWords({ state: 'being_written' })).toBe('Being written')
    expect(requestStateWords({ state: 'being_sent' })).toBe('Being sent')
    expect(requestStateWords({ state: 'sent', sentCount: 1234, sentAt: '2027-01-09 18:00:00' })).toBe('Sent to 1,234 people on Sat, Jan 9, 2027')
    expect(requestStateWords({ state: 'sent', sentCount: 0, sentAt: '2027-01-09 18:00:00' })).toBe('This announcement went to no one. LCA will look into it.')
    expect(requestStateWords({ state: 'none', closedReason: 'LCA cannot announce this event.' })).toBe('LCA cannot announce this event.')
    expect(requestStateWords({ state: 'none' })).toBeNull()
  })

  it('writes a withdrawal for every manager, on the Central day it was, in full words', () => {
    // 2027-01-10 at 03:00 UTC is still Saturday, January 9 in Central.
    expect(withdrawnReason(Date.UTC(2027, 0, 10, 3, 0))).toBe('This request was withdrawn on Saturday, January 9, 2027.')
    expect(longDay('2027-01-10 03:00:00')).toBe('Saturday, January 9, 2027')
    expect(withdrawnReason(Date.UTC(2027, 0, 10, 3, 0))).not.toMatch(/\byou\b/i)
  })

  it('declines only with LCA\'s own fixed sentences, "This event is over." among them', () => {
    expect(DECLINE_REASONS).toEqual([
      'LCA cannot announce this event.',
      'LCA has already announced this event.',
      "The event's details need fixing first. Change them, then ask again.",
      'This event is over.',
    ])
    for (const reason of DECLINE_REASONS) expect(isDeclineReason(reason)).toBe(true)
    expect(isDeclineReason('Any words a sender typed.')).toBe(false)
    expect(isDeclineReason(undefined)).toBe(false)
  })

  it('refuses in words that say nothing was saved, and gives each plain line for why not', () => {
    expect(askRefusalWords('awaitingApproval')).toBe('LCA has to approve this event before it can be announced. Nothing was saved.')
    for (const fault of Object.keys(WHY_NOT) as Array<keyof typeof WHY_NOT>) expect(askRefusalWords(fault)).toMatch(/\. Nothing was saved\.$/)
  })

  it('holds no em or en dash and never says "we"', () => {
    for (const file of ['domain/mail/announceRequests.ts', 'domain/contracts/announceRequests.ts', 'functions/api/admin/mail/announce-requests.ts']) {
      expect(read(file), file).not.toMatch(/[\u2013\u2014]/)
      expect(read(file), file).not.toMatch(/\bwe\b/i)
    }
  })
})

describe('the contract', () => {
  it('registers one entry for each of the handler\'s methods', () => {
    expect(Object.keys(contracts['admin/mail/announce-requests']).sort()).toEqual(['DELETE', 'GET', 'POST', 'PUT'])
  })

  it('reads the subject through the letter\'s plain field, never empty, held to SUBJECT_MAX and one line', () => {
    expect(announceRequestAskSchema.safeParse({ subject: '  Sample Winter Open ', bodyHtml: '<p>x</p>' }).data?.subject).toBe('Sample Winter Open')
    expect(announceRequestAskSchema.safeParse({ subject: '   ', bodyHtml: '<p>x</p>' }).success).toBe(false)
    expect(announceRequestAskSchema.safeParse({ subject: 'x'.repeat(SUBJECT_MAX + 1), bodyHtml: '<p>x</p>' }).success).toBe(false)
    expect(announceRequestAskSchema.safeParse({ subject: 'Sample\nWinter', bodyHtml: '<p>x</p>' }).success).toBe(false)
    expect(announceRequestSaveSchema.safeParse({ id: 'r1', version: 0, subject: 'Sample', bodyHtml: '' }).success).toBe(false)
    expect(announceRequestCloseSchema.safeParse({ id: 'r1' }).success).toBe(true)
  })

  it('reads one union keyed by mode', () => {
    const open = { mode: 'open', requests: [] }
    expect(announceRequestReadSchema.safeParse(open).success).toBe(true)
    expect(announceRequestReadSchema.safeParse({ ...open, mode: 'other' }).success).toBe(false)
  })

  it('takes a request at the version read as a Start\'s source, alone', () => {
    expect(newsletterIssueStartRequestSchema.safeParse({ from: { requestId: 'r1', version: 2 }, monthLabel: '' }).success).toBe(true)
    // With no version the contract lets it through: the handler answers 404 while requests are off, else 400 in words.
    expect(newsletterIssueStartRequestSchema.safeParse({ from: { requestId: 'r1' }, monthLabel: '' }).success).toBe(true)
    expect(newsletterIssueStartRequestSchema.safeParse({ from: { requestId: 'r1', version: 2, issueId: 'i1' }, monthLabel: '' }).success).toBe(false)
  })
})
