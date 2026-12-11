// test/unit/result-reports-switch.test.ts
//
// resultReports has a server half, RESULT_REPORTS_ON in functions/utils/live/reports.ts, since the functions cannot
// read src/lib/features.ts. The two are turned on in the same change, so they are held equal here: as the modules
// export them, as each file writes its value, and by the comment above the constant, which names the switch and
// this file. The constant's file reads no setting of its environment.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { RESULT_REPORTS_ON } from '../../functions/utils/live/reports'

const ROOT = join(__dirname, '../..')
const FILE = 'functions/utils/live/reports.ts'
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

describe('RESULT_REPORTS_ON follows resultReports', () => {
  it('equals FEATURES.resultReports', () => {
    expect(typeof RESULT_REPORTS_ON).toBe('boolean')
    expect(RESULT_REPORTS_ON).toBe(FEATURES.resultReports)
  })

  it('is written as the feature is written, once', () => {
    const server = [...read(FILE).matchAll(/export const RESULT_REPORTS_ON = (true|false)\b/g)]
    const site = [...read('src/lib/features.ts').matchAll(/^\s*resultReports:\s*(true|false)\b/gm)]
    expect(server).toHaveLength(1)
    expect(site).toHaveLength(1)
    expect(server[0][1]).toBe(site[0][1])
  })

  it('says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const RESULT_REPORTS_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('resultReports')
    expect(comment).toContain('test/unit/result-reports-switch.test.ts')
  })

  it('reads no setting of its environment', () => {
    expect(read(FILE)).not.toMatch(/\benv\./)
  })
})
