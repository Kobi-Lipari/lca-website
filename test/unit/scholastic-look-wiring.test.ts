// The Bright Scholastic look's wiring: /scholastic takes the look only when
// asked to, no other address does, the faces come from the two pinned
// packages inside one lazy file, and the page puts the scope on only with the
// two existing switches.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { routeScope } from '@/lib/themeScopes'

const root = join(__dirname, '../..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')

describe('routeScope and /scholastic', () => {
  it('is base by default and scholastic when the look is on', () => {
    expect(routeScope('/scholastic')).toBe('base')
    expect(routeScope('/scholastic', { scholastic: true })).toBe('scholastic')
    expect(routeScope('/Scholastic/', { scholastic: true })).toBe('scholastic')
  })

  it('never gives the look to registration, checkout, events, pairings, standings or the working pages', () => {
    for (const path of ['/tournaments', '/tournaments/fx-t-open', '/tournaments/fx-t-open/pairings', '/tournaments/fx-t-open/standings', '/register/fx', '/checkout', '/scholastic/other', '/admin/scholastic', '/dashboard']) {
      expect(routeScope(path, { scholastic: true }), path).toBe('base')
    }
  })
})

describe('the faces', () => {
  it('are pinned exactly and loaded by the scholastic file only', () => {
    const pkg = JSON.parse(read('package.json')).dependencies as Record<string, string>
    expect(pkg['@fontsource-variable/baloo-2']).toMatch(/^\d+\.\d+\.\d+$/)
    expect(pkg['@fontsource-variable/nunito']).toMatch(/^\d+\.\d+\.\d+$/)
    const css = read('src/styles/themes/scholastic.css')
    expect(css).toContain('Baloo 2 Variable')
    expect(css).toContain('Nunito Variable')
    expect(css).toMatch(/data-theme="scholastic"/)
    expect(read('src/lib/scopeStylesheets.ts')).toMatch(/scholastic:\s*\(\)\s*=>\s*import\('@\/styles\/themes\/scholastic\.css'\)/)
    for (const f of ['src/index.css', 'src/main.tsx', 'src/App.tsx']) expect(read(f), f).not.toMatch(/baloo-2|nunito/i)
  })
})

describe('the page', () => {
  it('uses newScholastic, themeScholastic and newLook, and adds no switch', () => {
    const page = read('src/pages/ScholasticPage.tsx')
    expect(page).toMatch(/FEATURES\.newScholastic/)
    expect(page).toMatch(/FEATURES\.themeScholastic && FEATURES\.newLook/)
    expect(page).toMatch(/<ThemeScope scope="scholastic"/)
    expect(page).toMatch(/<ScopeStylesheetReady scope="scholastic"/)
  })
})
