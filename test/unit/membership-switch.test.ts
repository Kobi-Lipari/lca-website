// newMembership has a server half, since the functions cannot read
// src/lib/features.ts (brief 0.2): NEW_MEMBERSHIP_ON in
// functions/utils/membershipSwitch.ts. The two are turned on in the same
// change, so they are held equal here, as exported and as each file writes
// its value, once.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { NEW_MEMBERSHIP_ON } from '../../functions/utils/membershipSwitch'

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')

describe('newMembership and NEW_MEMBERSHIP_ON', () => {
  it('are equal as exported', () => {
    expect(NEW_MEMBERSHIP_ON).toBe(FEATURES.newMembership)
  })

  it('are equal as each file writes its value', () => {
    const server = [...read('functions/utils/membershipSwitch.ts').matchAll(/export const NEW_MEMBERSHIP_ON = (true|false)/g)]
    const client = [...read('src/lib/features.ts').matchAll(/^\s+newMembership: (true|false),/gm)]
    expect(server).toHaveLength(1)
    expect(client).toHaveLength(1)
    expect(server[0][1]).toBe(client[0][1])
  })

  it('is read by the donation checkout inside its handler', () => {
    expect(read('functions/api/donations/checkout.ts')).toContain('NEW_MEMBERSHIP_ON && body?.returnTo')
  })
})
