// test/unit/member-card-qr-switch.test.ts
//
// memberCardQr, the switch for the member card's signed QR, has a server half, since the functions
// cannot read src/lib/features.ts: MEMBER_CARD_QR_ON in functions/utils/memberCard.ts. The two are
// turned on in the same change, so they are held equal here in the four ways
// test/unit/family-view-switch.test.ts holds its pair: as the modules export them; as each file
// writes its value, once; by the comment above the constant, which says what it turns on and names
// the switch and this file; and by the constant's file reading no setting of its surroundings and
// importing nothing. Both ship off. Each of the two handlers reads it first, before anything else.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { MEMBER_CARD_QR_ON } from '../../functions/utils/memberCard'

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

const PAIR = { feature: 'memberCardQr', constant: 'MEMBER_CARD_QR_ON', file: 'functions/utils/memberCard.ts', value: MEMBER_CARD_QR_ON } as const

describe('MEMBER_CARD_QR_ON follows memberCardQr', () => {
  it('MEMBER_CARD_QR_ON equals FEATURES.memberCardQr, and both ship off', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(PAIR.value).toBe(false)
  })

  it('functions/utils/memberCard.ts writes MEMBER_CARD_QR_ON as src/lib/features.ts writes memberCardQr', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('MEMBER_CARD_QR_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/member-card-qr-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it('is read first inside each of the two handlers, at each call, never copied at module load', () => {
    for (const [path, method, before] of [
      ['functions/api/me/card.ts', 'onRequestGet', 'requireAuthedMember(context'],
      ['functions/api/admin/tournaments/[id]/checkin-card.ts', 'onRequestPost', 'requireTournamentManager(context'],
    ] as const) {
      const handler = read(path)
      expect(handler, path).toMatch(/import \{ MEMBER_CARD_QR_ON \} from '(\.\.\/)+utils\/memberCard'/)
      const body = handler.slice(handler.indexOf(`export const ${method}`))
      expect(body.indexOf('if (!MEMBER_CARD_QR_ON)'), path).toBeGreaterThan(0)
      expect(body.indexOf('if (!MEMBER_CARD_QR_ON)'), path).toBeLessThan(body.indexOf(before))
      expect(handler, path).not.toMatch(/=\s*MEMBER_CARD_QR_ON\b/)
    }
  })
})
