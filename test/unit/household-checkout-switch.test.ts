import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOUSEHOLD_CHECKOUT_ON } from '../../functions/utils/registration/checkout'

// Functions cannot read src/lib/features.ts, so the server's constant is held equal to the page switch here.
describe('householdCheckout and HOUSEHOLD_CHECKOUT_ON', () => {
  it('agree', () => {
    const source = readFileSync('src/lib/features.ts', 'utf8')
    const match = /^\s*householdCheckout:\s*(true|false)\b/m.exec(source)
    expect(match, 'householdCheckout is set in src/lib/features.ts').not.toBeNull()
    expect(HOUSEHOLD_CHECKOUT_ON).toBe(match![1] === 'true')
  })
})
