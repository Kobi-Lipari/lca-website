// @vitest-environment jsdom
//
// scopeFacesPending, which holds a look's page until its font faces have
// loaded (ScopeStylesheetReady's faces prop; the Scholastic page's Baloo 2 and
// Nunito): one promise per look, asked for exactly the faces given, settled
// when they have loaded or could not be, or after HOLD_AT_MOST_MS, and null
// once settled.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetFaceWaits, HOLD_AT_MOST_MS, scopeFacesPending } from '@/lib/scopeStylesheets'
import { SCOPE_FACES } from '@/lib/themeScopes'

const FACES = ['700 1em "Baloo 2 Variable"', '400 1em "Nunito Variable"']

beforeEach(() => forgetFaceWaits())
afterEach(() => vi.useRealTimers())

function fonts(load: (face: string) => Promise<unknown>) {
  const spy = vi.fn(load)
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: spy } })
  return spy
}

/** Lets the microtasks settle. */
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }

describe('scopeFacesPending', () => {
  it('asks for the faces given and holds until they have loaded, then gives nothing', async () => {
    const done: (() => void)[] = []
    const spy = fonts(() => new Promise((resolve) => { done.push(() => resolve([])) }))
    const held = scopeFacesPending('scholastic', FACES)
    expect(held).not.toBeNull()
    expect(spy.mock.calls.map((c) => c[0])).toEqual(FACES)
    let settled = false
    void held!.then(() => { settled = true })
    await settle()
    expect(settled).toBe(false)
    done.forEach((f) => f())
    await settle()
    expect(settled).toBe(true)
    expect(scopeFacesPending('scholastic', FACES)).toBeNull()
  })

  it('is one promise for every render of a look, and asks once', () => {
    const spy = fonts(() => new Promise(() => {}))
    expect(scopeFacesPending('scholastic', FACES)).toBe(scopeFacesPending('scholastic', FACES))
    expect(spy).toHaveBeenCalledTimes(FACES.length)
  })

  it('settles when a face cannot be loaded', async () => {
    fonts(() => Promise.reject(new Error('no file')))
    const held = scopeFacesPending('scholastic', FACES)
    await held
    expect(scopeFacesPending('scholastic', FACES)).toBeNull()
  })

  it('settles once the limit has passed with the faces still on their way', async () => {
    vi.useFakeTimers()
    fonts(() => new Promise(() => {}))
    const held = scopeFacesPending('scholastic', FACES)!
    let settled = false
    void held.then(() => { settled = true })
    await vi.advanceTimersByTimeAsync(HOLD_AT_MOST_MS - 1)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBe(true)
    expect(scopeFacesPending('scholastic', FACES)).toBeNull()
  })

  it('gives nothing where the browser has no font loading', () => {
    Object.defineProperty(document, 'fonts', { configurable: true, value: undefined })
    expect(scopeFacesPending('scholastic', FACES)).toBeNull()
  })
})

describe('where the page holds on them', () => {
  const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8')

  it('gives the scholastic look the three faces its type uses, and no other look any', () => {
    expect(SCOPE_FACES).toEqual({ scholastic: ['700 1em "Baloo 2 Variable"', '400 1em "Nunito Variable"', '700 1em "Nunito Variable"'] })
  })

  it('has the page and the scholastic fixture hold for them through ScopeStylesheetReady, whose faces default to the look\'s own', () => {
    expect(read('src/pages/ScholasticPage.tsx')).toContain('<ScopeStylesheetReady scope="scholastic" />')
    expect(read('src/pages/fixtures/ScopeFixturePage.tsx')).toContain(`{name === 'scholastic' && <ScopeStylesheetReady scope="scholastic" />}`)
    const scope = read('src/components/ThemeScope.tsx')
    expect(scope).toMatch(/faces = SCOPE_FACES\[scope\]/)
    expect(scope).toMatch(/scopeFacesPending\(scope, faces\)/)
  })
})
