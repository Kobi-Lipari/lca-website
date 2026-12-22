// The short labels for when a club meets (domain/clubs/dayLabels.ts), read from the sentence a club wrote: what they say,
// and the sentences that give none because their words are not certain. Every club and place here is made up.
import { describe, expect, it } from 'vitest'
import { firstSentence, meetingLabels, saysNothingNew } from '@domain/clubs/dayLabels'

describe('meetingLabels', () => {
  it('names each day and time in the order written, short for a row and long for a page', () => {
    expect(meetingLabels('Saturdays 10:00 AM at Example Library, G/60+30. Casual meets Wednesdays 6:00 PM at Example Cafe.')).toEqual({
      short: ['Sat 10 AM', 'Wed 6 PM'], long: ['Saturdays, 10 AM', 'Wednesdays, 6 PM'], summerOnly: false,
    })
  })

  it('names the weeks of the month', () => {
    expect(meetingLabels('1st and 3rd Sundays at 4:30 PM at Example Library.')).toEqual({
      short: ['1st & 3rd Sun 4:30 PM'], long: ['1st and 3rd Sundays, 4:30 PM'], summerOnly: false,
    })
    expect(meetingLabels('1st, 3rd and 5th Tuesday evenings at 5:30 PM at Example Hall.').short).toEqual(['1st, 3rd & 5th Tue 5:30 PM'])
    expect(meetingLabels('Last Friday of the month at 7:00 PM.').long).toEqual(['Last Friday of the month, 7 PM'])
  })

  it('says Summer only where the words tie summer to the meeting', () => {
    expect(meetingLabels('Wednesdays during summer at 1:00 PM.')).toMatchObject({ short: ['Wed 1 PM'], summerOnly: true })
    expect(meetingLabels('Mondays at 6:00 PM, and 5:00 PM in the summer.')).toEqual({ short: [], long: [], summerOnly: false })
  })

  it.each([
    'Monday to Friday at 5:00 PM.',
    'Tuesdays at 7:00 PM except holidays.',
    'Thursdays at 6:00 PM, time varies.',
    'Every other Tuesday at 7:00 PM.',
    'Meets monthly at Example Hall.',
    '',
    null,
  ])('gives no label for %j', (words) => {
    expect(meetingLabels(words)).toEqual({ short: [], long: [], summerOnly: false })
  })
})

describe('firstSentence', () => {
  it('stops at the end of the first sentence, and not at a short word or a clock\'s full stop', () => {
    expect(firstSentence('Meets monthly at 1 Example Rd. in Example City. Bring a board.')).toBe('Meets monthly at 1 Example Rd. in Example City.')
    expect(firstSentence('From 5 p.m. Mondays. All welcome.')).toBe('From 5 p.m. Mondays.')
    expect(firstSentence('No stop at all')).toBe('No stop at all')
    expect(firstSentence(null)).toBe('')
  })
})

describe('saysNothingNew', () => {
  const statement = 'Saturdays 10:00 AM at Example Library, G/60+30.'
  it('is true for the schedule again in other words', () => {
    expect(saysNothingNew('Meets Saturdays 10am at Example Library. G/60+30i time control.', statement)).toBe(true)
  })
  it('is false as soon as one word is new, and where either is missing', () => {
    expect(saysNothingNew('Meets Saturdays 10am at Example Library. Free.', statement)).toBe(false)
    expect(saysNothingNew(null, statement)).toBe(false)
    expect(saysNothingNew('Free.', null)).toBe(false)
  })
})
