// The words of Admin's "Names to check" (domain/members/nameCheck.ts), and
// partsOf (domain/members/nameParts.ts), the two boxes a form fills from a
// stored name. Every name here is made up.
import { describe, expect, it } from 'vitest'
import {
  DOUBT_WORDS,
  doubtLine,
  notSplitWords,
  savedWords,
  splitDoneWords,
  splitProgressWords,
  splitStoppedWords,
  toCheckWords,
} from '../../domain/members/nameCheck'
import { partsOf } from '../../domain/members/nameParts'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'

describe('the words', () => {
  it('counts the names to check', () => {
    expect(toCheckWords(0)).toBe('No names to check.')
    expect(toCheckWords(1)).toBe('1 name to check.')
    expect(toCheckWords(1200)).toBe('1,200 names to check.')
  })

  it('counts the names not split yet, or says nothing', () => {
    expect(notSplitWords(0)).toBeNull()
    expect(notSplitWords(1)).toBe('1 name is not split into a first and last name yet.')
    expect(notSplitWords(340)).toBe('340 names are not split into a first and last name yet.')
  })

  it('says why, in the order given, and leaves out what it does not know', () => {
    expect(doubtLine(['manyWords', 'initial'])).toBe('Why: three or more words, an initial.')
    expect(doubtLine(['email', 'unknown'])).toBe('Why: an email address.')
    expect(doubtLine([])).toBeNull()
    expect(doubtLine(['unknown'])).toBeNull()
  })

  it('has words for every doubt, with no dash', () => {
    for (const words of Object.values(DOUBT_WORDS)) {
      expect(words.length).toBeGreaterThan(0)
      expect(words).not.toMatch(/[–—]/)
    }
  })

  it('says a run of the split step as it goes and at its end', () => {
    expect(splitProgressWords({ sure: 150, toCheck: 50 })).toBe('Split 200 so far.')
    expect(splitDoneWords({ sure: 1300, toCheck: 40 })).toBe('Done. 1,300 split for sure, 40 to check.')
    expect(splitStoppedWords({ sure: 200, toCheck: 10 })).toBe('Stopped. 200 split for sure, 10 to check. Choose Split them again to go on.')
  })

  it('says a saved name once, with one period', () => {
    expect(savedWords('Ava Sample')).toBe('Saved: Ava Sample.')
    expect(savedWords('Ava Sample Jr.')).toBe('Saved: Ava Sample Jr.')
  })
})

describe('partsOf', () => {
  it("gives the row's own parts when it has them, one of them empty or not", () => {
    expect(partsOf({ full_name: 'Ava de la Sample', first_name: 'Ava', last_name: 'de la Sample' })).toEqual({ first: 'Ava', last: 'de la Sample' })
    expect(partsOf({ full_name: 'Sample', first_name: '', last_name: 'Sample' })).toEqual({ first: '', last: 'Sample' })
  })

  it("gives the rules' guess for a name not split yet", () => {
    expect(partsOf({ full_name: 'Sample, Ava' })).toEqual({ first: 'Ava', last: 'Sample' })
    expect(partsOf({ full_name: 'Ava Marie Sample', first_name: null, last_name: null })).toEqual({ first: 'Ava Marie', last: 'Sample' })
  })

  it('gives empty boxes for the placeholder, and the whole line for text with no letters', () => {
    expect(partsOf({ full_name: PAST_MEMBER_NAME })).toEqual({ first: '', last: '' })
    expect(partsOf({ full_name: '12345' })).toEqual({ first: '12345', last: '' })
  })
})
