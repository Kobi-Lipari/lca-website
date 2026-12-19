import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/styles/themes/scholastic.css', 'utf8')
const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1] ?? '')
const baloo = faces.filter((f) => f.includes("'Baloo 2 Fallback'"))

describe('scholastic heading fallback faces', () => {
  it('has a regular face and a bold face, so bold headings do not use a regular face with a faked weight', () => {
    expect(baloo).toHaveLength(2)
    expect(baloo.some((f) => /font-weight:\s*600 800/.test(f) && /local\('Arial Bold'\)/.test(f))).toBe(true)
    expect(baloo.some((f) => !/font-weight/.test(f) && /local\('Arial'\)/.test(f))).toBe(true)
  })

  it('keeps each face close to the width of the web face, so a heading does not wrap differently once the web face arrives', () => {
    for (const face of baloo) {
      const size = Number(/size-adjust:\s*([\d.]+)%/.exec(face)?.[1])
      expect(size).toBeGreaterThan(90)
      expect(size).toBeLessThan(105)
      expect(face).toMatch(/line-gap-override:\s*0%/)
    }
  })
})
