// The heritage look's stylesheet at its edges, softened (decision 119).
// First written for WS01 step 30, when the look had faces of its own.
// test/unit/heritage-css.test.ts, heritage-budget.test.ts and
// heritage-glyphs.test.ts read src/styles/themes/heritage.css as it is
// written; this file adds what they leave out.
//
// - The stylesheet as the site's own build emits it. Built with
//   vite.config.ts in the accessibility test build's mode, the file comes
//   out as one stylesheet, heritage-<hash>.css, with no font file beside it:
//   since decision 119 the look draws the site's own sans and declares no
//   face, so the build emits no @font-face, no url() and no registered
//   property, and names no serif. Every rule keeps its guard, its selectors
//   and its declarations, at the top level and in no cascade layer. Each
//   check fails on a planted build.
// - ThemeScope's import of it, built: the chunk that holds ThemeScope names
//   the heritage stylesheet only as a file to load on demand and takes no
//   stylesheet with itself, and the heritage stylesheet names no file at all.
// - The whole site, built twice as the browser tests and the deploy build
//   it. Both builds carry the stylesheet as a file of its own, the same
//   bytes, with no serif font file anywhere in the build, named only by the
//   chunk that holds ThemeScope and its loader, and by nothing the home page
//   loads. The loader that build emits adds a stylesheet's link once: after
//   the stylesheet fails to load, a second import of it resolves at once
//   and adds no link, which is why ThemeScope's loader adds a fresh link of
//   its own (src/lib/scopeStylesheets.ts).
// - The serif packages the look once drew: no file under src names them.
// - The accent class: the stylesheet overrides the class itself, so no file
//   under src may give it a variant or the important flag, either of which
//   would reach the base look's accent face inside a heritage scope. The
//   check fails on planted cases.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseRules, read, ROOT, type CssRule } from './helpers/cssTokens'

const SHEET = 'src/styles/themes/heritage.css'
const SCOPE = 'src/components/ThemeScope.tsx'
/** The serif packages the look drew before decision 119. */
const PACKAGES = ['@fontsource/libre-caslon-display', '@fontsource-variable/source-serif-4']

/** A selector or a value as a minifier may write it: no quotes, no spaces beside commas and brackets, no leading zero, one case. */
const tidy = (text: string) =>
  text
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([,()])\s*/g, '$1')
    .replace(/(^|[^\d.])0+\.(\d)/g, '$1.$2')
    .trim()
    .toLowerCase()

/** The guard every rule but a face waits for, tidied. */
const GUARD = tidy(':root[data-look="new"] [data-theme="heritage"]')

/** Splits a selector list at its top-level commas. */
function selectorList(selector: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]
    if (ch === '(' || ch === '[') depth++
    else if (ch === ')' || ch === ']') depth--
    else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i))
      start = i + 1
    }
  }
  parts.push(selector.slice(start))
  return parts.map((p) => p.trim()).filter((p) => p !== '')
}

const urlsIn = (text: string) => [...text.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)].map((m) => m[2])

/** What a build emits: an asset or a chunk, as Vite's output gives it. */
interface Emitted {
  type: 'asset' | 'chunk'
  fileName: string
  source?: string | Uint8Array
  code?: string
  originalFileNames?: readonly string[]
  facadeModuleId?: string | null
  viteMetadata?: { importedCss: Set<string> }
}

const bytesOf = (file: Emitted) => Buffer.from(file.source ?? '')
const textOf = (file: Emitted) => bytesOf(file).toString('utf8')
const isFont = (file: Emitted) => /\.(woff2?|ttf|otf|eot)$/.test(file.fileName)

const outDir = mkdtempSync(join(tmpdir(), 'lca-heritage-'))
afterAll(() => rmSync(outDir, { recursive: true, force: true }), 60_000)

/**
 * Builds one file of the site as the input, with the site's own Vite config
 * in the accessibility test build's mode (the build the fixture page and
 * ThemeScope ship in), and returns what the build emits. Nothing is written.
 */
async function siteBuild(name: string, input: string): Promise<Emitted[]> {
  const result = await build({
    root: ROOT,
    configFile: join(ROOT, 'vite.config.ts'),
    mode: 'a11y',
    envFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      outDir,
      emptyOutDir: false,
      rolldownOptions: { input: { [name]: join(ROOT, input) }, preserveEntrySignatures: 'exports-only' },
    },
  })
  return (Array.isArray(result) ? result : [result]).flatMap((r) => (r as unknown as { output: Emitted[] }).output)
}

/** The style rules of a stylesheet, each as its tidied selectors and its tidied declarations in a fixed order. */
const shape = (rules: CssRule[]) =>
  rules
    .filter((rule) => rule.selector !== '@font-face')
    .map((rule) => `${selectorList(rule.selector).map(tidy).join(', ')} { ${[...rule.decls].map(([prop, value]) => `${prop}: ${tidy(value)}`).sort().join('; ')} }`)

const sourceRules = parseRules(read(SHEET))

/** Everything wrong with an emitted heritage stylesheet, given what was emitted beside it, each tagged with the rule it breaks. */
function problems(css: string, emitted: Emitted[]): string[] {
  const out: string[] = []
  const rules = parseRules(css)

  // No face, no file, no registration, no serif: the look draws the site's own sans.
  for (const font of emitted.filter(isFont)) out.push(`files: ${font.originalFileNames?.[0] ?? font.fileName} is emitted`)
  for (const url of urlsIn(css)) out.push(`files: ${url} is named`)
  for (const rule of rules.filter((r) => r.selector === '@font-face')) out.push(`faces: a face is declared (${tidy(rule.decls.get('font-family') ?? '')})`)
  for (const rule of rules.filter((r) => /^@property\s/.test(r.selector))) out.push(`faces: ${rule.selector} is registered`)
  if (/caslon|source serif|georgia|(^|[\s,:])serif\b/i.test(css)) out.push('faces: the stylesheet names a serif')

  // Every rule at the top level, under the guard, in no layer, meaning what the source means.
  for (const m of css.matchAll(/@[a-z-]+/g)) out.push(`at-rule: ${m[0]}`)
  for (const rule of rules) {
    if (rule.within !== '') out.push(`guard: ${rule.selector} sits inside ${rule.within}`)
    for (const selector of selectorList(rule.selector)) {
      const t = tidy(selector)
      if (!(t === GUARD || t.startsWith(`${GUARD} `) || t.startsWith(`${GUARD}.`) || t.startsWith(`${GUARD}[`))) out.push(`guard: ${selector} does not wait for the new look`)
    }
  }
  const want = shape(sourceRules)
  const got = shape(rules)
  if (want.join('\n') !== got.join('\n')) {
    for (const r of got.filter((g) => !want.includes(g))) out.push(`meaning: the build writes ${r}`)
    for (const r of want.filter((w) => !got.includes(w))) out.push(`meaning: the build loses ${r}`)
    if (!got.some((g) => !want.includes(g)) && !want.some((w) => !got.includes(w))) out.push('meaning: the rules are in another order')
  }
  return out
}

let alone: Emitted[]
let withScope: Emitted[]
let sheet: Emitted
let css: string

beforeAll(async () => {
  alone = await siteBuild('heritage', SHEET)
  withScope = await siteBuild('scope', SCOPE)
  const sheets = alone.filter((o) => o.fileName.endsWith('.css'))
  if (sheets.length !== 1) throw new Error(`the build emitted ${sheets.length} stylesheets`)
  sheet = sheets[0]
  css = textOf(sheet)
}, 120_000)

describe('the heritage stylesheet as the site\'s own build emits it', () => {
  it('is one stylesheet of its own, heritage-<hash>.css, with no font file beside it', () => {
    expect(sheet.fileName).toMatch(/^assets\/heritage-[\w-]+\.css$/)
    expect(alone.filter(isFont)).toEqual([])
    expect(alone).toHaveLength(1)
  })

  it('breaks none of the rules: no face, file or serif, guard, layer and meaning', () => {
    expect(problems(css, alone)).toEqual([])
  })

  it('names the site\'s own sans for its faces and neither the base look\'s accent face nor a face of its own', () => {
    const rules = parseRules(css)
    const named = rules.flatMap((rule) => [...rule.decls].filter(([prop]) => prop === 'font-family' || prop.startsWith('--font')).map(([prop, value]) => `${prop}: ${tidy(value)}`))
    expect(named).toEqual(expect.arrayContaining(['--font-display: var(--font-sans)', '--font-text: var(--font-sans)']))
    expect(named.join(' | ')).not.toMatch(/instrument|caslon|serif|geist|mono/)
  })
})

describe('the checks on the built stylesheet, each on a planted build', () => {
  /** The emitted stylesheet with one rule, found by the start of its selector, wrapped in an at-rule. */
  const wrap = (start: string, prelude: string) => {
    const from = css.indexOf(start)
    const end = css.indexOf('}', from) + 1
    expect(from).toBeGreaterThanOrEqual(0)
    return `${css.slice(0, from)}${prelude}{${css.slice(from, end)}}${css.slice(end)}`
  }
  const of = (planted: string, tag: string, emitted = alone) => {
    expect(planted).not.toBe(css)
    return problems(planted, emitted).filter((p) => p.startsWith(`${tag}:`))
  }
  const caps = `${GUARD} .small-caps`

  it('a rule put in a cascade layer or a media query', () => {
    expect(of(wrap(caps, '@layer utilities'), 'at-rule')).toEqual(['at-rule: @layer'])
    expect(of(wrap(caps, '@layer utilities'), 'guard')).toEqual([`guard: ${caps} sits inside @layer utilities`])
    expect(of(wrap(caps, '@media (min-width:40rem)'), 'guard').length).toBe(1)
  })

  it('a rule that no longer waits for the new look, or that means something else', () => {
    expect(of(css.replace(caps, '[data-theme=heritage] .small-caps'), 'guard')).toEqual(['guard: [data-theme=heritage] .small-caps does not wait for the new look'])
    expect(of(css.replace('letter-spacing:.07em', 'letter-spacing:.1em'), 'meaning').length).toBe(2)
  })

  it('a face, a font file, a registration or a serif that comes back', () => {
    const face = '@font-face{font-family:Libre Caslon Display;font-style:normal;src:url(/assets/libre-caslon-display-latin-400-normal-planted.woff2) format(woff2)}'
    expect(of(face + css, 'faces')).toEqual(['faces: a face is declared (libre caslon display)', 'faces: the stylesheet names a serif'])
    expect(of(face + css, 'files')).toEqual(['files: /assets/libre-caslon-display-latin-400-normal-planted.woff2 is named'])
    expect(of(`${css}@property --display-size{syntax:"<length-percentage>";inherits:true;initial-value:36px}`, 'faces')).toEqual(['faces: @property --display-size is registered'])
    expect(of(css.replace('--font-text:var(--font-sans)', '--font-text:Georgia,serif'), 'faces')).toEqual(['faces: the stylesheet names a serif'])
    const font: Emitted = { type: 'asset', fileName: 'assets/planted.woff2', originalFileNames: ['node_modules/planted.woff2'], source: Buffer.from([0]) }
    expect(problems(css, [...alone, font]).filter((p) => p.startsWith('files:'))).toEqual(['files: node_modules/planted.woff2 is emitted'])
  })
})

describe('ThemeScope\'s import of the stylesheet, built', () => {
  const scopeChunk = () => withScope.find((o) => o.type === 'chunk' && (o.facadeModuleId ?? '').endsWith(SCOPE))!
  const stylesheet = (name: string) => withScope.find((o) => new RegExp(`^assets/${name}-[\\w-]+\\.css$`).test(o.fileName))!

  it('is the same stylesheet the file builds to on its own, byte for byte', () => {
    const heritage = stylesheet('heritage')
    expect(heritage.fileName).toBe(sheet.fileName)
    expect(textOf(heritage)).toBe(css)
  })

  it('comes on demand: the chunk that holds ThemeScope names the file, takes no stylesheet with itself, and no other chunk names it', () => {
    const chunk = scopeChunk()
    expect(chunk, 'the chunk that holds ThemeScope').toBeTruthy()
    expect([...(chunk.viteMetadata?.importedCss ?? [])]).toEqual([])
    const heritage = stylesheet('heritage').fileName
    expect(chunk.code).toContain(heritage)
    expect(withScope.filter((o) => o.type === 'chunk' && (o.code ?? '').includes(heritage))).toEqual([chunk])
    // The live stylesheet is loaded the same way, as a file of its own.
    expect(chunk.code).toContain(stylesheet('live').fileName)
  })

  it('the heritage stylesheet names no file, and the live one no serif', () => {
    expect(urlsIn(textOf(stylesheet('heritage')))).toEqual([])
    expect(urlsIn(textOf(stylesheet('live'))).filter((url) => /caslon|serif/i.test(url))).toEqual([])
  })
})

describe('the whole site, built as it is deployed and as the browser tests build it', () => {
  /** Every file under a build folder, as a path inside it. */
  function filesIn(dir: string, base = dir): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? filesIn(path, base) : [relative(base, path)]
    })
  }

  /** Builds the site with vite into a new folder, the way test/unit/feature-overrides.test.ts does, and returns the folder. */
  function buildSite(mode: 'production' | 'a11y'): string {
    const dir = mkdtempSync(join(tmpdir(), `lca-heritage-${mode}-`))
    execFileSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--mode', mode, '--outDir', dir, '--emptyOutDir', '--logLevel', 'error'], {
      cwd: ROOT,
      stdio: 'pipe',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        VITE_FLAGS: mode === 'a11y' ? 'newLook,themeHeritage' : '',
        VITE_SUPABASE_URL: 'http://127.0.0.1:9',
        VITE_SUPABASE_ANON_KEY: 'fake-anon-key',
        VITE_GOOGLE_MAPS_API_KEY: '',
      },
    })
    return dir
  }

  /** The heritage stylesheet and the serif files of before, as any built file would name them, and the faces, as a stylesheet would declare or use them. */
  const FILE_TRACES = [/libre-caslon-display-[\w-]+\.woff2?/, /source-serif-4-[\w-]+\.woff2?/, /heritage-[\w-]+\.css/]
  const FACE_TRACES = [/Libre Caslon Display/i, /Source Serif 4/i]
  const traces = (file: string) => (file.endsWith('.css') ? [...FILE_TRACES, ...FACE_TRACES] : FILE_TRACES)
  const textFiles = (files: string[]) => files.filter((f) => /\.(js|css|html)$/.test(f))

  let production: string
  let a11y: string
  beforeAll(() => {
    production = buildSite('production')
    a11y = buildSite('a11y')
  }, 180_000)
  afterAll(() => {
    for (const dir of [production, a11y]) if (dir) rmSync(dir, { recursive: true, force: true })
  }, 60_000)

  /** The loader's own code: the query it writes on a fresh link (the template literal survives minifying). */
  const LOADER_CODE = 'retry=${'
  /** The chunk that holds ThemeScope's loader: the one script whose code writes that query. */
  const loaderChunk = (dir: string) => textFiles(filesIn(dir)).filter((f) => f.endsWith('.js') && readFileSync(join(dir, f), 'utf8').includes(LOADER_CODE))

  it.each(['production', 'a11y'] as const)('the %s build carries the stylesheet as a file of its own, the same bytes, and no serif font file', (mode) => {
    const dir = mode === 'production' ? production : a11y
    const files = filesIn(dir)
    const sheets = files.filter((f) => /^assets\/heritage-[\w-]+\.css$/.test(f))
    expect(sheets).toEqual([sheet.fileName])
    expect(readFileSync(join(dir, sheets[0]), 'utf8')).toBe(css)
    expect(files.filter((f) => /caslon|source-serif/i.test(f))).toEqual([])
  })

  it.each(['production', 'a11y'] as const)('the %s build names the stylesheet only in the chunk that holds ThemeScope\'s loader, and nothing the home page loads names it, its faces or that chunk\'s code', (mode) => {
    const dir = mode === 'production' ? production : a11y
    const files = filesIn(dir)
    const naming = textFiles(files).filter((f) => readFileSync(join(dir, f), 'utf8').includes(sheet.fileName))
    expect(loaderChunk(dir)).toHaveLength(1)
    expect(naming).toEqual(loaderChunk(dir))
    expect(naming[0]).toMatch(/^assets\/ThemeScope-[\w-]+\.js$/)
    const html = readFileSync(join(dir, 'index.html'), 'utf8')
    const loaded = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1])
    expect(loaded.some((f) => /^assets\/index-[\w-]+\.js$/.test(f))).toBe(true)
    expect(loaded.some((f) => /^assets\/index-[\w-]+\.css$/.test(f))).toBe(true)
    // Nothing the home page loads holds the loader, and the page does not load its chunk.
    expect(loaded).not.toContain(naming[0])
    for (const [file, text] of [['index.html', html], ...loaded.map((f) => [f, readFileSync(join(dir, f), 'utf8')])]) {
      for (const trace of traces(file)) expect(trace.test(text), `${file} ${trace}`).toBe(false)
      expect(text.includes(LOADER_CODE), `${file} holds the loader`).toBe(false)
    }
  })

  /**
   * Drives the loader a build emits, in a page and a process of its own:
   * asks it for a stylesheet, fails that load, asks again, then asks for
   * another stylesheet and lets that one load, and prints what each request
   * came to and how many links the page holds after each.
   */
  const LOADER_PROBE = String.raw`
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const [helper, sheet, other, root] = process.argv.slice(1)
const { JSDOM } = createRequire(root + '/package.json')('jsdom')
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>')
Object.assign(globalThis, { window: dom.window, document: dom.window.document, Event: dom.window.Event })
const exported = Object.values(await import(pathToFileURL(helper).href))
const preload = exported[0]
const links = () => document.querySelectorAll('link').length
const outcome = (p) => p.then(() => 'resolved', (e) => 'rejected: ' + e.message)
const out = { exports: exported.length }
const first = outcome(preload(() => Promise.resolve({}), [sheet]))
out.afterFirst = links()
document.querySelector('link[rel="stylesheet"]').dispatchEvent(new dom.window.Event('error'))
out.first = await first
out.second = await outcome(preload(() => Promise.resolve({}), [sheet]))
out.afterSecond = links()
const third = outcome(preload(() => Promise.resolve({}), [other]))
out.afterOther = links()
document.querySelectorAll('link[rel="stylesheet"]')[1].dispatchEvent(new dom.window.Event('load'))
out.other = await third
console.log(JSON.stringify(out))
`

  it('its loader adds a stylesheet\'s link once: after a failed load a second import resolves at once and adds no link, so the file is not fetched again', () => {
    const files = filesIn(a11y)
    const helpers = files.filter((f) => /^assets\/preload-helper-[\w-]+\.js$/.test(f))
    expect(helpers, 'the loader the build emits').toHaveLength(1)
    const live = files.filter((f) => /^assets\/live-[\w-]+\.css$/.test(f))
    expect(live).toHaveLength(1)
    const out = JSON.parse(
      execFileSync(process.execPath, ['--input-type=module', '-e', LOADER_PROBE, join(a11y, helpers[0]), sheet.fileName, live[0], ROOT], { cwd: ROOT, encoding: 'utf8' }),
    ) as Record<string, unknown>
    expect(out).toEqual({
      exports: 1,
      // The first request adds a link, and the failed load reaches the import.
      afterFirst: 1,
      first: expect.stringMatching(new RegExp(`^rejected: Unable to preload CSS for \\S*/${sheet.fileName.replace(/\./g, '\\.')}$`)),
      // The second resolves at once and adds no link: the loader remembers the address, and the failed link stays.
      second: 'resolved',
      afterSecond: 1,
      // A stylesheet it has not tried still gets a link of its own.
      afterOther: 2,
      other: 'resolved',
    })
  }, 30_000)
})

describe('the serif packages the look once drew', () => {
  /** Every file under a folder, as a path from the repository root. */
  function filesUnder(dir: string): string[] {
    return readdirSync(join(ROOT, dir)).flatMap((name) => {
      const full = join(ROOT, dir, name)
      const rel = relative(ROOT, full)
      return statSync(full).isDirectory() ? filesUnder(rel) : /\.(tsx?|jsx?|css|html)$/.test(name) ? [rel] : []
    })
  }

  it.each(PACKAGES)('no file under src names %s', (name) => {
    const files = filesUnder('src')
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((file) => read(file).includes(name))).toEqual([])
  })
})

describe('the accent class keeps to the form the stylesheet overrides', () => {
  /** The class, put together so the stylesheet build does not read a form of it from this file. */
  const ACCENT = ['font', 'accent'].join('-')

  /** Each place a text gives the class a variant (md:, hover:, *:) or the important flag, as written there. */
  function variantsIn(text: string): string[] {
    const found: string[] = []
    for (let at = text.indexOf(ACCENT); at >= 0; at = text.indexOf(ACCENT, at + 1)) {
      const before = text[at - 1] ?? ''
      const after = text[at + ACCENT.length] ?? ''
      // Another name that holds the class's letters: the token (--font-accent), or a longer class.
      if (before === '-' || /\w/.test(before) || after === '-' || /\w/.test(after)) continue
      if (before === ':' || before === '!' || after === '!') {
        const start = Math.max(...[' ', '"', "'", '`', '\n'].map((ch) => text.lastIndexOf(ch, at))) + 1
        found.push(text.slice(start, at + ACCENT.length + (after === '!' ? 1 : 0)))
      }
    }
    return found
  }

  /** Every file under a folder, as a path from the repository root. */
  function filesUnder(dir: string): string[] {
    return readdirSync(join(ROOT, dir)).flatMap((name) => {
      const full = join(ROOT, dir, name)
      const rel = relative(ROOT, full)
      return statSync(full).isDirectory() ? filesUnder(rel) : /\.(tsx?|jsx?|css|html)$/.test(name) ? [rel] : []
    })
  }

  it('no file under src gives the class a variant or the important flag', () => {
    const files = filesUnder('src')
    expect(files.length).toBeGreaterThan(100)
    expect(files.flatMap((file) => variantsIn(read(file)).map((form) => `${file}: ${form}`))).toEqual([])
  })

  it('the check finds a variant, a child or an important form, and lets the class itself and the token pass', () => {
    const variant = (prefix: string) => [prefix, ACCENT].join(':')
    expect(variantsIn(`<p className="text-lg ${variant('md')}">`)).toEqual([variant('md')])
    expect(variantsIn(`cn('${variant('hover')}', x)`)).toEqual([variant('hover')])
    expect(variantsIn(`<ul className="${variant('*')}">`)).toEqual([variant('*')])
    expect(variantsIn(`@apply ${variant('lg')};`)).toEqual([variant('lg')])
    expect(variantsIn(`<p className="${'!' + ACCENT}">`)).toEqual([`!${ACCENT}`])
    expect(variantsIn(`<p className="${ACCENT + '!'} text-lg">`)).toEqual([`${ACCENT}!`])
    expect(variantsIn(`<p className="${ACCENT} text-lg">`)).toEqual([])
    expect(variantsIn(`fontFamily: 'var(--${ACCENT})'`)).toEqual([])
    expect(variantsIn(`--${ACCENT}: 'Instrument Serif'; /* the accent face (${ACCENT}) */`)).toEqual([])
    expect(variantsIn(`.${ACCENT} { }`)).toEqual([])
  })
})
