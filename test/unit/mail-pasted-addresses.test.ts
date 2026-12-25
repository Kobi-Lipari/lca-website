// test/unit/mail-pasted-addresses.test.ts
//
// pastedAddresses and tidyAddress in domain/mail/pastedAddresses.ts: the addresses read out of a typed or pasted text,
// as a list copied from a mail program gives them, and the server's typedAddresses, which tidies each address the same
// way. Every address is plainly made up.
import { describe, expect, it } from 'vitest'
import { pastedAddresses, tidyAddress } from '../../domain/mail/pastedAddresses'
import { typedAddresses } from '../../functions/utils/admin/campaigns'

describe('tidyAddress', () => {
  it('takes off the brackets, quotes, a mailto: and the mark after an address, and lowercases it', () => {
    expect(tidyAddress('<Sam@Example.org>')).toBe('sam@example.org')
    expect(tidyAddress('"sam@example.org"')).toBe('sam@example.org')
    expect(tidyAddress('(sam@example.org)')).toBe('sam@example.org')
    expect(tidyAddress('sam@example.org.')).toBe('sam@example.org')
    expect(tidyAddress('<sam@example.org>;')).toBe('sam@example.org')
    expect(tidyAddress('mailto:sam@example.org')).toBe('sam@example.org')
    expect(tidyAddress('  sam@example.org  ')).toBe('sam@example.org')
  })

  it('leaves an address with nothing around it as it is', () => {
    expect(tidyAddress('sam.o\'neil+chess@mail.example.org')).toBe('sam.o\'neil+chess@mail.example.org')
  })
})

describe('pastedAddresses', () => {
  it('reads "Name <address>" lists from a mail program without the brackets, and does not report the names', () => {
    const read = pastedAddresses('Sam Sample <sam@example.org>; "Lee Sample" <lee@example.org>, Pat <PAT@example.org>')
    expect(read.addresses).toEqual(['sam@example.org', 'lee@example.org', 'pat@example.org'])
    expect(read.leftOut).toEqual([])
  })

  it('reports a broken address beside bracketed ones', () => {
    const read = pastedAddresses('Sam Sample <sam@example.org>, Lee <lee@example>')
    expect(read.addresses).toEqual(['sam@example.org'])
    expect(read.leftOut).toEqual(['<lee@example>'])
  })

  it('reports words that are no address when nothing is bracketed, once each', () => {
    const read = pastedAddresses('Email address\nsam@example.org\nsee the sheet see')
    expect(read.addresses).toEqual(['sam@example.org'])
    expect(read.leftOut).toEqual(['email', 'address', 'see', 'the', 'sheet'])
  })

  it('gives each address once, in the order written', () => {
    expect(pastedAddresses('b@example.org a@example.org B@example.org, <a@example.org>').addresses).toEqual(['b@example.org', 'a@example.org'])
  })

  it('finds nothing in an empty text', () => {
    expect(pastedAddresses('  \n ')).toEqual({ addresses: [], leftOut: [] })
  })
})

describe('typedAddresses on the server', () => {
  it('keeps a bracketed address without its brackets', () => {
    expect(typedAddresses(['<Sam@example.org>', 'sam@example.org', ' lee@example.org, '])).toEqual({ extras: ['sam@example.org', 'lee@example.org'] })
  })

  it('still refuses what is no address', () => {
    expect(typedAddresses(['sam@example.org', 'sam@'])).toEqual({ error: 'Not a valid email address: sam@' })
  })
})
