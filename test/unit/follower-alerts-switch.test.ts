// test/unit/follower-alerts-switch.test.ts
//
// roundAlerts and followerAlerts have server halves, since the functions and the workers cannot read
// src/lib/features.ts: ROUND_ALERTS_ON and FOLLOWER_ALERTS_ON in functions/utils/live/alerts.ts. Each is turned on in
// the same change as its switch, so they are held equal here, the way test/unit/feed-stale-switch.test.ts holds its
// pair. followerAlerts stays off until the pilot review.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { FOLLOWER_ALERTS_ON, ROUND_ALERTS_ON } from '../../functions/utils/live/alerts'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const FILE = 'functions/utils/live/alerts.ts'

function switchWritten(name: string): boolean {
  const found = [...read('src/lib/features.ts').matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  expect(found, `${name} is set once in src/lib/features.ts`).toHaveLength(1)
  return found[0][1] === 'true'
}

describe.each([
  ['ROUND_ALERTS_ON', 'roundAlerts', ROUND_ALERTS_ON, FEATURES.roundAlerts],
  ['FOLLOWER_ALERTS_ON', 'followerAlerts', FOLLOWER_ALERTS_ON, FEATURES.followerAlerts],
] as const)('%s follows %s', (constant, feature, server, client) => {
  it('is a boolean equal to the switch', () => {
    expect(typeof server).toBe('boolean')
    expect(server).toBe(client)
  })

  it('is written once in the file, as the switch is written in src/lib/features.ts', () => {
    const found = [...read(FILE).matchAll(new RegExp(`^export const ${constant} = (true|false)$`, 'gm'))]
    expect(found).toHaveLength(1)
    expect(found[0][1] === 'true').toBe(switchWritten(feature))
  })

  it('says what it turns on and names its switch', () => {
    const text = read(FILE)
    const at = text.indexOf(`export const ${constant} =`)
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toContain(feature)
    expect(comment).toMatch(/Turned on with/)
  })
})

describe('the follower switch', () => {
  it('stays off until the pilot review', () => {
    expect(FOLLOWER_ALERTS_ON).toBe(false)
    expect(FEATURES.followerAlerts).toBe(false)
  })
})
