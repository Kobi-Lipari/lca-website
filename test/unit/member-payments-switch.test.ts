// test/unit/member-payments-switch.test.ts
//
// memberPayments, the switch for My LCA's Payments list and its receipts, has a server half, since
// the functions cannot read src/lib/features.ts: MEMBER_PAYMENTS_ON in
// functions/utils/payments/memberPayments.ts. The two are turned on in the same change, so they are
// held equal here in the ways test/unit/member-card-qr-switch.test.ts holds its pair: as the modules
// export them; as each file writes its value, once; by the comment above the constant, which says
// what it turns on and names the switch and this file; and by the constant's file reading no setting
// of its surroundings. Both ship off. Each of the two handlers reads it first, before anything else,
// and the page asks for the item only through the switch.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'
import { MEMBER_PAYMENTS_ON } from '../../functions/utils/payments/memberPayments'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

/** The switch's value as src/lib/features.ts writes it: the one `name: true,` or `name: false,` line. */
function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

/** The constant's value as its file writes it: the one `export const NAME = true` or `= false` line. */
function constantWritten(path: string, name: string): boolean {
  const found = [...read(path).matchAll(new RegExp(`^export const ${name} = (true|false)$`, 'gm'))]
  expect(found, `${name} is set once in ${path}`).toHaveLength(1)
  return found[0][1] === 'true'
}

const PAIR = { feature: 'memberPayments', constant: 'MEMBER_PAYMENTS_ON', file: 'functions/utils/payments/memberPayments.ts', value: MEMBER_PAYMENTS_ON } as const
const HANDLERS = ['functions/api/me/payments.ts', 'functions/api/me/payments/[id].ts'] as const

describe('MEMBER_PAYMENTS_ON follows memberPayments', () => {
  it('MEMBER_PAYMENTS_ON equals FEATURES.memberPayments, and both ship off', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(DECLARED_SWITCHES[PAIR.feature]).toBe(false)
    expect(PAIR.value).toBe(false)
  })

  it('functions/utils/payments/memberPayments.ts writes MEMBER_PAYMENTS_ON as src/lib/features.ts writes memberPayments', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('MEMBER_PAYMENTS_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/member-payments-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it.each(HANDLERS)('%s reads the constant first, before the sign-in and the database', (path) => {
    const text = read(path)
    const handler = text.slice(text.indexOf('export const onRequestGet'))
    const guard = handler.indexOf('if (!MEMBER_PAYMENTS_ON)')
    expect(guard).toBeGreaterThan(0)
    expect(handler.indexOf('context.'), `nothing of the request is read before the guard in ${path}`).toBeGreaterThan(guard)
    for (const later of ['requireAuthedMember(', 'context.env.DB']) {
      const at = handler.indexOf(later)
      expect(at, `${later} comes after the guard in ${path}`).toBeGreaterThan(guard)
    }
  })

  it('the page offers the item only through the switch', () => {
    expect(read('src/pages/DashboardPage.tsx')).toMatch(/payments: FEATURES\.memberPayments,/)
  })
})
