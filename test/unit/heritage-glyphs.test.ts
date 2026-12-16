// The heritage pages have the glyphs the plain-language rules need, in the
// site's own face (decision 119).
// First written for WS01 step 30, when the look had faces of its own.
//
// Since decision 119 the heritage look names no face of its own: its face
// tokens are the site's own sans, so About and the governance pages are set
// in the face every other page uses, Geist, from the files src/index.css
// imports. A half is written ½, never .5, a span of figures takes an en dash,
// a negative figure the minus sign, and a figure keeps to its unit with a
// no-break space; each must come from the face itself. This reads the real
// latin files, roman and italic: each draws ½ (U+00BD), the en dash, the
// minus sign, the ten digits and the no-break space, and neither draws the
// white or the black circle (U+25CB, U+25CF), so a result cell keeps drawing
// its colour marks as shapes. It also finds that the heritage sheet still
// declares no face, so nothing comes between a heritage page and the site's
// face.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseRules, read, ROOT } from './helpers/cssTokens'
import { declaredFaces } from './helpers/heritageFaces'
import { cmapHas, woff2Table } from './helpers/woff2'

const SHEET = 'src/styles/themes/heritage.css'
const GUARD = ':root[data-look="new"] [data-theme="heritage"]'
/** The site's own face's package, as src/index.css imports it, and its latin files. */
const PACKAGE = '@fontsource-variable/geist'
const FILES = ['normal', 'italic'].map((style) => `node_modules/${PACKAGE}/files/geist-latin-wght-${style}.woff2`)
const font = (file: string) => readFileSync(join(ROOT, file))

const NEEDED: Array<[string, number]> = [
  ['½ (U+00BD)', 0x00bd],
  ['the en dash (U+2013)', 0x2013],
  ['the minus sign (U+2212)', 0x2212],
  ['the no-break space (U+00A0)', 0x00a0],
  ...[...'0123456789'].map((digit): [string, number] => [`the digit ${digit}`, digit.charCodeAt(0)]),
]
const MARKS: Array<[string, number]> = [
  ['white circle (U+25CB)', 0x25cb],
  ['black circle (U+25CF)', 0x25cf],
]

describe('the face a heritage page is set in', () => {
  it('is the site\'s own: the heritage sheet declares no face, and its face tokens are the site\'s sans', () => {
    expect(declaredFaces(read(SHEET), SHEET)).toEqual([])
    const scope = parseRules(read(SHEET)).find((rule) => rule.selector === GUARD)!
    expect(scope.decls.get('--font-display')).toBe('var(--font-sans)')
    expect(scope.decls.get('--font-text')).toBe('var(--font-sans)')
    expect(read('src/index.css')).toContain(`@import "${PACKAGE}";`)
    expect(read('src/index.css')).toMatch(/--font-sans:\s*'Geist Variable'/)
  })

  it.each(FILES.map((file) => [file] as const))('%s draws ½, the en dash, the minus sign, the digits and the no-break space', (file) => {
    const cmap = woff2Table(font(file), 'cmap')
    for (const [name, codePoint] of NEEDED) expect(cmapHas(cmap, codePoint), name).toBe(true)
  })

  it.each(FILES.map((file) => [file] as const))('%s draws neither colour mark', (file) => {
    const cmap = woff2Table(font(file), 'cmap')
    for (const [name, codePoint] of MARKS) expect(cmapHas(cmap, codePoint), name).toBe(false)
  })

  it('reads the character map correctly: a character the files lack is reported missing', () => {
    for (const file of FILES) expect(cmapHas(woff2Table(font(file), 'cmap'), 0x4e2d), file).toBe(false) // a CJK ideograph
  })
})
