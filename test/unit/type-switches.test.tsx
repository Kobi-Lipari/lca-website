// test/unit/type-switches.test.ts
//
// The two type switches (work list entries W27 and W28): off in the code, and each writes its one attribute on <html> only
// when it is on. The stylesheets read those attributes and nothing else, so with a switch off no rule of its file matches.
// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'
import { applyTypeSwitches, isStaffPath } from '@/lib/typeSwitches'

const read = (path: string) => readFileSync(join(__dirname, '..', '..', path), 'utf8')

describe('type switches', () => {
  it('serifTitles and largerText are declared off and are off', () => {
    for (const key of ['serifTitles', 'largerText'] as const) {
      expect(DECLARED_SWITCHES[key]).toBe(false)
      expect(FEATURES[key]).toBe(false)
    }
  })

  it('writes no attribute with both switches off', () => {
    const root = document.createElement('html')
    applyTypeSwitches(root, { serifTitles: false, largerText: false }, '/about')
    expect(root.hasAttribute('data-serif-titles')).toBe(false)
    expect(root.hasAttribute('data-larger-text')).toBe(false)
  })

  it('writes each attribute for its own switch', () => {
    const serif = document.createElement('html')
    applyTypeSwitches(serif, { serifTitles: true, largerText: false }, '/about')
    expect(serif.hasAttribute('data-serif-titles')).toBe(true)
    expect(serif.hasAttribute('data-larger-text')).toBe(false)
    const larger = document.createElement('html')
    applyTypeSwitches(larger, { serifTitles: false, largerText: true }, '/about')
    expect(larger.hasAttribute('data-serif-titles')).toBe(false)
    expect(larger.hasAttribute('data-larger-text')).toBe(true)
  })

  it('leaves the staff pages in their own type, and puts the serif back when a visitor leaves them', () => {
    for (const path of ['/admin', '/admin/newsletter', '/workspace', '/workspace/region/clubs/3', '/manage/club']) expect(isStaffPath(path), path).toBe(true)
    for (const path of ['/', '/about', '/administrators', '/managers', '/tournaments/12', '/dashboard']) expect(isStaffPath(path), path).toBe(false)
    const root = document.createElement('html')
    applyTypeSwitches(root, { serifTitles: true, largerText: true }, '/admin')
    expect(root.hasAttribute('data-serif-titles')).toBe(false)
    expect(root.hasAttribute('data-larger-text')).toBe(true)
    applyTypeSwitches(root, { serifTitles: true, largerText: true }, '/clubs')
    expect(root.hasAttribute('data-serif-titles')).toBe(true)
  })

  it('has every rule of both stylesheets under its own attribute, so a switch off changes nothing', () => {
    const serif = read('src/styles/serifTitles.css').replace(/\/\*[\s\S]*?\*\//g, '')
    const larger = read('src/styles/largerText.css').replace(/\/\*[\s\S]*?\*\//g, '')
    // Each selector list entry starts with the root attribute; no rule is written without it.
    const rules = (css: string) => [...css.matchAll(/(^|[{}])\s*([^{}@]+)\{/g)].map((m) => m[2].trim()).filter(Boolean)
    expect(rules(serif).length).toBe(7)
    expect(rules(larger).length).toBe(4)
    for (const selector of rules(serif)) expect(selector.startsWith(':root[data-serif-titles] '), selector.slice(0, 60)).toBe(true)
    for (const selector of rules(larger)) expect(selector.startsWith(':root[data-larger-text] '), selector.slice(0, 60)).toBe(true)
    expect(larger).toContain('@media (max-width: 639.98px)')
  })

  it('imports both stylesheets from index.css', () => {
    const css = read('src/index.css')
    expect(css).toContain('@import "./styles/serifTitles.css";')
    expect(css).toContain('@import "./styles/largerText.css";')
  })
})
