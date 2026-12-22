// test/unit/calm-surfaces.test.tsx
//
// Calmer surfaces (look and feel review change 3): off in the code, the attribute on <html> written only with the switch
// and the new look both on, every rule of src/styles/calmSurfaces.css under that attribute, and the colours it draws
// holding their contrast: words on the gray page, panels a step lighter than the page in dark mode, and the edges of
// fields and controls at 3:1 in both modes.
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'
import { applyCalmSurfaces } from '@/lib/calmSurfaces'
import { contrast, indexCssRules, parseRules, read, rootTokens, stripComments } from './helpers/cssTokens'

const css = read('src/styles/calmSurfaces.css')
const rules = parseRules(css)
/** A selector list split at its top-level commas only (a comma inside :is(), :where() or :not() stays). */
function topLevelList(selector: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]
    if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === ',' && depth === 0) {
      out.push(selector.slice(start, i).trim())
      start = i + 1
    }
  }
  out.push(selector.slice(start).trim())
  return out
}

const ROOT_SELECTOR = ':root[data-look="new"][data-calm-surfaces]'

/** The value of one property in the one rule whose selector list is exactly `selector`. */
const decl = (selector: string, property: string) => {
  const found = rules.filter((r) => r.selectors.length === 1 && r.selectors[0] === selector)
  expect(found, selector).toHaveLength(1)
  return found[0].decls.get(property)!
}

const light = rootTokens(indexCssRules(), { look: true, dark: false })
const dark = rootTokens(indexCssRules(), { look: true, dark: true })
const page = decl(ROOT_SELECTOR, '--calm-page')
const darkPage = decl(`${ROOT_SELECTOR}.dark`, '--calm-page')
const darkLine = decl(`${ROOT_SELECTOR}.dark`, '--hairline')
const controlLine = decl(`${ROOT_SELECTOR}.dark`, '--calm-control-line')
const darkBadge = decl(`${ROOT_SELECTOR}.dark`, '--logo-badge')

describe('the calmSurfaces switch', () => {
  it('is declared on and is on', () => {
    expect(DECLARED_SWITCHES.calmSurfaces).toBe(true)
    expect(FEATURES.calmSurfaces).toBe(true)
  })

  it('writes data-calm-surfaces only with the switch and the new look both on, and takes it off again', () => {
    const root = document.createElement('html')
    applyCalmSurfaces(root, { calmSurfaces: false, newLook: true })
    expect(root.hasAttribute('data-calm-surfaces')).toBe(false)
    applyCalmSurfaces(root, { calmSurfaces: true, newLook: false })
    expect(root.hasAttribute('data-calm-surfaces')).toBe(false)
    applyCalmSurfaces(root, { calmSurfaces: true, newLook: true })
    expect(root.hasAttribute('data-calm-surfaces')).toBe(true)
    applyCalmSurfaces(root, { calmSurfaces: false, newLook: true })
    expect(root.hasAttribute('data-calm-surfaces')).toBe(false)
  })

  it('is written from src/main.tsx before the app is drawn, and its stylesheet is imported from index.css', () => {
    const main = read('src/main.tsx')
    expect(main).toContain("import { applyCalmSurfaces } from '@/lib/calmSurfaces'")
    expect(main.indexOf('applyCalmSurfaces(document.documentElement, FEATURES)')).toBeGreaterThan(-1)
    expect(main.indexOf('applyCalmSurfaces(document.documentElement, FEATURES)')).toBeLessThan(main.indexOf('createRoot('))
    expect(read('src/index.css')).toContain('@import "./styles/calmSurfaces.css";')
  })
})

describe('src/styles/calmSurfaces.css', () => {
  it('has every rule under the attribute and the new look, on screens only, so the switch off or a printed page changes nothing', () => {
    // One block for the whole file: @media screen, with the panels' rules in the utilities layer inside it.
    const text = stripComments(css).trim()
    expect(text.startsWith('@media screen {')).toBe(true)
    expect(text.indexOf('@media', 1)).toBe(-1)
    expect(rules.length).toBeGreaterThan(0)
    for (const rule of rules) {
      expect(['@media screen', '@layer utilities'], rule.selector.slice(0, 80)).toContain(rule.within)
      for (const selector of topLevelList(rule.selector)) {
        const plain = selector.replace(/^:where\(([^()]*)\)\s/, '$1 ')
        expect(plain.startsWith(ROOT_SELECTOR), selector.slice(0, 80)).toBe(true)
      }
    }
  })

  it('never changes the field line, the focus ring or any status colour', () => {
    const text = stripComments(css)
    for (const token of ['--field', '--input', '--focus', '--ring', '--status-', '--ok', '--bad', '--gold']) expect(text, token).not.toContain(`${token}:`)
  })

  it('keeps every word colour at 4.5:1 on the gray page of the light look', () => {
    for (const token of ['--ink', '--ink-muted', '--gold-ink', '--ok', '--bad', '--facebook-link', '--status-soon', '--status-closed']) {
      expect(contrast(light.get(token)!, page), `${token} ${light.get(token)} on ${page}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps a field\'s edge at 3:1 on the gray page and on a panel, in both modes', () => {
    expect(contrast(light.get('--field')!, page)).toBeGreaterThanOrEqual(3)
    expect(contrast(light.get('--field')!, light.get('--surface')!)).toBeGreaterThanOrEqual(3)
    for (const ground of [darkPage, dark.get('--surface')!, dark.get('--surface-2')!, dark.get('--raised')!]) {
      expect(contrast(dark.get('--field')!, ground), ground).toBeGreaterThanOrEqual(3)
      expect(contrast(controlLine, ground), ground).toBeGreaterThanOrEqual(3)
    }
  })

  it('draws the dark page darker than the panel, and the panel\'s words at 4.5:1 on both', () => {
    const surface = dark.get('--surface')!
    expect(contrast(surface, darkPage)).toBeGreaterThan(1.1)
    for (const token of ['--ink', '--ink-muted', '--gold-ink', '--ok', '--bad', '--facebook-link']) {
      expect(contrast(dark.get(token)!, darkPage), token).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('draws the dark lines that split rows faint, under the 3:1 of the controls\' line', () => {
    expect(contrast(darkLine, dark.get('--surface')!)).toBeLessThan(2)
    expect(contrast(darkLine, dark.get('--surface')!)).toBeGreaterThan(1.2)
    expect(decl(`${ROOT_SELECTOR}.dark`, '--border-width')).toBe('1px')
  })

  it('paints the Tournaments list\'s sticky month and week headings the ground\'s colour, not a white strip', () => {
    expect(decl(`${ROOT_SELECTOR} [data-slot="list-group-heading"]`, 'background-color')).toBe('var(--calm-page)')
    expect(read('src/areas/events/components/discovery/ListView.tsx')).toContain('data-slot="list-group-heading" className="sticky')
  })

  it('puts a club logo on the raised navy in dark mode, not white', () => {
    expect(darkBadge).toBe(dark.get('--raised'))
  })

  it('gives fields, buttons, chips, tabs and the closed status dot their own 2 pixel line in dark mode', () => {
    const control = rules.find((r) => r.selectors.some((s) => s.includes('[data-slot="filter-chip"]')) && r.decls.has('--border'))!
    expect(control.decls.get('--border')).toBe('var(--calm-control-line)')
    expect(control.decls.get('--border-width')).toBe('2px')
    for (const part of ['button', 'input', 'select', 'textarea', '[role="checkbox"]', '[role="switch"]', '[role="tab"]', '[data-slot="status-dot"]']) {
      expect(control.selector, part).toContain(part)
    }
  })

  it('leaves the navy bands, the live pages, the Scholastic look and floating menus alone', () => {
    const panels = rules.filter((r) => r.decls.has('border-color') || r.decls.get('background-color')?.startsWith('var(--surface'))
    expect(panels).toHaveLength(3)
    for (const rule of panels) {
      for (const part of ['.bg-brand-navy *', '[data-theme="live"] *', '[data-theme="scholastic"] *', '[class~="bg-popover"]', 'input', 'button']) {
        expect(rule.selector, part).toContain(part)
      }
      expect(rule.within).toBe('@layer utilities')
    }
  })
})
