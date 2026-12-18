// The browser builds that show the association's own posts (orgNews): the a11y-on, News and seal builds run from a copy of
// functions/ with ORG_NEWS_ON set (test/a11y/global-setup.ts, makeOrgNewsServers) and hold orgNews on; the a11y-off build
// holds it off, on the tree's functions/, where test/a11y/association-posts-off.spec.ts reads the site as it ships.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  A11Y_ALL_VARIANTS, A11Y_NEWS_VARIANT, A11Y_PERSIST, A11Y_SEAL_VARIANT, A11Y_VARIANTS, ORG_NEWS_FILE, ORG_NEWS_LINE, orgNewsVariants, setOrgNewsLine,
} from '../a11y/global-setup'

const ROOT = join(__dirname, '..', '..')
const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!
const off = A11Y_VARIANTS.find((v) => v.name === 'a11y-off')!

describe('the builds that show the association\'s posts', () => {
  it('are the a11y-on, seal and News builds, each with a copy of functions/ of its own', () => {
    expect(orgNewsVariants().map((v) => v.name).sort()).toEqual(['a11y-news', 'a11y-on', 'a11y-seal'])
    const folders = orgNewsVariants().map((v) => v.serveFrom)
    expect(new Set(folders).size).toBe(3)
    for (const folder of folders) expect(folder!.startsWith(`${A11Y_PERSIST}/org-news-`)).toBe(true)
    expect(A11Y_NEWS_VARIANT.serveFrom).toBe(`${A11Y_PERSIST}/org-news-news-server`)
    expect(A11Y_SEAL_VARIANT.serveFrom).toBe(`${A11Y_PERSIST}/org-news-seal-server`)
  })

  it('hold orgNews on in the build, and a11y-off holds it off and runs from the tree\'s functions/', () => {
    for (const v of orgNewsVariants()) expect(v.flags.split(','), v.name).toContain('orgNews')
    expect(on.flags.split(',')).toContain('orgNews')
    expect(off.flags.split(',')).not.toContain('orgNews')
    expect(off.serveFrom).toBeUndefined()
  })

  it('are the only builds with a copy of functions/ beside the clubs build', () => {
    const copies = A11Y_ALL_VARIANTS.filter((v) => v.serveFrom !== undefined).map((v) => v.name).sort()
    expect(copies).toEqual(['a11y-clubs', 'a11y-news', 'a11y-on', 'a11y-seal'])
  })
})

describe('the copy of orgNews.ts', () => {
  const tree = readFileSync(join(ROOT, 'functions', ORG_NEWS_FILE), 'utf8')

  it('sets the one ORG_NEWS_ON line and changes nothing else', () => {
    const copy = setOrgNewsLine(tree)
    const before = tree.split('\n')
    const after = copy.split('\n')
    expect(after).toHaveLength(before.length)
    const changed = before.flatMap((line, i) => (line !== after[i] ? [i] : []))
    expect(changed).toHaveLength(1)
    expect(before[changed[0]]).toBe(ORG_NEWS_LINE.tree)
    expect(after[changed[0]]).toBe(ORG_NEWS_LINE.copy)
  })

  it('stops unless the line is there once, unset', () => {
    expect(() => setOrgNewsLine('export const OTHER = 1\n')).toThrow(/not once/)
    expect(() => setOrgNewsLine(`${tree}\n${ORG_NEWS_LINE.tree}\n`)).toThrow(/not once/)
    expect(() => setOrgNewsLine(`${ORG_NEWS_LINE.copy}\n`)).toThrow(/not once/)
  })
})
