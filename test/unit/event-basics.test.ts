// The plain checks on an event's dates and numbers (domain/events/basics.ts), and the words the forms and the server say.
import { describe, expect, it } from 'vitest'
import { END_BEFORE_START_MESSAGE, MAX_PLAYERS_MESSAGE, ROUNDS_MESSAGE, endBeforeStart, maxPlayersOk, roundsOk } from '../../domain/events/basics'

describe('an event\'s dates and numbers', () => {
  it('reads an end date before the start date as a problem, and no other', () => {
    expect(endBeforeStart('2027-03-20', '2027-03-19')).toBe(true)
    expect(endBeforeStart('2027-03-20', '2026-12-31')).toBe(true)
    expect(endBeforeStart('2027-03-20', '2027-03-20')).toBe(false)
    expect(endBeforeStart('2027-03-20', '2027-03-21')).toBe(false)
    expect(endBeforeStart('2027-03-20', '')).toBe(false)
    expect(endBeforeStart('2027-03-20', null)).toBe(false)
    expect(endBeforeStart('', '2027-03-19')).toBe(false)
  })

  it('takes a whole number of rounds from 1 to 20', () => {
    for (const n of [1, 3, 5, 20]) expect(roundsOk(n)).toBe(true)
    for (const n of [0, -1, 21, 2.5, Number.NaN]) expect(roundsOk(n)).toBe(false)
  })

  it('takes a blank max players box or a whole number of 1 or more', () => {
    for (const text of ['', '  ', '1', '2', '120']) expect(maxPlayersOk(text)).toBe(true)
    for (const text of ['0', '-4', '1.5', 'many']) expect(maxPlayersOk(text)).toBe(false)
  })

  it('says each problem to a person, with what to do', () => {
    expect(END_BEFORE_START_MESSAGE).toBe('The end date is before the start date. Pick an end date on or after the start date, or leave it blank for a one-day event.')
    expect(ROUNDS_MESSAGE).toBe('Rounds must be a whole number from 1 to 20.')
    expect(MAX_PLAYERS_MESSAGE).toBe('Max players must be a whole number of 1 or more, or left blank for no limit.')
  })
})
