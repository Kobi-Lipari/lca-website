import { describe, expect, it } from 'vitest'
import { cleanMeetingDetails, cleanMeetingField, filledMeetingDetails, MEETING_LIMITS } from '../../domain/meeting/details'

describe('meeting details cleaning', () => {
  it('accepts an https link and trims it', () => {
    expect(cleanMeetingField('joinUrl', '  https://meet.example.org/j/123?pwd=abc  ')).toEqual({ value: 'https://meet.example.org/j/123?pwd=abc', error: null })
  })
  it.each([
    'http://meet.example.org/j/1',
    'javascript:alert(1)',
    'https://user:pw@meet.example.org/j/1',
    'https://meet.example.org/a b',
    'https://meet.example.org/<b>',
    'https://meet.example.org/"x',
    'ftp://meet.example.org',
    'meet.example.org/j/1',
    'https://localhost',
  ])('refuses the link %s', (bad) => {
    expect(cleanMeetingField('joinUrl', bad).error).toBeTruthy()
  })
  it('holds each field to its length', () => {
    expect(cleanMeetingField('joinUrl', `https://a.example/${'x'.repeat(MEETING_LIMITS.joinUrl)}`).error).toMatch(/300/)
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
    expect(cleanMeetingDetails({ joinUrl: '', meetingId: null })).toEqual({ details: { joinUrl: '', meetingId: '', passcode: '', dialIn: '' }, error: null })
  })
  it('refuses a body that is not an object, and non-text values', () => {
    expect(cleanMeetingDetails([]).error).toBeTruthy()
    expect(cleanMeetingDetails({ passcode: 5 }).error).toBeTruthy()
  })
  it('sends only what is filled in', () => {
    expect(filledMeetingDetails({ joinUrl: '', meetingId: '12', passcode: '  ', dialIn: '' })).toEqual({ meetingId: '12' })
  })
})
