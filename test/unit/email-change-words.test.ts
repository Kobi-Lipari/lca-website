// test/unit/email-change-words.test.ts
//
// My LCA's two helpers for a member changing their sign-in email: comparing
// addresses as the sign-in service does, and reading what a confirmation link
// said on the way back.
import { describe, expect, it } from 'vitest'
import { confirmationFromHash, emailDiffers } from '../../src/components/dashboard/emailChange'

describe('emailDiffers', () => {
  it('sets letter case and outer spaces aside', () => {
    expect(emailDiffers(' Sample@Example.org ', 'sample@example.org')).toBe(false)
    expect(emailDiffers('sample@example.org', 'other@example.org')).toBe(true)
  })
})

describe('confirmationFromHash', () => {
  it('says what to do after the first of two links, an expired link and any other refusal', () => {
    expect(confirmationFromHash('#message=Confirmation+link+accepted.+Please+proceed+to+confirm+link+sent+to+the+other+email')).toContain('other email address')
    expect(confirmationFromHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toContain('expired')
    expect(confirmationFromHash('#error=server_error')).toContain('did not work')
  })
  it('says nothing for any other address part', () => {
    for (const hash of ['', '#profile', '#access_token=made-up&type=email_change']) expect(confirmationFromHash(hash), hash).toBeNull()
  })
})
