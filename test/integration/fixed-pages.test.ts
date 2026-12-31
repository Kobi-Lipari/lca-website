// test/integration/fixed-pages.test.ts
// Each public fixed page as the server sends it (functions/utils/fixedPage.ts):
// the site's own index.html with the page's title, description, canonical link
// and share tags in the head, each once, from src/lib/pageNames.ts; no script
// added and nothing below the head changed; the shell's headers kept, but not
// its ETag; and the plain shell for anything that is not the shell's HTML.
import { describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import type { Env } from '../../functions/types'
import { PAGES, type PageKey } from '../../src/lib/pageNames'

const SHELL = Object.values(import.meta.glob('../../index.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]
const FILES = import.meta.glob(['../../functions/**/*.ts', '!../../functions/{api,utils,db}/**']) as Record<string, () => Promise<{ onRequestGet: PagesFunction<Env> }>>
const SITE = 'https://www.louisianachess.org'
const KEYS = (Object.keys(PAGES) as PageKey[]).filter((key) => key !== 'home')

const SHELL_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8', ETag: '"the-shell"', 'X-Frame-Options': 'SAMEORIGIN', 'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy-Report-Only': "default-src 'self'", 'Strict-Transport-Security': 'max-age=31536000', 'Cache-Control': 'public, max-age=0, must-revalidate',
}

async function ask(key: PageKey, opts: { url?: string; headers?: HeadersInit; shell?: () => Response } = {}) {
  const { path } = PAGES[key]
  const { onRequestGet } = await FILES[`../../functions${path}.ts`]()
  const passedOn: Request[] = []
  const response = await onRequestGet({
    request: new Request(opts.url ?? `${SITE}${path}`, { headers: opts.headers }),
    env: { ...env, SITE_URL: SITE } as unknown as Env,
    params: {}, data: {}, functionPath: path, waitUntil: () => {}, passThroughOnException: () => {},
    next: async (request: Request) => { passedOn.push(request); return opts.shell?.() ?? new Response(SHELL, { headers: SHELL_HEADERS }) },
  } as unknown as Parameters<PagesFunction<Env>>[0])
  return { response, passedOn }
}

/** Each value a tag of the head carries, every time it stands there. */
const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((found) => found[1])
const meta = (html: string, name: string) => all(html, new RegExp(`<meta\\s+(?:name|property)="${name}"\\s+content="([^"]*)"`, 'g'))

describe('a public fixed page as the server sends it', () => {
  it.each(KEYS)('%s: its own title, description, canonical link and share tags, once each', async (key) => {
    const { name, path, description } = PAGES[key]
    const { response } = await ask(key)
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(all(html, /<title>([^<]*)<\/title>/g)).toEqual([`${name} | Louisiana Chess Association`])
    expect(all(html, /<link rel="canonical" href="([^"]*)"/g)).toEqual([`${SITE}${path}`])
    expect(meta(html, 'description')).toEqual([description])
    expect(meta(html, 'og:title')).toEqual([name])
    expect(meta(html, 'og:description')).toEqual([description])
    expect(meta(html, 'og:url')).toEqual([`${SITE}${path}`])
    expect(meta(html, 'og:type')).toEqual(['website'])
    expect(meta(html, 'og:image')).toEqual([`${SITE}/og-default.jpg`])
    expect(meta(html, 'twitter:title')).toEqual([name])
    expect(meta(html, 'twitter:description')).toEqual([description])
    // No script is added, and all below the head is the shell's.
    expect(html.match(/<script/g)).toEqual(SHELL.match(/<script/g))
    expect(html.slice(html.indexOf('</head>'))).toBe(SHELL.slice(SHELL.indexOf('</head>')))
  })

  it('keeps the shell\'s headers, and drops the ETag, which stands for the shell and not the page', async () => {
    const { response, passedOn } = await ask('tournaments', { headers: { 'If-None-Match': '"the-shell"', Accept: 'text/html' } })
    for (const [name, value] of Object.entries(SHELL_HEADERS)) expect(response.headers.get(name), name).toBe(name === 'ETag' ? null : value)
    expect(passedOn).toHaveLength(1)
    expect(passedOn[0].headers.get('If-None-Match')).toBeNull()
    expect(passedOn[0].headers.get('Accept')).toBe('text/html')
  })

  it('gives one canonical address whatever query, slash or host was asked', async () => {
    for (const url of [`${SITE}/clubs?q=example&x="><script>`, `${SITE}/clubs/`, 'https://preview.example.org/clubs']) {
      const html = await (await ask('clubs', { url })).response.text()
      expect(all(html, /<link rel="canonical" href="([^"]*)"/g), url).toEqual([`${SITE}/clubs`])
      expect(meta(html, 'og:url'), url).toEqual([`${SITE}/clubs`])
    }
  })

  it('passes on an answer that is not the shell as it is', async () => {
    for (const shell of [new Response('down', { status: 503, headers: { 'Content-Type': 'text/html' } }), new Response('{}', { headers: { 'Content-Type': 'application/json' } })]) {
      expect((await ask('about', { shell: () => shell })).response).toBe(shell)
    }
  })
})
