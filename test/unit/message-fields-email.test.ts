// The public message forms take one email address in the email field.
import { describe, expect, it } from 'vitest'
import { isOneAddress, messageFields } from '../../functions/utils/formLimits'

const fields = (email: string) => messageFields({ name: 'Ava Sample', email, subject: 'Hello', body: 'A question.' })

describe('the email on a public message', () => {
  it('is kept when it is one address', () => {
    for (const email of ['ava@example.org', ' ava.o\'sample+chess@mail.example.co ']) expect(isOneAddress(fields(email)!.email)).toBe(true)
  })

  it('is refused when it is not', () => {
    for (const email of ['ava', 'ava@', '@example.org', 'ava@example', 'ava@example.org, ben@example.org', 'ava@example.org;ben@example.org', 'Ava <ava@example.org>', 'a@b@example.org']) {
      expect(isOneAddress(fields(email)!.email)).toBe(false)
    }
  })
})
