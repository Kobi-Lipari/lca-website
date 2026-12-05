// test/unit/mail-one-page-tabs.test.ts
//
// The Email page's rules that need no screen (src/areas/admin/mail/mailTabs.ts): the tab the address asks for, each
// tab's address, the Write cards each sender is offered, and the Sent tab's rows for each sender. Every subject here
// is made up.
import { describe, expect, it } from 'vitest'
import {
  MAIL_PAGE_PATH, sentRows, tabAsked, tabPath, writeCards, WRITE_NEWSLETTER_PATH, WRITE_PEOPLE_PATH,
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

describe('the Write cards', () => {
  it('offers one who sends everything the newsletter and a letter to chosen people, and the advertisement only with tournaments on', () => {
    expect(writeCards('everything', false).map((c) => c.id)).toEqual(['newsletter', 'people'])
    expect(writeCards('everything', true).map((c) => c.id)).toEqual(['newsletter', 'tournament', 'people'])
  })

  it('never offers the Media manager seat a letter to chosen people', () => {
    expect(writeCards('newsletterOnly', false).map((c) => c.id)).toEqual(['newsletter'])
    expect(writeCards('newsletterOnly', true).map((c) => c.id)).toEqual(['newsletter', 'tournament'])
  })

  it('opens today\'s tools under the Email page', () => {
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

  it('gives one who sends everything every send, newest first, with Stop only on the newsletter and the advertisement', () => {
    const rows = sentRows('everything', lists, campaigns)
    expect(rows.map((r) => [r.id, r.stops])).toEqual([['p1', null], ['n1', 'newsletter'], ['t1', 'tournament']])
  })

  it('gives the Media manager seat the newsletter and advertisement sends alone, even if every send were handed in', () => {
    const rows = sentRows('newsletterOnly', lists, campaigns)
    expect(rows.map((r) => r.id)).toEqual(['n1', 't1'])
    expect(rows[0]).toMatchObject({ subject: 'Sample letter n1', total: 10, sent: 10, failed: 0, status: 'sending', stops: 'newsletter' })
  })

  it('has no rows when nothing was sent', () => {
    expect(sentRows('everything', { newsletter: [], tournament: [] }, [])).toEqual([])
    expect(sentRows('newsletterOnly', { newsletter: [], tournament: [] }, null)).toEqual([])
  })
})
