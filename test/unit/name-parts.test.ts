// The rules that split a one-line name into a first and last name. Every name
// here is made up.
import { describe, expect, it } from 'vitest'
import { joinName, NAME_CHECKS, splitName, tidyName } from '../../domain/members/nameParts'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'

const sure = (raw: string, first: string, last: string) =>
  expect(splitName(raw)).toEqual({ first, last, check: 'auto', doubts: [] })

const unsure = (raw: string, first: string, last: string, doubts: string[]) =>
  expect(splitName(raw)).toEqual({ first, last, check: 'check', doubts })

describe('sure splits', () => {
  it('two plain words', () => sure('Ava Sample', 'Ava', 'Sample'))
  it('last name first, with a comma', () => sure('Sample, Ava', 'Ava', 'Sample'))
  it('stray spaces', () => sure('  Ava   Sample ', 'Ava', 'Sample'))
  it('one word in small letters in an otherwise cased name', () => sure('Ava sample', 'Ava', 'Sample'))
  it('one word in capitals in an otherwise cased name', () => sure('AVA Sample', 'Ava', 'Sample'))
  it('an apostrophe inside a word', () => sure("Ava O'Sample", 'Ava', "O'Sample"))
  it('letters with accents', () => sure('Zoë Testwood', 'Zoë', 'Testwood'))
  it('a comma name with stray spaces', () => sure(' Sample ,  Ava ', 'Ava', 'Sample'))
})

describe('splits that need a check, with a best guess', () => {
  it('one word', () => unsure('Ava', 'Ava', '', ['oneWord']))
  it('three words: the middle one goes with the first name', () => unsure('Ava Marie Sample', 'Ava Marie', 'Sample', ['manyWords']))
  it('four words', () => unsure('Ava Marie Jo Sample', 'Ava Marie Jo', 'Sample', ['manyWords']))
  it('a comma name with a middle name', () => unsure('Sample, Ava Marie', 'Ava Marie', 'Sample', ['manyWords']))
  it('particles stay with the last name', () => unsure('Ava de la Sample', 'Ava', 'de la Sample', ['manyWords', 'particle']))
  it('a capital particle', () => unsure('Ava Van Sample', 'Ava', 'Van Sample', ['manyWords', 'particle']))
  it('St. as a particle', () => unsure('Ava St. Sample', 'Ava', 'St. Sample', ['manyWords', 'particle']))
  it('two words where the first is a particle', () => unsure('Van Sample', 'Van', 'Sample', ['particle']))
  it('a suffix stays after the last name', () => unsure('Ava Sample Jr.', 'Ava', 'Sample Jr.', ['suffix']))
  it('a suffix after a comma', () => unsure('Ava Sample, Jr.', 'Ava', 'Sample Jr.', ['suffix']))
  it('a suffix in a comma name', () => unsure('Sample Jr., Ava', 'Ava', 'Sample Jr.', ['suffix']))
  it('a suffix after the first name of a comma name moves after the last name', () => unsure('Sample, Ava Sr.', 'Ava', 'Sample Sr.', ['suffix']))
  it('a roman numeral suffix', () => unsure('Ava Sample III', 'Ava', 'Sample III', ['suffix']))
  it('II', () => unsure('Ava Sample II', 'Ava', 'Sample II', ['suffix']))
  it('a hyphen in the last name', () => unsure('Ava Sample-Testwood', 'Ava', 'Sample-Testwood', ['hyphen']))
  it('a hyphen in the first name', () => unsure('Ava-Mae Sample', 'Ava-Mae', 'Sample', ['hyphen']))
  it('an initial for the first name', () => unsure('A. Sample', 'A.', 'Sample', ['initial']))
  it('a middle initial', () => unsure('Ava J. Sample', 'Ava J.', 'Sample', ['manyWords', 'initial']))
  it('a middle initial with no period', () => unsure('Ava J Sample', 'Ava J', 'Sample', ['manyWords', 'initial']))
  it('two capitals that may be initials are kept', () => unsure('AJ Sample', 'AJ', 'Sample', ['initial']))
  it('a whole name in capitals', () => unsure('AVA SAMPLE', 'Ava', 'Sample', ['allCapitals']))
  it('a whole name in small letters', () => unsure('ava sample', 'Ava', 'Sample', ['allSmall']))
  it('capitals with particles', () => unsure('ANA DE LA SAMPLE', 'Ana', 'de la Sample', ['allCapitals', 'manyWords', 'particle']))
  it('small letters with an apostrophe', () => unsure("ava o'sample", 'Ava', "O'Sample", ['allSmall']))
  it('a word in one case that may carry a capital inside', () => unsure('Ava mcsample', 'Ava', 'Mcsample', ['case']))
  it('an address alone', () => unsure('ava.sample@example.org', 'Ava', 'Sample', ['email', 'allSmall']))
  it('an address after a name', () => unsure('Ava Sample <ava@example.org>', 'Ava', 'Sample', ['email']))
  it('an address with digits and one word', () => unsure('player2@example.org', 'Player', '', ['email', 'allSmall', 'oneWord']))
  it('a title before the name', () => unsure('Dr. Ava Sample', 'Ava', 'Sample', ['title']))
  it('two names joined with an ampersand', () => unsure('Ava & Ben Sample', 'Ava Ben', 'Sample', ['characters', 'manyWords']))
  it('a period after the last name', () => unsure('Ava Sample.', 'Ava', 'Sample.', ['characters']))
  it('more than one comma', () => unsure('Sample, Ava, Jr.', 'Ava', 'Sample Jr.', ['commas', 'suffix']))
  it('a last name and a comma only', () => unsure('Sample,', 'Sample', '', ['oneWord']))
  it('a last name, a comma and a title only', () => unsure('Sample, Dr.', '', 'Sample', ['title', 'oneWord']))
})

describe('text that is not split', () => {
  it('nothing', () => expect(splitName('')).toBeNull())
  it('spaces', () => expect(splitName('   ')).toBeNull())
  it('the placeholder of an account made ahead', () => expect(splitName(PAST_MEMBER_NAME)).toBeNull())
  it('no letters', () => expect(splitName('12345')).toBeNull())
  it('an address with no letters before the @', () => expect(splitName('12345@example.org')).toBeNull())
})

describe('joinName and tidyName', () => {
  it('joins the parts with one space', () => expect(joinName(' Ava ', ' de la  Sample ')).toBe('Ava de la Sample'))
  it('leaves out an empty part', () => {
    expect(joinName('Ava', '')).toBe('Ava')
    expect(joinName('', 'Sample')).toBe('Sample')
  })
  it('joins a split back to a clean full name', () => {
    const split = splitName('Sample, Ava')!
    expect(joinName(split.first, split.last)).toBe('Ava Sample')
  })
  it('tidies to one line', () => expect(tidyName(' Ava\n Sample\t')).toBe('Ava Sample'))
  it('the check states, in order', () => expect(NAME_CHECKS).toEqual(['auto', 'check', 'confirmed']))
})
