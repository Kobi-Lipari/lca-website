// The plain parts of Admin's "Add past members" (src/areas/admin/pastMembersImport.ts):
// the pieces of a pasted list, the requests they go in, and the words for the
// counts. Every address here is made up.
import { describe, expect, it } from 'vitest'
import {
  NO_COUNTS,
  addCounts,
  countWords,
  countsWords,
  doneWords,
  piecesOf,
  progressWords,
  requestsOf,
  stoppedWords,
  tooManyWords,
} from '@/areas/admin/pastMembersImport'
import { PAST_MEMBERS_PER_REQUEST, PAST_MEMBERS_PER_RUN, type PastMemberCounts } from '@domain/members/pastMember'

const counts = (over: Partial<PastMemberCounts> = {}): PastMemberCounts => ({ ...NO_COUNTS, ...over })

describe('piecesOf', () => {
  it('splits on line breaks, spaces, commas and semicolons, in order', () => {
    expect(piecesOf('player-one@example.org\nplayer-two@example.org, player-three@example.org;player-four@example.org player-five@example.org'))
      .toEqual([
        'player-one@example.org',
        'player-two@example.org',
        'player-three@example.org',
        'player-four@example.org',
        'player-five@example.org',
      ])
  })

  it('drops empty pieces from doubled separators and leading or trailing ones', () => {
    expect(piecesOf(' ,;\n\r\n a@example.org,, ;b@example.org \n')).toEqual(['a@example.org', 'b@example.org'])
  })

  it('gives nothing for an empty or blank box', () => {
    expect(piecesOf('')).toEqual([])
    expect(piecesOf('  \n\t ')).toEqual([])
  })

  it('leaves what is not an address in the list, for the server to count', () => {
    expect(piecesOf('Player One, not-an-address')).toEqual(['Player', 'One', 'not-an-address'])
  })

  it('keeps a repeated address, since the server decides what is a repeat', () => {
    expect(piecesOf('a@example.org a@example.org')).toEqual(['a@example.org', 'a@example.org'])
  })
})

describe('requestsOf', () => {
  const make = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)

  it('takes 25 pieces to a request', () => {
    expect(PAST_MEMBERS_PER_REQUEST).toBe(25)
  })

  it('gives no requests for no pieces', () => {
    expect(requestsOf([])).toEqual([])
  })

  it('keeps a list of exactly 25 in one request', () => {
    expect(requestsOf(make(25)).map((r) => r.length)).toEqual([25])
  })

  it('starts a second request at the 26th piece', () => {
    const out = requestsOf(make(26))
    expect(out.map((r) => r.length)).toEqual([25, 1])
    expect(out[1]).toEqual(['p26'])
  })

  it('puts the rest in the last request, and keeps the order across all of them', () => {
    const pieces = make(60)
    const out = requestsOf(pieces)
    expect(out.map((r) => r.length)).toEqual([25, 25, 10])
    expect(out.flat()).toEqual(pieces)
  })

  it('splits the largest run into 80 full requests', () => {
    const out = requestsOf(make(PAST_MEMBERS_PER_RUN))
    expect(out).toHaveLength(80)
    expect(out.every((r) => r.length === 25)).toBe(true)
  })
})

describe('countWords', () => {
  it('writes a comma for thousands', () => {
    expect(countWords(0)).toBe('0')
    expect(countWords(999)).toBe('999')
    expect(countWords(1000)).toBe('1,000')
    expect(countWords(2000)).toBe('2,000')
    expect(countWords(1234567)).toBe('1,234,567')
  })
})

describe('tooManyWords', () => {
  it('takes 2,000 pieces', () => {
    expect(PAST_MEMBERS_PER_RUN).toBe(2000)
    expect(tooManyWords(2000)).toBeNull()
    expect(tooManyWords(0)).toBeNull()
  })

  it('refuses 2,001 in words, with commas', () => {
    expect(tooManyWords(2001)).toBe('This list has 2,001 entries. Add at most 2,000 at a time.')
  })

  it('refuses a much longer list with its own count', () => {
    expect(tooManyWords(12345)).toBe('This list has 12,345 entries. Add at most 2,000 at a time.')
  })
})

describe('progressWords', () => {
  it('says how far the run has got', () => {
    expect(progressWords(25, 60)).toBe('Checked 25 of 60.')
    expect(progressWords(0, 60)).toBe('Checked 0 of 60.')
  })

  it('writes thousands with a comma', () => {
    expect(progressWords(1500, 2000)).toBe('Checked 1,500 of 2,000.')
  })
})

describe('countsWords', () => {
  it('always says added, already had an account and not an address', () => {
    expect(countsWords(counts())).toBe('Added 0. Already had an account 0. Not an address 0.')
  })

  it('leaves out the other three when there are none', () => {
    const words = countsWords(counts({ added: 3, already: 1, notAddress: 1 }))
    expect(words).toBe('Added 3. Already had an account 1. Not an address 1.')
    expect(words).not.toContain('sign-in')
    expect(words).not.toContain('do-not-send')
    expect(words).not.toContain('Could not')
  })

  it('adds a sign-in but no account only when there are some', () => {
    expect(countsWords(counts({ signInOnly: 2 }))).toBe(
      'Added 0. Already had an account 0. Not an address 0. Has a sign-in but no account: 2.',
    )
  })

  it('adds the do-not-send list only when there are some', () => {
    expect(countsWords(counts({ doNotSend: 4 }))).toBe(
      'Added 0. Already had an account 0. Not an address 0. On the do-not-send list: 4.',
    )
  })

  it('adds could not be added only when there are some', () => {
    expect(countsWords(counts({ failed: 1 }))).toBe(
      'Added 0. Already had an account 0. Not an address 0. Could not be added: 1.',
    )
  })

  it('says the optional three in a fixed order after the always three', () => {
    expect(countsWords(counts({ added: 1, already: 2, notAddress: 3, signInOnly: 4, doNotSend: 5, failed: 6 }))).toBe(
      'Added 1. Already had an account 2. Not an address 3. Has a sign-in but no account: 4. On the do-not-send list: 5. Could not be added: 6.',
    )
  })

  it('writes thousands with a comma in every count', () => {
    expect(countsWords(counts({ added: 1540, already: 2000, notAddress: 1000, signInOnly: 1200, doNotSend: 3400, failed: 1100 }))).toBe(
      'Added 1,540. Already had an account 2,000. Not an address 1,000. Has a sign-in but no account: 1,200. On the do-not-send list: 3,400. Could not be added: 1,100.',
    )
  })

  it('never writes a decimal point or an address', () => {
    expect(countsWords(counts({ added: 3 }))).not.toMatch(/@|\.\d/)
  })
})

describe('doneWords', () => {
  it('starts with Done and says the counts', () => {
    expect(doneWords(counts({ added: 540, already: 200, notAddress: 20 }))).toBe(
      'Done. Added 540. Already had an account 200. Not an address 20.',
    )
  })

  it('carries the optional counts when there are some', () => {
    expect(doneWords(counts({ added: 1, doNotSend: 2 }))).toBe(
      'Done. Added 1. Already had an account 0. Not an address 0. On the do-not-send list: 2.',
    )
  })
})

describe('stoppedWords', () => {
  it('says how far it got, the counts so far and that nothing is lost', () => {
    expect(stoppedWords(25, 60, counts({ added: 20, already: 5 }))).toBe(
      'Stopped after 25 of 60. Added 20. Already had an account 5. Not an address 0. Nothing is lost: adding the same list again skips what is done.',
    )
  })

  it('writes thousands with a comma and says a failure', () => {
    expect(stoppedWords(1500, 2000, counts({ added: 1400, failed: 1 }))).toBe(
      'Stopped after 1,500 of 2,000. Added 1,400. Already had an account 0. Not an address 0. Could not be added: 1. Nothing is lost: adding the same list again skips what is done.',
    )
  })
})

describe('addCounts', () => {
  it('adds each count to its own', () => {
    expect(
      addCounts(
        counts({ added: 1, already: 2, signInOnly: 3, doNotSend: 4, notAddress: 5, failed: 6 }),
        counts({ added: 10, already: 20, signInOnly: 30, doNotSend: 40, notAddress: 50, failed: 60 }),
      ),
    ).toEqual({ added: 11, already: 22, signInOnly: 33, doNotSend: 44, notAddress: 55, failed: 66 })
  })

  it('leaves its inputs as they were, so NO_COUNTS stays empty', () => {
    addCounts(NO_COUNTS, counts({ added: 5 }))
    expect(NO_COUNTS).toEqual({ added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 })
  })
})
