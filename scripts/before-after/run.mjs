#!/usr/bin/env node
// Before/after picture generator. See README.md in this folder.
//
//   node scripts/before-after/run.mjs [--before REF] [--after REF] [--out DIR]
//                                     [--only SUBSTRING] [--clean]
//
// Builds both refs in git worktrees under /tmp, serves each with vite preview,
// drives both with Playwright and writes one side by side page per route plus
// an index. Read only: GET /api/** is answered from the live site, any other
// method is refused, and the signed-in endpoints are answered with 401.
import { execFileSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '../..')
const LIVE = 'https://www.louisianachess.org'
const MASK = 'masked@example.org'
const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g
const AUTH_API = /^\/api\/(me|auth|account|admin|workspace|board|family)(\/|$)/

const args = process.argv.slice(2)
const opt = (name, dflt) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : dflt }
const BEFORE_REF = opt('before', 'origin/snapshot-live-2026-12-07')
const AFTER_REF = opt('after', 'origin/main')
const OUT = path.resolve(opt('out', path.join(REPO, '.wrangler', 'before-after')))
const ONLY = opt('only', '')
const WORK = opt('work', path.join(os.tmpdir(), 'lca-before-after'))
const PORTS = { before: 4171, after: 4172 }
const WIDTHS = [{ name: '1280', width: 1280, height: 900 }, { name: '390', width: 390, height: 844 },
  { name: '360', width: 360, height: 780 }, { name: '820', width: 820, height: 1180 }, { name: '1440', width: 1440, height: 900 }]
const BASE_WIDTHS = ['1280', '390']
const widthsFor = (r) => r.widths ?? BASE_WIDTHS
const SCHEMES = ['light', 'dark']

const sh = (cmd, a, cwd = REPO, stdio = 'pipe') => execFileSync(cmd, a, { cwd, stdio, encoding: 'utf8' }).toString().trim()
const log = (...m) => console.log('[before-after]', ...m)

// ---------------------------------------------------------------- routes
const STATIC_PUBLIC = [
  '/', '/about', '/governance/board', '/champions', '/governance/bylaws', '/governance/minutes', '/meeting',
  '/tournaments', '/scholastic', '/clubs', '/clubs/suggest', '/news', '/scanner', '/membership', '/membership/success',
  '/contact', '/support', '/login', '/register', '/forgot-password', '/reset-password', '/donate/success',
  '/run-a-tournament', '/search', '/search?q=chess', '/search?q=zzzzqx',
  '/does-not-exist',
]
// Behind sign-in. The 401 rule means these show whatever a signed-out visitor
// is sent to; the picture proves the gate, and the redirect target, still match.
const STATIC_SIGNED_IN = [
  '/dashboard', '/finish-profile', '/account/security', '/manage/club', '/board/inbox',
  '/workspace', '/workspace/region', '/admin', '/admin/newsletter', '/admin/mail',
]

async function liveJson(p) {
  try { const r = await fetch(LIVE + p); return r.ok ? await r.json() : null } catch { return null }
}
async function buildRoutes() {
  const routes = STATIC_PUBLIC.map((p) => ({ path: p, group: 'public', widths: p === '/' ? WIDTHS.map((w) => w.name) : undefined }))
  const clubs = (await liveJson('/api/clubs'))?.clubs ?? []
  for (const c of clubs.slice(0, 2)) routes.push({ path: `/clubs/${c.id}`, group: 'public' })
  const tours = (await liveJson('/api/tournaments'))?.tournaments ?? []
  for (const t of tours.slice(0, 1)) {
    routes.push({ path: `/tournaments/${t.id}`, group: 'public' })
    for (const sub of ['pairings', 'standings', 'print']) routes.push({ path: `/tournaments/${t.id}/${sub}`, group: 'public' })
  }
  const newsData = await liveJson('/api/news')
  const news = newsData?.news?.length ? newsData.news : (newsData?.latest?.items ?? [])
  for (const n of news.slice(0, 1)) routes.push({ path: `/news/${n.slug}`, group: 'public' })
  for (const p of STATIC_SIGNED_IN) routes.push({ path: p, group: 'signed-in' })
  routes.push({ path: '/family/example', group: 'signed-in' }, { path: '/my/club/example', group: 'signed-in' },
    { path: '/admin/clubs/example', group: 'signed-in' }, { path: '/admin/tournaments/example', group: 'signed-in' })
  const slug = (p) => (p === '/' ? 'home' : p.replace(/^\//, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/-$/, ''))
  return routes.map((r) => ({ ...r, slug: slug(r.path) })).filter((r) => !ONLY || r.path.includes(ONLY))
}

// ---------------------------------------------------------------- builds
function prepare(side, ref) {
  const sha = sh('git', ['rev-parse', `${ref}^{commit}`])
  const wt = path.join(WORK, side)
  fs.mkdirSync(WORK, { recursive: true })
  if (!fs.existsSync(wt)) sh('git', ['worktree', 'add', '--detach', wt, sha])
  else sh('git', ['checkout', '--detach', '--force', sha], wt)
  const stamp = path.join(wt, 'dist', '.built-sha')
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === sha) { log(side, 'build cached', sha.slice(0, 9)); return { wt, sha } }
  log(side, 'installing and building', ref, sha.slice(0, 9))
  sh('npm', ['ci', '--no-audit', '--no-fund'], wt)
  sh('npx', ['vite', 'build'], wt)
  fs.writeFileSync(stamp, sha)
  return { wt, sha }
}
async function serve(side, wt) {
  const port = PORTS[side]
  const child = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: wt, stdio: 'ignore' })
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) return child } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  child.kill()
  throw new Error(`preview for ${side} did not start on ${port}`)
}

// ---------------------------------------------------------------- capture
const liveCache = new Map()
const mask = (s) => s.replace(EMAIL, MASK)

async function installRoutes(context) {
  await context.route('**/api/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (req.method() !== 'GET') return route.fulfill({ status: 405, contentType: 'application/json', body: '{"error":"read only"}' })
    if (AUTH_API.test(url.pathname)) return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' })
    const key = url.pathname + url.search
    try {
      if (!liveCache.has(key)) {
        liveCache.set(key, (async () => {
          const r = await fetch(LIVE + key, { headers: { accept: req.headers().accept ?? '*/*' } })
          const type = r.headers.get('content-type') ?? ''
          const buf = Buffer.from(await r.arrayBuffer())
          const textual = /json|text|xml|javascript/.test(type)
          return { status: r.status, type, body: textual ? Buffer.from(mask(buf.toString('utf8'))) : buf }
        })())
      }
      const { status, type, body } = await liveCache.get(key)
      return route.fulfill({ status, headers: { 'content-type': type || 'application/octet-stream' }, body })
    } catch (e) {
      return route.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"live fetch failed"}' })
    }
  })
}
const MASK_DOM = (mk) => {
  const re = new RegExp('[A-Za-z0-9._%+\'-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+', 'g')
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) if (re.test(n.nodeValue)) { re.lastIndex = 0; n.nodeValue = n.nodeValue.replace(re, mk) }
  for (const el of document.querySelectorAll('*')) {
    for (const a of ['value', 'placeholder', 'href', 'title', 'aria-label', 'alt']) {
      const v = el.getAttribute(a)
      if (v && re.test(v)) { re.lastIndex = 0; el.setAttribute(a, v.replace(re, mk)) }
      re.lastIndex = 0
    }
  }
}

async function capture(browser, side, variant, routes, results) {
  const context = await browser.newContext({
    viewport: { width: variant.w.width, height: variant.w.height },
    colorScheme: variant.scheme, reducedMotion: 'reduce', deviceScaleFactor: 1,
    serviceWorkers: 'block',
  })
  await context.addInitScript((s) => { try { localStorage.setItem('lca-appearance', s) } catch { /* blocked */ } }, variant.scheme)
  await installRoutes(context)
  const base = `http://127.0.0.1:${PORTS[side]}`
  for (const r of routes.filter((x) => widthsFor(x).includes(variant.w.name))) {
    const rec = { status: 'ok', finalPath: r.path, title: '', errors: 0, consoleErrors: 0, overflowX: 0, brokenImages: 0, textLen: 0, height: 0, words: [] }
    const page = await context.newPage()
    page.on('pageerror', () => { rec.errors++ })
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) rec.consoleErrors++ })
    const file = path.join(OUT, 'img', r.slug, `${variant.w.name}-${variant.scheme}-${side}.png`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    try {
      await page.goto(base + r.path, { waitUntil: 'load', timeout: 30000 })
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
      // Scroll down and back so lazy pictures load before the full-page picture.
      await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) }
        window.scrollTo(0, 0)
      }).catch(() => {})
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
      await page.evaluate(MASK_DOM, MASK).catch(() => {})
      await page.waitForTimeout(400)
      rec.finalPath = new URL(page.url()).pathname
      rec.title = await page.title()
      Object.assign(rec, await page.evaluate(CHECKS).catch(() => ({})))
      await page.screenshot({ path: file, fullPage: true }).catch(() => page.screenshot({ path: file }))
    } catch (e) {
      rec.status = 'failed: ' + String(e.message).split('\n')[0]
    }
    await page.close()
    results.set(`${r.slug}|${variant.w.name}|${variant.scheme}|${side}`, rec)
  }
  await context.close()
}

// Page checks run after load: sideways scroll, images that did not load, size of the text.
const CHECKS = () => {
  const de = document.documentElement
  const text = (document.body.innerText || '').replace(/\s+/g, ' ').trim()
  return {
    overflowX: Math.max(0, de.scrollWidth - window.innerWidth),
    brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).length,
    textLen: text.length,
    height: de.scrollHeight,
    words: [...new Set(text.toLowerCase().split(' ').filter((w) => w.length > 3))].slice(0, 4000),
  }
}

// ---------------------------------------------------------------- reports
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const CSS = `body{font:14px system-ui,sans-serif;margin:0;padding:16px;background:#f6f6f8;color:#111}
a{color:#1a2744}h1{font-size:20px}h2{font-size:16px;margin:28px 0 8px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
.pair figure{margin:0;background:#fff;border:1px solid #ccc;padding:6px;overflow:auto}
.pair figcaption{font-weight:600;margin-bottom:4px}.pair img{max-width:100%;display:block}
.meta{color:#555;font-size:12px;margin-top:4px}.warn{color:#a40000}
table{border-collapse:collapse;background:#fff}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}
@media(max-width:800px){.pair{grid-template-columns:1fr}}`
function note(rec) {
  if (!rec) return ''
  const bits = [`ends at ${esc(rec.finalPath)}`, rec.title && `title “${esc(rec.title)}”`, rec.errors && `${rec.errors} script error(s)`, rec.status !== 'ok' && `<span class="warn">${esc(rec.status)}</span>`]
  return `<div class="meta">${bits.filter(Boolean).join(' · ')}</div>`
}
function writeReports(routes, results, refs) {
  const allVariants = WIDTHS.flatMap((w) => SCHEMES.map((scheme) => ({ w, scheme })))
  for (const r of routes) {
    const variants = allVariants.filter((v) => widthsFor(r).includes(v.w.name))
    const sections = variants.map((v) => {
      const k = (side) => `${r.slug}|${v.w.name}|${v.scheme}|${side}`
      const fig = (side, label) => `<figure><figcaption>${label}</figcaption><img loading="lazy" src="img/${r.slug}/${v.w.name}-${v.scheme}-${side}.png" alt="${label}, ${v.w.name} wide, ${v.scheme}">${note(results.get(k(side)))}</figure>`
      return `<h2>${v.w.name} wide, ${v.scheme}</h2><div class="pair">${fig('before', 'Before')}${fig('after', 'After')}</div>`
    }).join('\n')
    fs.writeFileSync(path.join(OUT, `${r.slug}.html`), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.path)}</title><style>${CSS}</style><p><a href="index.html">All pages</a></p><h1>${esc(r.path)}</h1>${sections}`)
  }
  const flags = []
  const metrics = routes.map((r) => {
    const b = results.get(`${r.slug}|1280|light|before`), a = results.get(`${r.slug}|1280|light|after`)
    const bw = new Set(b?.words ?? []), aw = new Set(a?.words ?? [])
    const inter = [...aw].filter((w) => bw.has(w)).length
    const union = bw.size + aw.size - inter
    const change = union ? Math.round((1 - inter / union) * 100) : 0
    for (const v of allVariants.filter((v) => widthsFor(r).includes(v.w.name))) for (const side of ['before', 'after']) {
      const x = results.get(`${r.slug}|${v.w.name}|${v.scheme}|${side}`)
      if (!x) continue
      const where = `${r.path} ${v.w.name} ${v.scheme} ${side}`
      if (x.overflowX > 1) flags.push(`${where}: sideways scroll (${x.overflowX}px)`)
      if (x.brokenImages) flags.push(`${where}: ${x.brokenImages} picture(s) did not load`)
      if (x.errors || x.consoleErrors) flags.push(`${where}: ${x.errors} script error(s), ${x.consoleErrors} console error(s)`)
      if (x.status === 'ok' && x.textLen < 40) flags.push(`${where}: nearly blank (${x.textLen} characters)`)
      if (x.status !== 'ok') flags.push(`${where}: ${x.status}`)
    }
    return { path: r.path, group: r.group, change, beforeHeight: b?.height, afterHeight: a?.height, beforeEnds: b?.finalPath, afterEnds: a?.finalPath }
  })
  fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify({ pages: metrics, flags }, null, 1))
  fs.writeFileSync(path.join(OUT, 'flags.txt'), flags.join('\n') + '\n')
  const rows = routes.map((r, i) => {
    const b = results.get(`${r.slug}|1280|light|before`), a = results.get(`${r.slug}|1280|light|after`)
    const differs = b && a && b.finalPath !== a.finalPath ? ' <span class="warn">(different ending page)</span>' : ''
    return `<tr><td><a href="${r.slug}.html">${esc(r.path)}</a></td><td>${r.group}</td><td>${esc(b?.finalPath ?? '')}</td><td>${esc(a?.finalPath ?? '')}${differs}</td><td>${metrics[i].change}%</td></tr>`
  }).join('\n')
  fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Before and after</title><style>${CSS}</style>
<h1>Before and after</h1><p>Before: ${esc(refs.before)} · After: ${esc(refs.after)} · ${routes.length} pages, 1280 and 390 wide (home also 360, 820, 1440), light and dark.</p>
<h2>Checks (${flags.length})</h2><ul>${flags.map((f) => `<li>${esc(f)}</li>`).join('') || '<li>none</li>'}</ul>
<table><tr><th>Page</th><th>Kind</th><th>Before ends at</th><th>After ends at</th><th>Words changed</th></tr>${rows}</table>`)
}

// ---------------------------------------------------------------- main
async function loadPlaywright() {
  const req = createRequire(import.meta.url)
  for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
    try { return req(name) } catch { /* try next */ }
  }
  const globalRoot = sh('npm', ['root', '-g'])
  return createRequire(path.join(globalRoot, '_'))('playwright')
}

async function main() {
  try { sh('git', ['fetch', 'origin', '--quiet']) } catch { log('fetch failed, using local refs') }
  const builds = {}
  for (const [side, ref] of [['before', BEFORE_REF], ['after', AFTER_REF]]) builds[side] = prepare(side, ref)
  const routes = await buildRoutes()
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const servers = []
  const stop = () => servers.forEach((s) => s.kill())
  process.on('exit', stop)
  try {
    for (const side of ['before', 'after']) servers.push(await serve(side, builds[side].wt))
    const { chromium } = await loadPlaywright()
    const browser = await chromium.launch()
    const results = new Map()
    const jobs = []
    for (const side of ['before', 'after']) for (const w of WIDTHS) for (const scheme of SCHEMES) jobs.push(capture(browser, side, { w, scheme }, routes, results))
    log(`capturing ${routes.length} pages (home at ${WIDTHS.length} widths, others at ${BASE_WIDTHS.length}), light and dark, x 2 sides`)
    await Promise.all(jobs)
    await browser.close()
    writeReports(routes, results, { before: `${BEFORE_REF} (${builds.before.sha.slice(0, 9)})`, after: `${AFTER_REF} (${builds.after.sha.slice(0, 9)})` })
    const failed = [...results.entries()].filter(([, v]) => v.status !== 'ok')
    log(`${routes.length} pages, ${results.size} pictures, ${failed.length} failed`)
    failed.slice(0, 10).forEach(([k, v]) => log('  ', k, v.status))
    log('open', path.join(OUT, 'index.html'))
  } finally {
    stop()
    if (args.includes('--clean')) for (const side of ['before', 'after']) { try { sh('git', ['worktree', 'remove', '--force', builds[side].wt]) } catch { /* gone */ } }
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
