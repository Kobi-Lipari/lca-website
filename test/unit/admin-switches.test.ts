// test/unit/admin-switches.test.ts
//
// memberImport, the switch for Admin's "Add past members", the sign-in words
// for an account made ahead and the "Finish your profile" step (decision
// 103), has a server half, since the functions cannot read
// src/lib/features.ts: MEMBER_IMPORT_ON in functions/utils/admin/switches.ts.
// The two are turned on in the same change, so they are held equal here in
// the four ways test/unit/board-photos-switch.test.ts holds its pair: as the
// modules export them; as each file writes its value, once; by the comment
// above the constant, which says what it turns on and names the switch and
// this file; and by the constant's file reading no setting of its
// surroundings and importing nothing. The handler reads the constant inside
// its function, at each call, never copied into a variable of its module.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { MEMBER_IMPORT_ON, NAME_PARTS_ON } from '../../functions/utils/admin/switches'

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

const PAIR = { feature: 'memberImport', constant: 'MEMBER_IMPORT_ON', file: 'functions/utils/admin/switches.ts', value: MEMBER_IMPORT_ON } as const
const HANDLER = 'functions/api/admin/members/import.ts'

describe('MEMBER_IMPORT_ON follows memberImport', () => {
  it('MEMBER_IMPORT_ON equals FEATURES.memberImport, and both ship on', () => {
    expect(typeof PAIR.value).toBe('boolean')
    expect(PAIR.value).toBe(FEATURES[PAIR.feature])
    expect(PAIR.value).toBe(true)
  })

  it('functions/utils/admin/switches.ts writes MEMBER_IMPORT_ON as src/lib/features.ts writes memberImport', () => {
    expect(constantWritten(PAIR.file, PAIR.constant)).toBe(switchWritten(PAIR.feature))
  })

  it('MEMBER_IMPORT_ON says what it turns on and names its switch and this file', () => {
    const text = read(PAIR.file)
    const at = text.indexOf(`export const ${PAIR.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(PAIR.feature)
    expect(comment).toContain('test/unit/admin-switches.test.ts')
  })

  it('reads no setting of its surroundings and imports nothing: a constant in the code alone', () => {
    const text = read(PAIR.file)
    expect(text).not.toMatch(/\benv\b|process\.|import\.meta/)
    expect(text).not.toMatch(/^import\b/m)
  })

  it('the handler reads it inside its function, right after the sign-in check, and never keeps a copy', () => {
    const text = read(HANDLER)
    expect(text).toContain("import { MEMBER_IMPORT_ON } from '../../../utils/admin/switches'")
    expect(text).toContain("  if (isResponse(authed)) return authed\n  if (!MEMBER_IMPORT_ON) return errorResponse('Not found', 404)\n")
    const code = text.split('\n').filter((line) => !line.trimStart().startsWith('//')).join('\n')
    expect(code.match(/MEMBER_IMPORT_ON/g)).toHaveLength(2)
  })
})

// nameParts, the switch for Admin's "Names to check" and First name and Last name on My Profile, has its server half in
// the same file: NAME_PARTS_ON. It ships off; the two are turned on together, in a change of their own.
const NAMES = { feature: 'nameParts', constant: 'NAME_PARTS_ON', file: 'functions/utils/admin/switches.ts', value: NAME_PARTS_ON } as const
const NAMES_HANDLER = 'functions/api/admin/members/names.ts'

describe('NAME_PARTS_ON follows nameParts', () => {
  it('NAME_PARTS_ON equals FEATURES.nameParts, and both ship off', () => {
    expect(typeof NAMES.value).toBe('boolean')
    expect(NAMES.value).toBe(FEATURES[NAMES.feature])
    expect(NAMES.value).toBe(false)
  })

  it('functions/utils/admin/switches.ts writes NAME_PARTS_ON as src/lib/features.ts writes nameParts', () => {
    expect(constantWritten(NAMES.file, NAMES.constant)).toBe(switchWritten(NAMES.feature))
  })

  it('NAME_PARTS_ON says what it turns on and names its switch and this file', () => {
    const text = read(NAMES.file)
    const at = text.indexOf(`export const ${NAMES.constant} =`)
    expect(at).toBeGreaterThan(0)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain(NAMES.feature)
    expect(comment).toContain('test/unit/admin-switches.test.ts')
  })

  it('both methods of the handler read it inside their function, right after the sign-in check, and never keep a copy', () => {
    const text = read(NAMES_HANDLER)
    expect(text).toContain("import { NAME_PARTS_ON } from '../../../utils/admin/switches'")
    const checks = text.split("  if (isResponse(authed)) return authed\n  if (!NAME_PARTS_ON) return errorResponse('Not found', 404)\n").length - 1
    expect(checks).toBe(2)
    const code = text.split('\n').filter((line) => !line.trimStart().startsWith('//')).join('\n')
    expect(code.match(/NAME_PARTS_ON/g)).toHaveLength(3)
  })
})
