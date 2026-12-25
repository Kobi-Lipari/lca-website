// test/unit/section-change-switch.test.ts
//
// changeSection, the switch for a player's or a parent's own move of an unpaid entry to another
// section, has a server half, since the functions cannot read src/lib/features.ts: SECTION_CHANGE_ON
// in functions/utils/registration/sectionChange.ts. The two are turned on in the same change, so they
// are held equal here in the ways test/unit/member-card-qr-switch.test.ts holds its pair: as the
// modules export them; as each file writes its value, once; by the comment above the constant, which
// says what it turns on and names the switch and this file; and by the constant's file reading no
// setting of its surroundings and importing nothing. Both ship off. The handler reads the constant at
// each call, never copied into a variable of its own module.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'
import { SECTION_CHANGE_ON } from '../../functions/utils/registration/sectionChange'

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

const PAIR = { feature: 'changeSection', constant: 'SECTION_CHANGE_ON', file: 'functions/utils/registration/sectionChange.ts', value: SECTION_CHANGE_ON } as const
const HANDLER = 'functions/api/registrations/[id].ts'

describe('SECTION_CHANGE_ON follows changeSection', () => {
  it('SECTION_CHANGE_ON equals FEATURES.changeSection, and both ship off', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(DECLARED_SWITCHES[PAIR.feature]).toBe(false)
    expect(PAIR.value).toBe(false)
  })

  it('functions/utils/registration/sectionChange.ts writes SECTION_CHANGE_ON as src/lib/features.ts writes changeSection', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('SECTION_CHANGE_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/section-change-switch.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it('the handler reads the constant inside its calls, never copied into a variable of the module', () => {
    const text = read(HANDLER)
    expect(text).toMatch(/import \{ SECTION_CHANGE_ON \} from '\.\.\/\.\.\/utils\/registration\/sectionChange'/)
    expect(text).not.toMatch(/^(const|let|var) \w+ = .*SECTION_CHANGE_ON/m)
    expect([...text.matchAll(/SECTION_CHANGE_ON/g)].length).toBeGreaterThanOrEqual(4)
  })

  it('the page offers the button only through the switch', () => {
    expect(read('src/pages/TournamentDetailPage.tsx')).toMatch(/shouldOfferSectionChange\(\{ switchOn: FEATURES\.changeSection,/)
    expect(read('src/areas/households/components/FamilyRegistrationPanel.tsx')).toMatch(/shouldOfferSectionChange\(\{ switchOn: FEATURES\.changeSection,/)
  })
})
