import { describe, expect, it } from 'vitest'
import { canEmailMeeting, meetingEmail, startWords } from '../../domain/meeting/email'

const DETAILS = { title: 'Sample <spring> meeting', startsAt: '2027-09-05 16:30', joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '100 000 000', passcode: 'sample1', dialIn: '+1 555 010 0100', agenda: 'One & two\n\nThree' }

describe('the meeting email', () => {
  it('needs a start and a join link', () => {
    expect(canEmailMeeting({})).toBe(false)
    expect(canEmailMeeting({ startsAt: DETAILS.startsAt })).toBe(false)
    expect(canEmailMeeting({ joinUrl: DETAILS.joinUrl })).toBe(false)
    expect(meetingEmail({ startsAt: DETAILS.startsAt }, 'invite')).toBeNull()
    expect(canEmailMeeting(DETAILS)).toBe(true)
  })

  it('words the start with its weekday and Central time', () => {
    expect(startWords('2027-09-05 16:30')).toBe('Sunday, September 5, 2027 at 4:30 PM Central')
  })

  it('names the title, the when, the link and the details, each escaped', () => {
    const e = meetingEmail(DETAILS, 'invite')!
    expect(e.subject).toBe('Sample <spring> meeting: Sunday, September 5, 2027 at 4:30 PM Central')
    expect(e.bodyHtml).toContain('<h2>Sample &lt;spring&gt; meeting</h2>')
    expect(e.bodyHtml).toContain('<a href="https://example.zoom.us/my/lcasample">Join the meeting</a>')
    expect(e.bodyHtml).toContain('<li>Meeting ID: 100 000 000</li>')
    expect(e.bodyHtml).toContain('<li>Passcode: sample1</li>')
    expect(e.bodyHtml).toContain('<li>Join by phone: +1 555 010 0100</li>')
    expect(e.bodyHtml).toContain('<p>One &amp; two</p><p>Three</p>')
    expect(e.bodyHtml).not.toMatch(/<(?!\/?(h2|p|strong|a|ul|li)\b)[a-z]/i)
    expect(e.monthLabel).toBe('September 2027')
  })

  it('leaves out what is blank, and falls back to the default title', () => {
    const e = meetingEmail({ startsAt: DETAILS.startsAt, joinUrl: DETAILS.joinUrl }, 'invite')!
    expect(e.subject).toMatch(/^Annual business meeting: /)
    expect(e.bodyHtml).not.toContain('<ul>')
    expect(e.bodyHtml).not.toContain('Agenda')
  })

  it('offers the invitation 24 hours and the reminder 1 hour before the start, in Central time', () => {
    expect(meetingEmail(DETAILS, 'invite')!.suggested).toEqual({ day: '2027-09-04', time: '16:30' })
    expect(meetingEmail(DETAILS, 'reminder')!.suggested).toEqual({ day: '2027-09-05', time: '15:30' })
    expect(meetingEmail(DETAILS, 'reminder')!.subject).toMatch(/^Reminder, /)
  })

  it('keeps its subject within the newsletter\'s limit', () => {
    expect(meetingEmail({ ...DETAILS, title: 'x'.repeat(80) }, 'reminder')!.subject.length).toBeLessThanOrEqual(200)
  })
})
