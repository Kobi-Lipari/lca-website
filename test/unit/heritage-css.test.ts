// The heritage look's stylesheet, softened (decision 119), read from
// src/styles/themes/heritage.css as a browser would apply it.
// First written for WS01 step 30, when the look had faces of its own.
//
// - The look declares no face of its own: no @font-face, no @import of a
//   font, no registered property. Its two face tokens, --font-display and
//   --font-text, are the site's own sans (var(--font-sans)), and no rule or
//   token in the sheet names a serif, Georgia, or the faces the look once
//   drew (Libre Caslon Display, Source Serif 4).
// - The hooks the pages still carry (data-heritage display, figure, reader,
//   card, table and mat, and the About page's logo frame) restyle nothing:
//   no rule gives a hooked heading, figure, reading column or card its own
//   face, size, weight, line height, measure or radius.
// - The base look's display accent face stays unreachable in a heritage
//   scope: each utility and token src/index.css gives that face is
//   overridden inside the scope, on its descendants and on the scope's own
//   element, by a rule in no cascade layer that names another face.
// - The small capitals class sets capitals at 0.85em with 0.06em to 0.08em
//   of tracking, and nothing asks the browser for small capitals.
// - No rule reaches a control (a button, a field, a chip, a status tag or
//   dot, a date block, a result cell, the fixed-width face or a focus state)
//   or sets an outline, a shadow or the radius token; no rule styles an
//   element by its tag alone; the scope's own element gets no face.
// - Every rule is under :root[data-look="new"] [data-theme="heritage"], in
//   no cascade layer.
// Each check fails on a planted stylesheet, the names put together when the
// test runs, so the serif look cannot come back unnoticed.
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { compile } from 'tailwindcss'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseRules, read, ROOT, stripComments, type CssRule } from './helpers/cssTokens'

const SHEET = 'src/styles/themes/heritage.css'
const GUARD = ':root[data-look="new"] [data-theme="heritage"]'
const CASLON = ['Libre', 'Caslon', 'Display'].join(' ')
const SOURCE_SERIF = ['Source', 'Serif', '4'].join(' ')
const ACCENT = ['Instrument', 'Serif'].join(' ')
/** The site's own sans, as the scope's face tokens name it. */
const SANS = 'var(--font-sans)'
/** What a hook may no longer be given: its own type, size or box. */
const DRESS = /^(font-family|font-size|font-weight|font-variant-numeric|line-height|max-width|border-radius|border-[\w-]*-radius)$/

/** Splits at `sep` where it is outside brackets, parentheses and quotes. */
function splitTop(text: string, sep: (ch: string, at: number) => boolean): string[] {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(' || ch === '[') depth++
    else if (ch === ')' || ch === ']') depth--
    else if (depth === 0 && sep(ch, i)) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map((p) => p.trim()).filter((p) => p !== '')
}

const selectorsOf = (rule: CssRule) => splitTop(rule.selector.replace(/\s+/g, ' '), (ch) => ch === ',')
/** The compound a selector styles: its last, after the final combinator. */
const subjectOf = (selector: string) => splitTop(selector, (ch) => /[\s>+~]/.test(ch)).pop() ?? ''
/** A compound with its :not() groups taken out: what it reaches, not what it leaves out. */
function withoutNot(compound: string): string {
  let out = compound
  for (let at = out.indexOf(':not('); at >= 0; at = out.indexOf(':not(')) {
    let depth = 0
    let end = at + 4
    for (; end < out.length; end++) {
      if (out[end] === '(') depth++
      else if (out[end] === ')' && --depth === 0) break
    }
    out = out.slice(0, at) + out.slice(end + 1)
  }
  return out
}
/** The alternatives a compound stands for: one per item of the :is() it starts with, each with the rest of the compound. */
function branchesOf(compound: string): string[] {
  const is = compound.match(/^:is\(([^()]*)\)(.*)$/)
  return is ? splitTop(is[1], (ch) => ch === ',').map((item) => `${item}${is[2]}`) : [compound]
}

/** The site's controls and formats, which the look never restyles: the names are put together here. */
const CONTROL_TYPES = ['but' + 'ton', 'in' + 'put', 'sel' + 'ect', 'text' + 'area', 'op' + 'tion', 'opt' + 'group']
const CONTROL_SLOTS = ['but' + 'ton', 'filter' + '-chip', 'status' + '-badge', 'status' + '-dot', 'status' + '-mark', 'date' + '-block', 'result' + '-cell', 'result' + '-legend', 'color' + '-mark']
const CONTROL_CLASSES = ['font' + '-mono']
const FOCUS = ['focus', 'focus' + '-visible', 'focus' + '-within']
const RING_PROPS = /^(outline|outline-[\w-]+|box-shadow|--focus|--ring|--radius[\w-]*|--tw-ring[\w-]*)$/


interface Accent {
  /** The utility classes whose compiled rule names the accent face. */
  classes: string[]
  /** The tokens of src/index.css's @theme blocks whose value names it. */
  tokens: string[]
}

function controlIn(compound: string): string | null {
  const reach = withoutNot(compound)
  const bare = reach.replace(/\[[^\]]*\]/g, '[]').replace(/"[^"]*"|'[^']*'/g, '')
  for (const type of CONTROL_TYPES) if (new RegExp(`(^|[\\s,(])${type}(?=$|[\\s,).:\\[#])`).test(bare)) return type
  for (const attr of reach.match(/\[[^\]]*\]/g) ?? []) {
    const m = attr.match(/^\[\s*data-slot\s*[~|^$*]?=\s*(['"]?)([^'"\]]+)\1\s*\]$/)
    if (m && CONTROL_SLOTS.some((slot) => m[2] === slot || m[2].startsWith(`${slot}-`))) return attr
    if (/^\[\s*data-status\b/.test(attr) || /^\[\s*role\s*=\s*['"]?button/.test(attr)) return attr
  }
  for (const cls of CONTROL_CLASSES) if (new RegExp(`\\.${cls}(?![\\w-])`).test(reach)) return `.${cls}`
  for (const pseudo of FOCUS) if (new RegExp(`:${pseudo}(?![\\w-])`).test(reach)) return `:${pseudo}`
  return null
}

/** Every problem with a heritage stylesheet, each tagged with the rule it breaks. */
function problems(css: string, accent: Accent): string[] {
  const out: string[] = []
  const text = stripComments(css)
  const rules = parseRules(css)
  const faces = rules.filter((r) => r.selector === '@font-face')
  const registrations = rules.filter((r) => /^@property\s/.test(r.selector))
  const styleRules = rules.filter((r) => r.selector !== '@font-face' && !registrations.includes(r))
  const scope = styleRules.find((r) => r.selector === GUARD && r.within === '')
  const tokens = new Map(scope?.decls ?? [])
  const resolve = (value: string): string => value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (whole: string, name: string, fallback?: string) => (tokens.has(name) ? resolve(tokens.get(name)!) : fallback ?? whole))

  // Faces: the softened look declares and fetches none, and names no serif.
  for (const face of faces) out.push(`faces: a face is declared (${face.decls.get('font-family') ?? 'no name'})`)
  if (/@import\b/.test(text)) out.push('faces: the sheet imports another stylesheet')
  if (/url\(/.test(text)) out.push('faces: the sheet names a file')
  for (const rule of registrations) out.push(`faces: ${rule.selector} registers a property`)
  for (const token of ['--font-display', '--font-text']) {
    const value = tokens.get(token)
    if (value === undefined) out.push(`faces: the scope does not set ${token}`)
    else if (resolve(value) !== SANS) out.push(`faces: ${token} is ${value}, not the site's own sans`)
  }
  for (const rule of rules) {
    for (const [prop, value] of rule.decls) {
      if (new RegExp(`${CASLON}|${SOURCE_SERIF}|Georgia|(^|[\\s,'"])serif\\b`, 'i').test(value) && !value.includes(ACCENT)) out.push(`faces: ${rule.selector} names a serif in ${prop}`)
    }
  }

  // The hooks restyle nothing: no rule dresses a hooked element or the logo frame.
  for (const rule of styleRules) {
    for (const sel of selectorsOf(rule)) {
      const subject = withoutNot(subjectOf(sel))
      if (!/\[data-heritage|\[data-slot="lca-logo-mat"\]/.test(subject)) continue
      for (const prop of rule.decls.keys()) if (DRESS.test(prop)) out.push(`hooks: ${sel} sets ${prop}`)
    }
  }

  // The guard: every rule under the new look and the heritage scope, in no layer.
  for (const rule of styleRules) {
    if (rule.within !== '') out.push(`guard: ${rule.selector} sits inside ${rule.within}`)
    for (const sel of selectorsOf(rule)) {
      if (!(sel === GUARD || sel.startsWith(`${GUARD} `) || sel.startsWith(`${GUARD}.`) || sel.startsWith(`${GUARD}[`))) out.push(`guard: ${sel} does not wait for the new look`)
    }
  }

  // Controls, tags alone, and the scope's own element.
  for (const rule of styleRules) {
    for (const sel of selectorsOf(rule)) {
      const subject = subjectOf(sel)
      for (const compound of splitTop(sel, (ch) => /[\s>+~]/.test(ch))) {
        const control = controlIn(compound)
        if (control) out.push(`controls: ${sel} reaches ${control}`)
      }
      const own = sel.startsWith(GUARD) && (sel === GUARD || !sel.slice(GUARD.length).startsWith(' '))
      if (!own && branchesOf(withoutNot(subject)).some((branch) => !/[.[]/.test(branch))) {
        out.push(`tags: ${sel} styles an element by its tag alone`)
      }
      for (const [prop, value] of rule.decls) {
        if (RING_PROPS.test(prop)) out.push(`controls: ${sel} sets ${prop}`)
        if (own && !prop.startsWith('--') && !(prop === 'font-family' && value === 'inherit')) out.push(`container: ${sel} sets ${prop} on the scope's own element`)
      }
    }
  }

  // The accent face: overridden for every class and token that gives it, unlayered, and named nowhere here.
  for (const rule of rules) {
    for (const [prop, value] of rule.decls) if (value.includes(ACCENT)) out.push(`accent: ${rule.selector} names it in ${prop}`)
  }
  for (const cls of accent.classes) {
    for (const [where, selector] of [['inside the scope', `${GUARD} .${cls}`], ['on the scope\'s own element', `${GUARD}.${cls}`]] as const) {
      const rule = styleRules.find((r) => r.within === '' && selectorsOf(r).includes(selector))
      const family = rule?.decls.get('font-family')
      if (!rule || !family) out.push(`accent: no rule gives .${cls} another face ${where}`)
      else if (resolve(family).includes(ACCENT)) out.push(`accent: .${cls} keeps the face ${where}`)
    }
  }
  for (const token of accent.tokens) {
    const value = tokens.get(token)
    if (value === undefined) out.push(`accent: the scope does not set ${token}`)
    else if (resolve(value).includes(ACCENT)) out.push(`accent: ${token} still names the face`)
  }

  // Small capitals: capitals at 0.85em with 0.06em to 0.08em of tracking; never the browser's own.
  const caps = styleRules.filter((r) => selectorsOf(r).some((sel) => withoutNot(subjectOf(sel)) === '.small-caps'))
  if (caps.length !== 1) out.push(`caps: ${caps.length} rules for the class`)
  for (const rule of caps) {
    if (rule.decls.get('text-transform') !== 'uppercase') out.push('caps: the class does not set capitals')
    if (rule.decls.get('font-size') !== '0.85em') out.push('caps: the class is not at 0.85em')
    const tracking = parseFloat(rule.decls.get('letter-spacing') ?? '')
    if (!/em$/.test(rule.decls.get('letter-spacing') ?? '') || tracking < 0.06 || tracking > 0.08) out.push('caps: the tracking is not 0.06em to 0.08em')
  }
  for (const rule of rules) {
    for (const [prop, value] of rule.decls) {
      if (/^font-variant(-caps)?$/.test(prop) && /small-caps|petite-caps|unicase|titling-caps/.test(value)) out.push(`caps: ${rule.selector} asks for small capitals in ${prop}`)
      if (prop === 'font-feature-settings' && /smcp|c2sc|pcap|c2pc/.test(value)) out.push(`caps: ${rule.selector} asks for small capitals in ${prop}`)
      if (prop === 'font-variant-caps') out.push(`caps: ${rule.selector} sets font-variant-caps`)
    }
  }
  return out
}

/** The part of index.css Tailwind needs to build the font utilities: the variant and both @theme blocks. */
function themeSource(): string {
  const css = stripComments(read('src/index.css'))
  const variant = css.match(/@custom-variant dark [^;]+;/)?.[0]
  const blocks = [...css.matchAll(/^@theme(?: inline)? \{[\s\S]*?^\}/gm)].map((m) => m[0])
  if (!variant || blocks.length !== 2) throw new Error('index.css should hold one dark variant and two @theme blocks')
  return `${variant}\n${blocks.join('\n')}\n@tailwind utilities;`
}

let accent: Accent
beforeAll(async () => {
  const source = themeSource()
  const compiler = await compile(source, { base: ROOT, loadStylesheet: async () => ({ content: '', base: ROOT, path: '' }) })
  const fontTokens = [...source.matchAll(/(--font-[\w-]+)\s*:\s*([^;]+);/g)]
  const classes = fontTokens.map((m) => m[1].slice(2)).filter((cls) => compiler.build([cls]).includes(ACCENT))
  const tokens = fontTokens.filter((m) => m[2].includes(ACCENT)).map((m) => m[1])
  accent = { classes, tokens }
})

const sheet = read(SHEET)
const of = (css: string, tag: string) => problems(css, accent).filter((p) => p.startsWith(`${tag}:`))

/** Every source file under src, as a path from the repository root. */
function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const full = join(ROOT, dir, name)
    const rel = relative(ROOT, full)
    return statSync(full).isDirectory() ? sourceFiles(rel) : /\.(tsx?|css)$/.test(name) ? [rel] : []
  })
}

describe('the heritage stylesheet as it stands', () => {
  it('finds the accent face where src/index.css gives it: one utility and one token', () => {
    expect(accent.classes).toEqual(['font-accent'])
    expect(accent.tokens).toEqual(['--font-accent'])
  })

  it('breaks none of the rules', () => {
    expect(problems(sheet, accent)).toEqual([])
  })

  it('binds --font-display and --font-text to the site\'s own sans, and --font-accent to the text face', () => {
    const scope = parseRules(sheet).find((r) => r.selector === GUARD)!
    expect(scope.decls.get('--font-display')).toBe(SANS)
    expect(scope.decls.get('--font-text')).toBe(SANS)
    expect(scope.decls.get('--font-accent')).toBe('var(--font-text)')
    expect([...scope.decls.keys()].sort()).toEqual(['--font-accent', '--font-display', '--font-text'])
  })

  it('holds four rules: the scope\'s tokens, the small capitals and the two accent overrides', () => {
    expect(parseRules(sheet).map((r) => r.selector)).toEqual([
      GUARD,
      `${GUARD} .small-caps`,
      `${GUARD} .font-accent`,
      `${GUARD}.font-accent`,
    ])
  })

  it('names the accent face nowhere under src but src/index.css, and the serif faces of before nowhere at all', () => {
    const files = sourceFiles('src')
    const accentNamed = files.filter((f) => new RegExp(`${ACCENT}|${ACCENT.replace(' ', '[_-]')}`, 'i').test(read(f)))
    expect(accentNamed).toEqual(['src/index.css'])
    expect(files.filter((f) => /caslon|source[ -]serif/i.test(read(f)))).toEqual([])
  })
})

describe('each rule fails on a planted stylesheet', () => {
  const rule = (selector: string, body: string) => `\n${selector} { ${body} }\n`
  const without = (css: string, selector: string) => {
    const at = css.indexOf(`${selector} {`)
    if (at < 0) throw new Error(`no rule ${selector}`)
    return css.slice(0, at) + css.slice(css.indexOf('}', at) + 1)
  }
  const accentClass = () => accent.classes[0]

  it('faces: a face declared, a font imported, a property registered, or a serif named', () => {
    expect(of(`@font-face { font-family: '${CASLON}'; src: url("./caslon.woff2") format("woff2"); }\n${sheet}`, 'faces')).toEqual([
      `faces: a face is declared ('${CASLON}')`,
      'faces: the sheet names a file',
      `faces: @font-face names a serif in font-family`,
    ])
    expect(of(`@import "@fontsource/libre-caslon-display/latin-400.css";\n${sheet}`, 'faces')).toContain('faces: the sheet imports another stylesheet')
    expect(of(`${sheet}\n@property --display-size { syntax: "<length>"; inherits: true; initial-value: 36px; }`, 'faces')).toEqual(['faces: @property --display-size registers a property'])
    expect(of(sheet.replace(`--font-text: ${SANS};`, `--font-text: '${SOURCE_SERIF} Variable', Georgia, serif;`), 'faces')).toEqual([
      `faces: --font-text is '${SOURCE_SERIF} Variable', Georgia, serif, not the site's own sans`,
      `faces: ${GUARD} names a serif in --font-text`,
    ])
    expect(of(sheet.replace(`--font-display: ${SANS};`, ''), 'faces')).toEqual(['faces: the scope does not set --font-display'])
  })

  it('hooks: the display heading, a figure, the reader or a card given its own type, size, measure or radius again', () => {
    expect(of(sheet + rule(`${GUARD} :is(h1, h2)[data-heritage~="display"]`, 'font-family: var(--font-display); font-weight: 400; font-size: max(2rem, 2.25rem)'), 'hooks')).toEqual([
      `hooks: ${GUARD} :is(h1, h2)[data-heritage~="display"] sets font-family`,
      `hooks: ${GUARD} :is(h1, h2)[data-heritage~="display"] sets font-weight`,
      `hooks: ${GUARD} :is(h1, h2)[data-heritage~="display"] sets font-size`,
    ])
    expect(of(sheet + rule(`${GUARD} [data-heritage~="figure"]:not(table *)`, 'font-size: 2.25rem'), 'hooks').length).toBe(1)
    expect(of(sheet + rule(`${GUARD} [data-heritage~="reader"]`, 'line-height: 1.6; max-width: 37em'), 'hooks').length).toBe(2)
    expect(of(sheet + rule(`${GUARD} :is([data-heritage~="card"], [data-slot="lca-logo-mat"])`, 'border-radius: 2px'), 'hooks').length).toBe(1)
  })

  it('the accent face: an override taken away, put in a layer or naming the face, or the token left alone', () => {
    expect(of(without(sheet, `${GUARD} .${accentClass()}`), 'accent')).toEqual([`accent: no rule gives .${accentClass()} another face inside the scope`])
    expect(of(without(sheet, `${GUARD}.${accentClass()}`), 'accent')).toEqual([`accent: no rule gives .${accentClass()} another face on the scope's own element`])
    expect(of(sheet.replace(/--font-accent:[^;]+;/, ''), 'accent')).toEqual([`accent: the scope does not set ${accent.tokens[0]}`])
    expect(of(sheet + rule(`${GUARD} .small-caps`, `font-family: '${ACCENT}', serif`), 'accent').length).toBeGreaterThan(0)
    const layered = without(sheet, `${GUARD} .${accentClass()}`) + `@layer utilities {${rule(`${GUARD} .${accentClass()}`, 'font-family: var(--font-text)')}}`
    expect(of(layered, 'accent')).toContain(`accent: no rule gives .${accentClass()} another face inside the scope`)
    expect(of(layered, 'guard').length).toBeGreaterThan(0)
  })

  it('small capitals: asked of the browser, at another size or tracking, or without capitals', () => {
    const caps = `${GUARD} .small-caps`
    expect(of(sheet + rule(caps, 'font-variant-caps: all-small-caps'), 'caps').length).toBeGreaterThan(0)
    expect(of(sheet + rule(`${GUARD} [data-heritage~="reader"] th`, 'font-feature-settings: "smcp"'), 'caps').length).toBeGreaterThan(0)
    expect(of(sheet.replace('font-size: 0.85em', 'font-size: 0.8em'), 'caps')).toEqual(['caps: the class is not at 0.85em'])
    expect(of(sheet.replace('letter-spacing: 0.07em', 'letter-spacing: 0.1em'), 'caps')).toEqual(['caps: the tracking is not 0.06em to 0.08em'])
    expect(of(sheet.replace('text-transform: uppercase;', ''), 'caps')).toEqual(['caps: the class does not set capitals'])
  })

  it('controls: a button, a field, a chip, a status tag, a date block, a result cell, the fixed-width face or a focus ring restyled, or the radius token changed', () => {
    const slot = (name: string) => `[data-slot="${name}"]`
    for (const [subject, body] of [
      [CONTROL_TYPES[0], 'letter-spacing: 0'],
      [`.small-caps ${CONTROL_TYPES[1]}`, 'letter-spacing: 0'],
      [`:is(.small-caps, ${CONTROL_TYPES[3]})`, 'letter-spacing: 0'],
      [slot(CONTROL_SLOTS[0]), 'letter-spacing: 0'],
      [slot(CONTROL_SLOTS[1]), 'letter-spacing: 0'],
      [`${slot(CONTROL_SLOTS[2])} .small-caps`, 'letter-spacing: 0.07em'],
      [slot(CONTROL_SLOTS[5]), 'letter-spacing: 0'],
      [slot(CONTROL_SLOTS[6]), 'letter-spacing: 0'],
      [`.${CONTROL_CLASSES[0]}`, 'letter-spacing: 0'],
      ['[data-status]', 'letter-spacing: 0'],
      [`.small-caps:${FOCUS[1]}`, 'outline-color: red'],
    ]) {
      expect(of(sheet + rule(`${GUARD} ${subject}`, body), 'controls').length, subject).toBeGreaterThan(0)
    }
    expect(of(sheet.replace('--font-accent: var(--font-text);', '--font-accent: var(--font-text);\n  --radius: 2px;'), 'controls').length).toBeGreaterThan(0)
    expect(of(sheet + rule(`${GUARD} .small-caps`, 'box-shadow: none'), 'controls').length).toBeGreaterThan(0)
  })

  it('controls are found inside :is() and not inside :not(), which leaves them out', () => {
    expect(of(sheet + rule(`${GUARD} .small-caps:not(${CONTROL_TYPES[0]})`, 'letter-spacing: 0.07em'), 'controls')).toEqual([])
  })

  it('tags alone and the scope\'s own element: a face on every paragraph, or on the scope itself', () => {
    expect(of(sheet + rule(`${GUARD} p`, 'letter-spacing: 0'), 'tags').length).toBeGreaterThan(0)
    expect(of(sheet + rule(`${GUARD} :is(h1, h2)`, 'letter-spacing: 0'), 'tags').length).toBeGreaterThan(0)
    expect(of(sheet + rule(`${GUARD} :is(p, .small-caps)`, 'letter-spacing: 0'), 'tags').length).toBeGreaterThan(0)
    expect(of(sheet.replace('--font-accent: var(--font-text);', '--font-accent: var(--font-text);\n  font-family: var(--font-text);'), 'container')).toEqual([`container: ${GUARD} sets font-family on the scope's own element`])
    expect(of(sheet + rule(`${GUARD}[data-fixture]`, 'font-size: 1.125rem'), 'container').length).toBeGreaterThan(0)
  })

  it('the guard: a rule that does not wait for the new look, or sits in a layer or a media query', () => {
    const bare = '[data-theme="heritage"] .small-caps'
    expect(of(sheet + rule(bare, 'letter-spacing: 0.07em'), 'guard')).toEqual([`guard: ${bare} does not wait for the new look`])
    expect(of(`${sheet}\n@layer components {${rule(`${GUARD} .small-caps`, 'letter-spacing: 0.07em')}}`, 'guard').length).toBeGreaterThan(0)
    expect(of(`${sheet}\n@media (min-width: 40rem) {${rule(`${GUARD} .small-caps`, 'letter-spacing: 0.07em')}}`, 'guard').length).toBeGreaterThan(0)
  })
})
