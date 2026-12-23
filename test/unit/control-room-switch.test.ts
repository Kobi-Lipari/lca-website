// test/unit/control-room-switch.test.ts
//
// controlRoom, the switch for the control room, has a server half, since the functions cannot read
// src/lib/features.ts: CONTROL_ROOM_ON in functions/utils/admin/controlRoomSwitch.ts. The two are turned on in the
// same change, so they are held equal here: as the modules export them; as each file writes its value, once; by the
// comment above the constant, which says what it turns on and names the switch and this file; and by the constant's
// file reading no setting of its environment, so nothing outside the code can turn it on. The switch ships off.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { STUCK_AFTER_MINUTES } from '../../functions/utils/admin/controlRoom'
import { CONTROL_ROOM_ON } from '../../functions/utils/admin/controlRoomSwitch'
import { UNCONFIRMED_AFTER_MINUTES } from '../../functions/api/admin/payments-attention'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const FILE = 'functions/utils/admin/controlRoomSwitch.ts'

function written(path: string, pattern: RegExp): boolean {
  const found = [...read(path).matchAll(pattern)]
  expect(found, `set once in ${path}`).toHaveLength(1)
  return found[0][1] === 'true'
}

describe('CONTROL_ROOM_ON follows controlRoom', () => {
  it('the two are equal, and both are off', () => {
    expect(CONTROL_ROOM_ON).toBe(FEATURES.controlRoom)
    expect(CONTROL_ROOM_ON).toBe(false)
  })

  it('each file writes the same value, once', () => {
    expect(written(FILE, /^export const CONTROL_ROOM_ON = (true|false)$/gm)).toBe(written('src/lib/features.ts', /^\s*controlRoom:\s*(true|false),/gm))
  })

  it('the constant says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const CONTROL_ROOM_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('controlRoom')
    expect(comment).toContain('test/unit/control-room-switch.test.ts')
  })

  it('reads no setting of the environment: a constant in the code alone', () => {
    expect(read(FILE)).not.toMatch(/\benv\b|process\.|import\.meta|^import /m)
  })
})

describe('the control room reuses the rules that exist', () => {
  it('a checkout counts as stuck after the same wait as on Card payments to check', () => {
    expect(STUCK_AFTER_MINUTES).toBe(UNCONFIRMED_AFTER_MINUTES)
  })

  it('the read writes nothing and calls nothing outside the database', () => {
    const text = read('functions/utils/admin/controlRoom.ts').replace(/\/\/.*$/gm, '')
    expect(text).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|CREATE)\b/)
    expect(text).not.toMatch(/\bfetch\(|\benv\b/)
  })
})
