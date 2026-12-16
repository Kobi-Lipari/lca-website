// "Email everyone to join": the letter made from the meeting's saved details goes through the newsletter's own start,
// save, count and schedule handlers, the real guard (requireListMailer) and the real letter cleaner, on the database every
// integration test builds from the migrations. Nothing is sent; every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { centralInstant } from '../../domain/mail/sendLater'
import { meetingEmail } from '../../domain/meeting/email'
import { onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as schedulePost } from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedAdmin, seedMember, seedPresident, seedSeat } from './factories'
import { invoke, resetHarness } from './harness'

const YEAR = new Date().getUTCFullYear() + 1
const DETAILS = {
  title: 'Sample spring meeting', intro: '', startsAt: `${YEAR}-09-05 16:30`, lengthMinutes: '', agenda: 'First item & more\nSecond <item>',
  joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '100 000 000', passcode: 'sample1', dialIn: '+1 555 010 0100', bannerLeadHours: '', banner: '',
}
let seq = 0
const person = (role?: string) => seedMember({ fullName: 'Player One', email: `meetingmail-${++seq}@sample.test.lca`, role })

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM newsletter_issues').run()
})

/** Starts a blank letter and saves the meeting's invitation into it, as the panel does; returns its id and version. */
async function make(as: string, kind: 'invite' | 'reminder' = 'invite') {
  const email = meetingEmail(DETAILS, kind)!
  const started = await invoke(startPost, { method: 'POST', as, body: { from: 'blank', monthLabel: email.monthLabel } })
  const startedBody = await started.json<{ issue: { id: string; version: number } }>()
  expect(started.status, JSON.stringify(startedBody)).toBe(201)
  const letter = startedBody.issue
  const saved = await invoke(issuePut, { method: 'PUT', as, body: { id: letter.id, version: letter.version, monthLabel: email.monthLabel, subject: email.subject, preheader: email.preheader, bodyHtml: email.bodyHtml } })
  const answer = await saved.json<{ id: string; version: number }>()
  expect(saved.status, JSON.stringify(answer)).toBe(200)
  return { id: answer.id, version: answer.version, email }
}

describe('the meeting email through the newsletter\'s machinery', () => {
  it('is kept by the letter cleaner with its heading, link and details, and escapes the agenda', async () => {
    const admin = await seedAdmin()
    const { id } = await make(admin)
    const row = await env.DB.prepare('SELECT subject, body_html FROM newsletter_issues WHERE id = ?').bind(id).first<{ subject: string; body_html: string }>()
    expect(row!.subject).toMatch(/^Sample spring meeting: .* Central$/)
    expect(row!.body_html).toContain('<h2>Sample spring meeting</h2>')
    expect(row!.body_html).toContain('href="https://example.zoom.us/my/lcasample"')
    expect(row!.body_html).toContain('Meeting ID: 100 000 000')
    expect(row!.body_html).toContain('First item &amp; more')
    expect(row!.body_html).not.toContain('<item>')
  })

  it('counts the newsletter\'s audience, the active members, before anything is scheduled or sent', async () => {
    const admin = await seedAdmin()
    await person(); await person()
    const { id, version } = await make(admin)
    const active = (await env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE membership_status = 'active' AND role <> 'guest'").first<{ n: number }>())!.n
    const res = await invoke(sendPost, { method: 'POST', as: admin, body: { issueId: id, version, countOnly: true } })
    expect(res.status).toBe(200)
    const { willGet } = await res.json<{ willGet: number }>()
    expect(willGet).toBeGreaterThan(0)
    expect(willGet).toBeLessThanOrEqual(active)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaigns').first<{ n: number }>())!.n).toBe(0)
  })

  it('is scheduled for the default time, 24 hours before the start, and then a second letter waits until it has gone', async () => {
    const admin = await seedAdmin()
    const { id, version, email } = await make(admin)
    const { day, time } = email.suggested!
    const when = centralInstant(day, time, Date.now())
    expect(when.ok).toBe(true)
    expect(day).toBe(`${YEAR}-09-04`)
    expect(time).toBe('16:30')
    const res = await invoke(schedulePost, { method: 'POST', as: admin, body: { issueId: id, version, day, time } })
    expect(res.status).toBe(200)
    const row = await env.DB.prepare('SELECT send_at FROM newsletter_issues WHERE id = ?').bind(id).first<{ send_at: string }>()
    expect(row!.send_at).toBe(when.ok ? when.sendAt : '')
    // The newsletter holds one waiting letter at a time: starting the reminder meanwhile is refused, in the server's words.
    const reminder = meetingEmail(DETAILS, 'reminder')!
    const second = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'blank', monthLabel: reminder.monthLabel } })
    expect(second.status).toBe(409)
    expect((await second.json<{ reason: string }>()).reason).toBe('scheduled')
  })

  it('offers the reminder one hour before the start', () => {
    expect(meetingEmail(DETAILS, 'reminder')!.suggested).toEqual({ day: `${YEAR}-09-05`, time: '15:30' })
  })

  it('is open to the President seat\'s holder and the Media manager seat\'s holder, and to no one else', async () => {
    const president = await person()
    await seedPresident(president)
    const media = await person()
    const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(MEDIA_MANAGER_SEAT).first<{ id: string }>()
    if (seat) await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES ('term-mm-1', ?, ?, datetime('now'))`).bind(seat.id, media).run()
    else await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [media])
    for (const who of [president, media]) {
      const res = await invoke(startPost, { method: 'POST', as: who, body: { from: 'blank', monthLabel: 'September 2027' } })
      expect(res.status).toBe(201)
    }
    const member = await person()
    expect((await invoke(startPost, { method: 'POST', as: member, body: { from: 'blank', monthLabel: 'September 2027' } })).status).toBe(403)
  })
})
