// The authenticator switch's words: who is told what, and nobody it does not ask.
import { describe, expect, it } from 'vitest'

import { secondStepOpens, switchCovers } from '@/areas/admin/secondStepNeeded'

const seat = (slug: string) => [{ slug }]

describe('who the authenticator switch covers', () => {
  it('is the President, the Secretary - Treasurer and the read-only roles, never an LCA admin', () => {
    expect(switchCovers('member', seat('president'))).toBe(true)
    expect(switchCovers('member', seat('secretary-treasurer'))).toBe(true)
    expect(switchCovers('lca_observer', [])).toBe(true)
    expect(switchCovers('lca_officer', [])).toBe(true)
    expect(switchCovers('lca_admin', seat('president'))).toBe(false)
    for (const slug of ['vice-president', 'media-manager', 'scholastic-director']) expect(switchCovers('member', seat(slug))).toBe(false)
  })

  it('names only what always asks while the switch is off', () => {
    expect(secondStepOpens('member', seat('president'), false)).toBe('open the mail archive, sponsors and site photos')
    expect(secondStepOpens('member', seat('secretary-treasurer'), true)).toContain('member list')
    expect(secondStepOpens('lca_observer', [], false)).toBeNull()
    expect(secondStepOpens('member', [], true)).toBeNull()
  })
})
