// The From line of an emailed reply is read for its address only up to a set length.
import { describe, expect, it } from 'vitest'
import { FROM_LINE_MAX, fromAddress } from '../../domain/mail/helpReply'

describe('the From line of an emailed reply', () => {
  it('is read up to the set length and no further', () => {
    const address = '<ava@example.org>'
    const line = (length: number) => `${'a'.repeat(length - address.length - 1)} ${address}`
    expect(fromAddress(line(FROM_LINE_MAX))).toBe('ava@example.org')
    expect(fromAddress(line(FROM_LINE_MAX + 1))).toBeNull()
  })
})
