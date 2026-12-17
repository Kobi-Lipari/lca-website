// Dark mode, option A "navy continuity" (decision 124): every key pair reaches
// its floor, the table REDESIGN_STATUS.md records is the one
// scripts/darkContrast.ts prints from the tokens, the light look keeps the
// colours it had, the maps read their colours from tokens and the lines
// follow the line width token.
import { describe, expect, it } from 'vitest'
import { rows, table } from '../../scripts/darkContrast'
import { indexCssRules, read, rootTokens } from './helpers/cssTokens'

const rules = indexCssRules()
const light = rootTokens(rules, { look: true, dark: false })
const dark = rootTokens(rules, { look: true, dark: true })

describe('the dark look\'s contrast table (decision 124)', () => {
  it('holds every pair to its floor: body 7:1, muted 4.5:1, navy bands 7:1, lines, status borders and the ring 3:1', () => {
    const failing = rows().filter((r) => r.ratio < r.floor).map((r) => `${r.group}: ${r.pair}: ${r.ratio.toFixed(2)}:1 under ${r.floor}:1`)
    expect(failing).toEqual([])
  })

  it('names the pairs the brief asks for, on the page, the card and the raised surface and on every navy band', () => {
    const pairs = rows().map((r) => `${r.group} ${r.pair}`)
    for (const surface of ['page', 'card', 'raised']) {
      expect(pairs).toContain(`Body text text on ${surface}`)
      expect(pairs).toContain(`Muted text muted text on ${surface}`)
    }
    expect(pairs).toContain('Navy bands white on navy (header, heroes, footer)')
    expect(pairs).toContain('Gold button navy words on the brand gold fill')
    expect(rows().filter((r) => r.group === 'Map').length).toBeGreaterThanOrEqual(10)
  })

  it('has the status borders, each of the four tones on the page, the card, the muted panel, the raised surface and its own tint, at 3:1', () => {
    const borders = rows().filter((r) => r.group === 'Status borders')
    expect(borders).toHaveLength(20)
    for (const r of borders) expect(r.floor, r.pair).toBe(3)
    for (const tone of ['open and success', 'soon and warning', 'full, waitlist and error', 'partner and info']) {
      for (const on of ['page', 'card', 'muted panel', 'raised', 'its own tint']) expect(borders.map((r) => r.pair), `${tone} on ${on}`).toContain(`${tone}: border on ${on}`)
    }
  })

  it('draws a status box\'s dark border from the status line tokens, in the dark utilities block, with no colour of its own', () => {
    const css = read('src/index.css')
    const at = css.indexOf('Dark mode: lines and white-on-navy words (decision 124)')
    const block = css.slice(at, css.indexOf('Focus, new look only', at))
    for (const n of ['open', 'soon', 'full', 'partner']) {
      expect(dark.get(`--status-${n}-line`), n).toMatch(/^#[0-9a-f]{6}$/)
      expect(light.get(`--status-${n}-line`), n).toBeUndefined()
      expect(block, n).toContain(`var(--status-${n}-line)`)
    }
    for (const cls of ['border-ok-200', 'border-warn-300', 'border-info-200', 'border-bad-200', 'border-destructive\\/30']) expect(block, cls).toContain(`.${cls}`)
  })

  it('is the table recorded under decision 124 in REDESIGN_STATUS.md', () => {
    const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')
    const start = status.indexOf('<!-- dark-contrast-table:start -->')
    const end = status.indexOf('<!-- dark-contrast-table:end -->')
    expect(start).toBeGreaterThan(0)
    expect(end).toBeGreaterThan(start)
    const recorded = status.slice(start + '<!-- dark-contrast-table:start -->'.length, end).trim()
    expect(recorded).toBe(table())
  })
})

describe('the palette of option A', () => {
  it('has the owner\'s page, card, raised, text, muted and gold, and leaves the header and heroes brand navy', () => {
    expect([dark.get('--ground'), dark.get('--surface'), dark.get('--raised'), dark.get('--ink'), dark.get('--ink-muted'), dark.get('--gold-ink')]).toEqual([
      '#131c31', '#1a2540', '#243253', '#e4e8f1', '#a6b1c8', '#d8bf6a',
    ])
    // The brand navy and the brand gold are no look's to restyle.
    expect(read('src/index.css')).toContain('--color-brand-navy: #1a2744;')
    expect(dark.get('--gold')).toBe('#c8a94a')
  })

  it('draws lines at the line width token, 1px in the light look and 2px in dark mode, in colours that read 3:1', () => {
    expect([light.get('--border-width'), dark.get('--border-width')]).toEqual(['1px', '2px'])
    const css = read('src/index.css')
    expect(css).toMatch(/\.border:where\(:not\(\[class\*="border-0"\]/)
    for (const side of ['t', 'b', 'l', 'r', 'x', 'y']) expect(css, `border-${side}`).toContain(`.border-${side}:where(`)
    expect(css).toContain('.divide-y > :where(:not(:last-child))')
    // A zero stays a zero: every width rule leaves out an element with a width class of its own.
    expect(css).toContain('[class*="border-y-0"]')
    expect(css).toContain('[class*="border-l-4"]')
    for (const name of ['--hairline', '--field', '--line-on-navy', '--gold-line']) expect(dark.get(name), name).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('writes the dark width and lines in the utilities layer for a dark screen alone, so light mode and the printed page keep Tailwind\'s own', () => {
    const css = read('src/index.css')
    const at = css.indexOf('Dark mode: lines and white-on-navy words (decision 124)')
    expect(at).toBeGreaterThan(0)
    const block = css.slice(at, css.indexOf('Focus, new look only', at))
    expect(block).toContain('@media screen {\n    @layer utilities {')
    // Every selector in the block starts with the dark root at zero specificity, so only a dark screen is touched.
    const heads = block.split('\n').filter((l) => /^ {8}\S/.test(l) && !l.startsWith('        }'))
    expect(heads.length).toBeGreaterThan(20)
    for (const line of heads) expect(line.startsWith('        :where(:root[data-look="new"].dark)'), line).toBe(true)
    for (const opacity of [10, 15, 20, 25]) expect(block).toContain(`.border-white\\/${opacity}`)
    for (const opacity of [30, 40, 45, 50, 55, 60, 65]) expect(block).toContain(`.text-white\\/${opacity}`)
  })
})

describe('the maps\' twelve colours are tokens (decision 124)', () => {
  const NAMES = ['water', 'water-edge', 'abroad', 'land', 'state', 'state-edge', 'parish', 'state-line', 'state-name', 'town-dot', 'town-name', 'halo']

  it('gives the light look the colours the maps drew from the code, so the light look draws as it did', () => {
    expect(NAMES.map((n) => light.get(`--map-${n}`))).toEqual([
      '#d4e0eb', '#97afc5', '#e3dfd4', '#ece8de', '#fbfaf6', '#1a2744', '#d9d1bf', '#9d9586', '#5f5b53', '#1a2744', '#2b3549', '#fbfaf6',
    ])
  })

  it('gives dark mode its own set of the same twelve', () => {
    for (const n of NAMES) {
      expect(dark.get(`--map-${n}`), n).toMatch(/^#[0-9a-f]{6}$/)
      expect(dark.get(`--map-${n}`), n).not.toBe(light.get(`--map-${n}`))
    }
  })

  it('has the map read the variables and spell no colour of its own', () => {
    for (const file of ['src/components/map/useMapSurface.ts', 'src/components/map/MapSurface.tsx']) {
      expect(read(file).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    }
    const colors = read('src/components/map/useMapSurface.ts')
    for (const n of NAMES) expect(colors).toContain(`var(--map-${n})`)
  })
})
