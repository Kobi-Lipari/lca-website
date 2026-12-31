// test/unit/uscf-name-match.test.ts
// Which differences between a member's name and US Chess's name for their ID are let through (domain/members/uscfName.ts).
// Every name is made up.
import { describe, expect, it } from 'vitest'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { sameNameAsUscf } from '../../domain/members/uscfName'

describe('sameNameAsUscf', () => {
  it.each([
    ['Ava Sample', 'AVA SAMPLE', 'capitals'],
    ['Sample, Ava', 'Ava Sample', 'last name first'],
    ['Mike Sample', 'Michael Sample', 'a short form'],
    ['Bill Sample', 'William Sample', 'a short form that starts differently'],
    ['Alexander Sample', 'Alex Sample', 'the start of the name'],
    ['Ava M. Sample', 'Ava Sample', 'a middle initial'],
    ['Ava Marie Sample', 'Ava Sample', 'a middle name on one side'],
    ['Marie Sample', 'Ava Marie Sample', 'going by the middle name'],
    ['J. Sample', 'John Sample', 'an initial'],
    ['John Sample Jr.', 'John Sample', 'a suffix'],
    ['John Sample III', 'JOHN SAMPLE JR', 'two suffixes'],
    ['José Núñez', 'Jose Nunez', 'accents'],
    ['Ava Sample-Testwood', 'Ava Sample', 'half of a double last name'],
    ['Cy de la Testwood', 'Cy Delatestwood', 'a last name written as one word'],
    ["Pat O'Sample", 'Pat Osample', 'an apostrophe'],
    ['Ava Testwod', 'Ava Testwood', 'one letter missing'],
    ['Wei Sample Li', 'Li Wei', 'a family name first'],
    ['Sample', 'Ava Sample', 'one word only'],
  ])('%s and %s go together: %s', (mine, theirs) => {
    expect(sameNameAsUscf(mine, theirs)).toBe(true)
    expect(sameNameAsUscf(theirs, mine)).toBe(true)
  })

  it.each([
    ['Ava Sample', 'Robert Sample', 'a parent and a child'],
    ['Ava Sample', 'Ava Testwood', 'the same first name alone'],
    ['Ava Sample', 'Cy Testwood', 'nothing in common'],
    ['Ava J. Sample', 'James Testwood', 'an initial alone'],
    ['James Thomas', 'Thomas Reed', 'one name that is first here and last there'],
    ['', 'Ava Sample', 'no name'],
  ])('%s and %s do not: %s', (mine, theirs) => {
    expect(sameNameAsUscf(mine, theirs)).toBe(false)
    expect(sameNameAsUscf(theirs, mine)).toBe(false)
  })

  it('holds an account made ahead, with no name yet, to nothing', () => {
    expect(sameNameAsUscf(PAST_MEMBER_NAME, 'Ava Sample')).toBe(true)
  })
})
