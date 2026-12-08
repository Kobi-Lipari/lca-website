// test/unit/mail-one-page-tabs.test.ts
//
// The Email page's rules that need no screen (src/areas/admin/mail/mailTabs.ts): the tab the address asks for, each
// tab's address, the letter ?kind= asks Write for, who may write a letter to chosen people and add typed addresses to
// it (decision 110), the Write cards each sender is offered, and the Sent tab's rows, a letter waiting for its time
// among them. Every subject here is made up.
import { describe, expect, it } from 'vitest'
import {
  MAIL_PAGE_PATH, chosenPeopleRule, sentRows, tabAsked, tabPath, writeCards, writeKindAsked, WRITE_NEWSLETTER_PATH, WRITE_PEOPLE_PATH,
  type CampaignSend, type ListSend,
} from '@/areas/admin/mail/mailTabs'

const list = (id: string, createdAt: string, status: ListSend['status'] = 'completed'): ListSend => ({
  id, subject: `Sample letter ${id}`, totalRecipients: 10, sentCount: 10, failedCount: 0, status, createdAt,
})
const campaign = (id: string, createdAt: string, status: CampaignSend['status'] = 'completed'): CampaignSend => ({
  id, subject: `Sample letter ${id}`, total_recipients: 4, sent_count: 4, failed_count: 0, status, created_at: createdAt,
})

describe('the tabs', () => {
  it('opens Write when the address names no tab, or one the page does not have', () => {
    expect(tabAsked(null)).toBe('write')
    expect(tabAsked('')).toBe('write')
    expect(tabAsked('drafts')).toBe('write')
    expect(tabAsked('requests')).toBe('requests')
    expect(tabAsked('sent')).toBe('sent')
  })

  it('keeps each tab in the address, Write at the page\'s own', () => {
    expect(tabPath('write')).toBe(MAIL_PAGE_PATH)
    expect(tabPath('requests')).toBe('/admin/mail?tab=requests')
    expect(tabPath('sent')).toBe('/admin/mail?tab=sent')
  })
})

describe('the letter on Write', () => {
  it('draws the letter to chosen people for ?kind=people alone, and the cards for anything else', () => {
    expect(writeKindAsked('people')).toBe('people')
    expect(writeKindAsked(null)).toBeNull()
    expect(writeKindAsked('')).toBeNull()
    expect(writeKindAsked('newsletter')).toBeNull()
    expect(writeKindAsked('People')).toBeNull()
  })

  it('keeps the letter in the address, on the Write tab', () => {
    expect(WRITE_PEOPLE_PATH).toBe('/admin/mail?tab=write&kind=people')
    const asked = new URLSearchParams(WRITE_PEOPLE_PATH.split('?')[1])
    expect(tabAsked(asked.get('tab'))).toBe('write')
    expect(writeKindAsked(asked.get('kind'))).toBe('people')
  })
})

describe('who may write to chosen people (decision 110)', () => {
  it('lets LCA admins and the President seat write one and add typed addresses', () => {
    expect(chosenPeopleRule('everything')).toEqual({ write: true, typedAddresses: true })
  })

  it('lets the Media manager seat write one to members by name, never with typed addresses', () => {
    expect(chosenPeopleRule('newsletterOnly')).toEqual({ write: true, typedAddresses: false })
  })
})

describe('the Write cards', () => {
  it('offers one who sends everything the newsletter and a letter to chosen people, and the advertisement only with tournaments on', () => {
    expect(writeCards('everything', false).map((c) => c.id)).toEqual(['newsletter', 'people'])
    expect(writeCards('everything', true).map((c) => c.id)).toEqual(['newsletter', 'tournament', 'people'])
  })

  it('offers the Media manager seat a letter to chosen people too, since decision 110', () => {
    expect(writeCards('newsletterOnly', false).map((c) => c.id)).toEqual(['newsletter', 'people'])
    expect(writeCards('newsletterOnly', true).map((c) => c.id)).toEqual(['newsletter', 'tournament', 'people'])
  })

  it('opens the Newsletter page under the Email page, and the letter to chosen people on Write', () => {
    expect(Object.fromEntries(writeCards('everything', true).map((c) => [c.id, c.to]))).toEqual({
      newsletter: WRITE_NEWSLETTER_PATH,
      tournament: `${WRITE_NEWSLETTER_PATH}?kind=tournament`,
      people: WRITE_PEOPLE_PATH,
    })
  })
})

describe('the Sent rows', () => {
  const lists = {
    newsletter: [list('n1', '2026-12-01 15:00:00', 'sending')],
    tournament: [list('t1', '2026-11-30 15:00:00')],
  }
  const campaigns = [
    campaign('p1', '2026-12-02 15:00:00', 'sending'),
    campaign('n1', '2026-12-01 15:00:00', 'sending'),
    campaign('t1', '2026-11-30 15:00:00'),
  ]

  it('gives what the server answers, newest first, with Stop only on the newsletter and the advertisement', () => {
    const rows = sentRows(lists, campaigns)
    expect(rows.map((r) => [r.id, r.stops])).toEqual([['p1', null], ['n1', 'newsletter'], ['t1', 'tournament']])
  })

  it('gives the newsletter and advertisement sends from their lists when the server answers no sends (the seat before its change)', () => {
    const rows = sentRows(lists, null)
    expect(rows.map((r) => r.id)).toEqual(['n1', 't1'])
    expect(rows[0]).toMatchObject({ kind: 'campaign', subject: 'Sample letter n1', total: 10, sent: 10, failed: 0, status: 'sending', stops: 'newsletter', sendAt: null, heldReason: null })
  })

  it('keeps a letter waiting for its time, and one held, with its time and its reason, and never Stop sending on either', () => {
    const rows = sentRows(lists, [
      { ...campaign('sched-1', '2026-12-04 15:00:00'), kind: 'schedule', status: 'scheduled', sent_count: 0, send_at: '2026-12-16 01:00:00', held_reason: null },
      { ...campaign('sched-2', '2026-12-03 15:00:00'), kind: 'schedule', status: 'held', sent_count: 0, send_at: '2026-12-03 18:00:00', held_reason: 'Not sent: sending later was turned off before its time.' },
      // A send with the same id as a list's never makes a schedule row a send Stop reaches.
      { ...campaign('n1', '2026-12-01 15:00:00', 'sending'), kind: 'schedule', status: 'scheduled', send_at: '2026-12-20 01:00:00' },
    ])
    expect(rows.map((r) => [r.kind, r.id, r.status, r.stops, r.sendAt, r.heldReason])).toEqual([
      ['schedule', 'sched-1', 'scheduled', null, '2026-12-16 01:00:00', null],
      ['schedule', 'sched-2', 'held', null, '2026-12-03 18:00:00', 'Not sent: sending later was turned off before its time.'],
      ['schedule', 'n1', 'scheduled', null, '2026-12-20 01:00:00', null],
    ])
  })

  it('has no rows when nothing was sent', () => {
    expect(sentRows({ newsletter: [], tournament: [] }, [])).toEqual([])
    expect(sentRows({ newsletter: [], tournament: [] }, null)).toEqual([])
  })
})
