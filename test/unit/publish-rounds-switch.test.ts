// test/unit/publish-rounds-switch.test.ts
//
// publishRounds has a server half, since the functions cannot read src/lib/features.ts: PUBLISH_ROUNDS_ON in
// functions/utils/live/publishSwitch.ts. They are turned on in the same change, so they are held equal here, as
// the modules export them and as each file writes its value, once.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { PUBLISH_ROUNDS_ON } from '../../functions/utils/live/publishSwitch'

const ROOT = join(__dirname, '../..')
const written = (path: string, pattern: RegExp) => {
  const found = [...readFileSync(join(ROOT, path), 'utf8').matchAll(pattern)]
  expect(found, `${path} writes its value once`).toHaveLength(1)
  return found[0][1] === 'true'
}

describe('publishRounds and PUBLISH_ROUNDS_ON', () => {
  it('are equal as exported', () => { expect(PUBLISH_ROUNDS_ON).toBe(FEATURES.publishRounds) })
  it('are equal as each file writes them', () => {
    expect(written('functions/utils/live/publishSwitch.ts', /^export const PUBLISH_ROUNDS_ON = (true|false)$/gm))
      .toBe(written('src/lib/features.ts', /^\s*publishRounds:\s*(true|false),/gm))
  })
})
