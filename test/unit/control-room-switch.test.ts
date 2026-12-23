// test/unit/control-room-switch.test.ts
//
// controlRoom, the switch for the control room, has a server half, since the functions cannot read
// src/lib/features.ts: CONTROL_ROOM_ON in functions/utils/admin/controlRoomSwitch.ts. The two are turned on in the
// same change, so they are held equal here: as the modules export them; as each file writes its value, once; by the
// comment above the constant, which says what it turns on and names the switch and this file; and by the constant's
// file reading no setting of its environment, so nothing outside the code can turn it on. controlRoom is on; the
// pauses' switch, sitePauses, is off.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { STUCK_AFTER_MINUTES } from '../../functions/utils/admin/controlRoom'
import { CONTROL_ROOM_ON, JOB_RUNS_ON, PAUSES_ON, SCHEDULED_CHANGES_ON, WELLNESS_VIEW_ON } from '../../functions/utils/admin/controlRoomSwitch'
import { UNCONFIRMED_AFTER_MINUTES } from '../../functions/api/admin/payments-attention'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const FILE = 'functions/utils/admin/controlRoomSwitch.ts'

/** Every file under functions/api that calls createCheckoutSession. */
function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []))
}
const STARTERS = filesUnder('functions/api').filter((f) => read(f).includes('await createCheckoutSession(')).sort()

function written(path: string, pattern: RegExp): boolean {
  const found = [...read(path).matchAll(pattern)]
  expect(found, `set once in ${path}`).toHaveLength(1)
  return found[0][1] === 'true'
}

describe('CONTROL_ROOM_ON follows controlRoom', () => {
  it('the two are equal, and both are on', () => {
    expect(CONTROL_ROOM_ON).toBe(FEATURES.controlRoom)
    expect(CONTROL_ROOM_ON).toBe(true)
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

describe('PAUSES_ON follows sitePauses', () => {
  it('the two are equal, and both are off', () => {
    expect(PAUSES_ON).toBe(FEATURES.sitePauses)
    expect(PAUSES_ON).toBe(false)
  })

  it('each file writes the same value, once', () => {
    expect(written(FILE, /^export const PAUSES_ON = (true|false)$/gm)).toBe(written('src/lib/features.ts', /^\s*sitePauses:\s*(true|false),/gm))
  })

  it('the constant says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const PAUSES_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('sitePauses')
    expect(comment).toContain('test/unit/control-room-switch.test.ts')
  })
})

describe('JOB_RUNS_ON follows jobRuns', () => {
  it('the two are equal, and both are off', () => {
    expect(JOB_RUNS_ON).toBe(FEATURES.jobRuns)
    expect(JOB_RUNS_ON).toBe(false)
  })

  it('each file writes the same value, once', () => {
    expect(written(FILE, /^export const JOB_RUNS_ON = (true|false)$/gm)).toBe(written('src/lib/features.ts', /^\s*jobRuns:\s*(true|false),/gm))
  })

  it('the constant says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const JOB_RUNS_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('jobRuns')
    expect(comment).toContain('test/unit/control-room-switch.test.ts')
  })

  it('no job that sends group email on a timer can be run by hand', () => {
    const list = read('functions/utils/admin/jobRunsList.ts')
    expect(list).not.toMatch(/newsletter|campaign|group_email|LATER_JOB|round_alert/i)
  })
})

describe('SCHEDULED_CHANGES_ON follows scheduledChanges', () => {
  it('the two are equal, and both are off', () => {
    expect(SCHEDULED_CHANGES_ON).toBe(FEATURES.scheduledChanges)
    expect(SCHEDULED_CHANGES_ON).toBe(false)
  })

  it('each file writes the same value, once', () => {
    expect(written(FILE, /^export const SCHEDULED_CHANGES_ON = (true|false)$/gm)).toBe(written('src/lib/features.ts', /^\s*scheduledChanges:\s*(true|false),/gm))
  })

  it('the constant says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const SCHEDULED_CHANGES_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('scheduledChanges')
    expect(comment).toContain('test/unit/control-room-switch.test.ts')
  })
})

describe('WELLNESS_VIEW_ON follows wellnessView', () => {
  it('the two are equal, and both are off', () => {
    expect(WELLNESS_VIEW_ON).toBe(FEATURES.wellnessView)
    expect(WELLNESS_VIEW_ON).toBe(false)
  })

  it('each file writes the same value, once', () => {
    expect(written(FILE, /^export const WELLNESS_VIEW_ON = (true|false)$/gm)).toBe(written('src/lib/features.ts', /^\s*wellnessView:\s*(true|false),/gm))
  })

  it('the constant says what it turns on and names its switch and this file', () => {
    const text = read(FILE)
    const at = text.indexOf('export const WELLNESS_VIEW_ON =')
    const comment = text.slice(text.lastIndexOf('/**', at), at)
    expect(comment).toMatch(/^\/\*\*\n \* Set: /)
    expect(comment).toContain('wellnessView')
    expect(comment).toContain('test/unit/control-room-switch.test.ts')
  })
})

describe('every card checkout asks whether payments are paused before it starts one', () => {
  it.each([
    'functions/api/membership/checkout.ts',
    'functions/api/donations/checkout.ts',
    'functions/api/registrations.ts',
    'functions/api/registrations/[id]/pay.ts',
    'functions/api/registrations/batch.ts',
    'functions/api/registrations/household.ts',
  ])('%s', (file) => {
    const text = read(file)
    const asked = text.indexOf("pauseRefusal(context.env.DB, 'paymentsPaused')")
    const started = text.indexOf('await createCheckoutSession(')
    expect(asked).toBeGreaterThan(0)
    expect(started).toBeGreaterThan(asked)
    expect(text.slice(asked, started)).toContain('if (paused) return paused')
    // Nothing is marked or written before the question: the first write of each of these files comes after it.
    const marked = text.indexOf('await markCheckoutStarted(')
    if (marked > 0) expect(marked).toBeGreaterThan(asked)
  })

  it('no other file starts a card checkout', () => {
    expect(STARTERS).toEqual(['functions/api/donations/checkout.ts', 'functions/api/membership/checkout.ts', 'functions/api/registrations.ts', 'functions/api/registrations/[id]/pay.ts', 'functions/api/registrations/batch.ts', 'functions/api/registrations/household.ts'])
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
