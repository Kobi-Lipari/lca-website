import { describe, expect, it } from 'vitest'
import { cleanMeetingDetails, cleanMeetingField, filledMeetingDetails, meetingBannerShows, meetingWindow, EMPTY_MEETING, MEETING_LIMITS } from '../../domain/meeting/details'

describe('meeting details cleaning', () => {
  it('accepts an https link and trims it', () => {
    expect(cleanMeetingField('joinUrl', '  https://us06web.zoom.us/my/lcasample  ')).toEqual({ value: 'https://us06web.zoom.us/my/lcasample', error: null })
  })
  it.each([
    'http://example.zoom.us/my/a',
    'https://meet.example.org/my/a',
    'https://zoom.us.example.org/my/a',
    'https://notzoom.us/my/a',
    'javascript:alert(1)',
    'https://user:pw@example.zoom.us/my/a',
    'https://example.zoom.us/a b',
    'https://example.zoom.us/<b>',
    'https://example.zoom.us/"x',
    'ftp://example.zoom.us',
    'example.zoom.us/my/a',
    'https://localhost',
  ])('refuses the link %s', (bad) => {
    expect(cleanMeetingField('joinUrl', bad).error).toBeTruthy()
  })
  it('holds each field to its length', () => {
    expect(cleanMeetingField('joinUrl', `https://a.zoom.us/${'x'.repeat(MEETING_LIMITS.joinUrl)}`).error).toMatch(/300/)
    expect(cleanMeetingField('passcode', 'x'.repeat(31)).error).toMatch(/30/)
    expect(cleanMeetingField('passcode', 'x'.repeat(30)).error).toBeNull()
  })
  it('refuses markup and control characters in text fields', () => {
    expect(cleanMeetingField('passcode', '<b>1</b>').error).toBeTruthy()
    expect(cleanMeetingField('meetingId', '123\n456').error).toBeTruthy()
  })
  it('wants a phone number for the dial-in', () => {
    expect(cleanMeetingField('dialIn', '+1 555 010 0000').error).toBeNull()
    expect(cleanMeetingField('dialIn', 'call me').error).toBeTruthy()
  })
  it('treats empty, null and absent as clearing', () => {
    expect(cleanMeetingDetails({ joinUrl: '', meetingId: null })).toEqual({ details: { ...EMPTY_MEETING }, error: null })
  })
  it('refuses a body that is not an object, and non-text values', () => {
    expect(cleanMeetingDetails([]).error).toBeTruthy()
    expect(cleanMeetingDetails({ passcode: 5 }).error).toBeTruthy()
  })
  it('sends only what is filled in', () => {
    expect(filledMeetingDetails({ joinUrl: '', meetingId: '12', passcode: '  ', dialIn: '' })).toEqual({ meetingId: '12' })
  })

  it('accepts zoom.us, its subdomains and zoomgov.com, and nothing else', () => {
    for (const ok of ['https://zoom.us/my/a', 'https://us06web.zoom.us/my/a', 'https://example.zoomgov.com/my/a']) expect(cleanMeetingField('joinUrl', ok).error, ok).toBeNull()
  })

  it('cleans the start into the stored form, and refuses a date that is not real', () => {
    expect(cleanMeetingField('startsAt', '2027-09-05T16:30')).toEqual({ value: '2027-09-05 16:30', error: null })
    expect(cleanMeetingField('startsAt', '2027-02-30T10:00').error).toBeTruthy()
    expect(cleanMeetingField('startsAt', 'next Sunday').error).toBeTruthy()
  })

  it('holds the length, the banner lead and the banner switch to their ranges', () => {
    expect(cleanMeetingField('lengthMinutes', '90').error).toBeNull()
    expect(cleanMeetingField('lengthMinutes', '5').error).toBeTruthy()
    expect(cleanMeetingField('lengthMinutes', '900').error).toBeTruthy()
    expect(cleanMeetingField('bannerLeadHours', '48').error).toBeNull()
    expect(cleanMeetingField('bannerLeadHours', '0').error).toBeTruthy()
    expect(cleanMeetingField('banner', 'off').error).toBeNull()
    expect(cleanMeetingField('banner', 'yes').error).toBeTruthy()
  })

  it('keeps the agenda\'s line breaks, but no markup', () => {
    expect(cleanMeetingField('agenda', 'One\r\nTwo')).toEqual({ value: 'One\nTwo', error: null })
    expect(cleanMeetingField('agenda', '<b>One</b>').error).toBeTruthy()
    expect(cleanMeetingField('title', 'One\nTwo').error).toBeTruthy()
  })

  it('has no window without a start; with one, ends after the default or chosen length', () => {
    expect(meetingWindow({})).toBeNull()
    const w = meetingWindow({ startsAt: '2027-09-05 16:30' })!
    expect(w.endMs - w.startMs).toBe(120 * 60_000)
    expect(meetingWindow({ startsAt: '2027-09-05 16:30', lengthMinutes: '60' })!.endMs - w.startMs).toBe(60 * 60_000)
    expect(w.startMs).toBe(Date.parse('2027-09-05T16:30:00-05:00'))
  })

  it('shows the banner from a day before the start to two hours after the end, and only with a start, a link and the banner on', () => {
    const d = { startsAt: '2027-09-05 16:30', joinUrl: 'https://example.zoom.us/my/a' }
    const start = Date.parse('2027-09-05T16:30:00-05:00')
    const H = 3_600_000
    expect(meetingBannerShows(d, start - 25 * H)).toBe(false)
    expect(meetingBannerShows(d, start - 23 * H)).toBe(true)
    expect(meetingBannerShows(d, start + 3 * H)).toBe(true)
    expect(meetingBannerShows(d, start + 4.1 * H)).toBe(false)
    expect(meetingBannerShows({ ...d, bannerLeadHours: '2' }, start - 3 * H)).toBe(false)
    expect(meetingBannerShows({ ...d, lengthMinutes: '60' }, start + 3.1 * H)).toBe(false)
    expect(meetingBannerShows({ ...d, banner: 'off' }, start)).toBe(false)
    expect(meetingBannerShows({ startsAt: d.startsAt }, start)).toBe(false)
    expect(meetingBannerShows({ joinUrl: d.joinUrl }, start)).toBe(false)
  })
})
