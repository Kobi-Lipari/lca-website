// test/unit/api-split-modules.test.ts
//
// K3c: the site's API client lives in src/areas/<area>/api.ts and
// src/lib/http.ts behind the barrel src/lib/api.ts. api-exports.test.ts shows
// the barrel exports the same names as before the split; this file shows the
// split itself is sound:
//
// - the committed map (scripts/moves/api-split.json) names every export in
//   the snapshot and the three private helpers, gives each to http or one of
//   the areas (the split's eight, and the scanner, where WS15 moved the scan
//   call and the map followed), and each real module declares exactly what the map gives
//   it, with the names the area modules have gained since the split
//   (fixtures/api-added-since-split.json), which the map and the snapshot,
//   the split's own record, leave out, and less the names removed since
//   (that fixture's "removed"), which the two still hold
// - the placement rules in REDESIGN_STATUS.md hold: the request helpers and
//   ApiError in http, the contract-derived types in events, and the two
//   answer types membership has gained since, the scan call in scanner
//   (moved from live by WS15) with its reading jobs, the member export's
//   helper private to membership
// - an area module is its api.ts and the files of its own folder it
//   re-exports whole (the scanner's gamesApi.ts); such a file's names, and
//   the contract types it re-exports by name, count as the module's own
// - the modules import in one direction: nothing imports the barrel, http
//   imports no area, areas import one another only as types and without a
//   cycle, and the runtime import graph from the barrel has no cycle
// - the modules hold only declarations, so importing one has no side effect
// - calls through the barrel send what they sent before: the path, the sign-in
//   header, and ApiError for a failed or unreadable answer
// - a bundle of the barrel has no circular-import warning and no zod
//   (npm run check:bundle proves the same on the whole site build)
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import { build } from 'vite'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { findZod } from '../../scripts/check-bundle'

const session = vi.hoisted(() => ({ token: null as string | null }))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: session.token ? { access_token: session.token } : null } }) } },
}))

const ROOT = join(__dirname, '../..')
const SNAPSHOT = JSON.parse(readFileSync(join(__dirname, 'fixtures/api-exports.json'), 'utf8')) as string[]
const MAP = JSON.parse(readFileSync(join(ROOT, 'scripts/moves/api-split.json'), 'utf8')) as Record<string, string>
/** What the area modules gained after the split: the paths they call, and the names they export with the module that declares each. */
const ADDED = JSON.parse(readFileSync(join(__dirname, 'fixtures/api-added-since-split.json'), 'utf8')) as { paths: string[]; exports: Record<string, string>; removed: { paths: string[]; exports: string[] } }
/** The split's map with the names added since, each to its module, less the split's names removed since. */
const JOINED: Record<string, string> = Object.fromEntries(Object.entries({ ...MAP, ...ADDED.exports }).filter(([name]) => !ADDED.removed.exports.includes(name)))
const AREAS = ['events', 'registration', 'households', 'live', 'membership', 'clubs', 'admin', 'governance', 'scanner']
const PRIVATE_HELPERS = ['authHeaders', 'handleResponse', 'exportQuery']
const BARREL = 'src/lib/api.ts'
const HTTP = 'src/lib/http.ts'
const moduleOf = (target: string) => (target === 'http' ? HTTP : `src/areas/${target}/api.ts`)
const MODULES = ['http', ...AREAS].map(moduleOf)

const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const parse = (file: string) => ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)

/** The names a file declares at the top level (imports and export lists left out). */
function declaredIn(file: string): string[] {
  return parse(file).statements.flatMap((s) => {
    if (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) return []
    if (ts.isVariableStatement(s)) return s.declarationList.declarations.map((d) => d.name.getText())
    return [(s as ts.Node & { name?: ts.Identifier }).name?.text ?? `<${ts.SyntaxKind[s.kind]}>`]
  })
}

/** The files of its own folder a module re-exports whole (`export * from './gamesApi'`). */
function siblingsOf(file: string): string[] {
  return parse(file).statements.flatMap((s) =>
    ts.isExportDeclaration(s) && !s.exportClause && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) && /^\.\/[\w-]+$/.test(s.moduleSpecifier.text)
      ? [join(dirname(file), `${s.moduleSpecifier.text}.ts`)]
      : [],
  )
}

/** A module's files: its api.ts and the files of its folder it re-exports whole. */
const filesOf = (file: string) => [file, ...siblingsOf(file)]
/** Every file of the client's modules. */
const MODULE_FILES = MODULES.flatMap(filesOf)

/** The names a module declares: its files' own, and the contract types they re-export by name. */
function declared(file: string): string[] {
  return filesOf(file).flatMap((f) => [
    ...declaredIn(f),
    ...parse(f).statements.flatMap((s) =>
      ts.isExportDeclaration(s) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) && s.moduleSpecifier.text === '@domain/contracts' && s.exportClause && ts.isNamedExports(s.exportClause)
        ? s.exportClause.elements.map((e) => e.name.text)
        : [],
    ),
  ])
}

interface ImportInfo {
  specifier: string
  typeOnly: boolean
  /** True for `export ... from`. */
  reexport: boolean
}

function importsOf(file: string): ImportInfo[] {
  const out: ImportInfo[] = []
  for (const s of parse(file).statements) {
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) {
      out.push({ specifier: s.moduleSpecifier.text, typeOnly: !!s.importClause?.isTypeOnly, reexport: false })
    } else if (ts.isExportDeclaration(s) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)) {
      out.push({ specifier: s.moduleSpecifier.text, typeOnly: s.isTypeOnly, reexport: true })
    }
  }
  return out
}

/** Where a '@/...' or relative specifier points in the repository, or null for a package or '@domain'. */
function resolveSrc(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : spec.startsWith('.') ? join(dirname(from), spec) : null
  if (!base) return null
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (/\.tsx?$/.test(candidate) && existsSync(join(ROOT, candidate))) return candidate
  }
  return null
}

describe('the committed map', () => {
  it('names every export in the snapshot and the three private helpers, and nothing else, and with the names added since the split names those too', () => {
    expect(Object.keys(MAP).sort()).toEqual([...SNAPSHOT, ...PRIVATE_HELPERS].sort())
    expect(Object.keys(JOINED).sort()).toEqual([...SNAPSHOT, ...Object.keys(ADDED.exports), ...PRIVATE_HELPERS].filter((name) => !ADDED.removed.exports.includes(name)).sort())
  })

  it('takes no name the split already placed into the names added since, and gives each added name to one of the areas', () => {
    expect(Object.keys(ADDED.exports).filter((name) => name in MAP || SNAPSHOT.includes(name))).toEqual([])
    expect(Object.entries(ADDED.exports).filter(([, target]) => !AREAS.includes(target))).toEqual([])
  })

  it('gives each name to http or one of the eight areas', () => {
    const bad = Object.entries(JOINED).filter(([, target]) => target !== 'http' && !AREAS.includes(target))
    expect(bad).toEqual([])
    // The scanner, the area WS15 added, holds the one name the map gives it: the scan call, moved from live.
    for (const target of ['http', ...AREAS]) expect(Object.values(MAP).filter((t) => t === target).length, target).toBeGreaterThan(0)
    expect(Object.entries(MAP).filter(([, t]) => t === 'scanner')).toEqual([['scanScoresheet', 'scanner']])
  })

  it('matches the real modules: each declares exactly the names the map gives it, with the names added since the split', () => {
    for (const target of ['http', ...AREAS]) {
      const mapped = Object.entries(JOINED).filter(([, t]) => t === target).map(([name]) => name).sort()
      expect(declared(moduleOf(target)).sort(), moduleOf(target)).toEqual(mapped)
    }
  })

  it('puts the request helpers and the error class in http', () => {
    for (const name of ['authHeaders', 'handleResponse', 'ApiError']) expect(MAP[name], name).toBe('http')
  })

  it('puts the contract-derived types with the events module, which keeps their type-only contract import, and the two answer types added since with membership, which takes them the same way', () => {
    for (const name of ['ApiTournamentSection', 'ApiSchedule', 'ApiRoundScheduleItem', 'ApiTournamentListItem', 'ApiTournamentDetail']) {
      expect(MAP[name], name).toBe('events')
    }
    const contracts = importsOf(moduleOf('events')).filter((i) => i.specifier === '@domain/contracts')
    expect(contracts).toEqual([{ specifier: '@domain/contracts', typeOnly: true, reexport: false }])
    // Membership's answers to the creation endpoints, added since the split, are the contracts' own types.
    for (const name of ['ApiTournamentCreation', 'ApiPayoutRequest']) expect(JOINED[name], name).toBe('membership')
    expect(importsOf(moduleOf('membership')).filter((i) => i.specifier.startsWith('@domain/'))).toEqual([{ specifier: '@domain/contracts', typeOnly: true, reexport: false }])
    const membership = read(moduleOf('membership'))
    expect(membership).toContain("import type { EmailChoicesResponse, PayoutRequestResponse, TournamentCreationResponse, UnsubscribeLinkResponse, UnsubscribeResponse } from '@domain/contracts'")
    expect(membership).toMatch(/export type ApiTournamentCreation = TournamentCreationResponse\b/)
    expect(membership).toMatch(/export type ApiPayoutRequest = PayoutRequestResponse\b/)
    // The club editor's save, added since the split, takes its body and answer from the contracts the same way; the
    // monthly check's three answers (WS09 step 14) come in a second type-only line, so the first stays as it was.
    expect(importsOf(moduleOf('clubs')).filter((i) => i.specifier.startsWith('@domain/'))).toEqual([
      { specifier: '@domain/contracts', typeOnly: true, reexport: false },
      { specifier: '@domain/contracts', typeOnly: true, reexport: false },
    ])
    // The approval call (WS09 step 19) takes its body and answer from the contracts in one type-only line, kept in its own block at the end;
    // the requests' calls (WS16 part 3, change F) take theirs in a second type-only line, in their own block after it.
    expect(importsOf(moduleOf('admin')).filter((i) => i.specifier.startsWith('@domain/'))).toEqual([
      { specifier: '@domain/contracts', typeOnly: true, reexport: false },
      { specifier: '@domain/contracts', typeOnly: true, reexport: false },
    ])
    // The live pages' two reads (WS07) take their answers from the contracts in one type-only line.
    expect(importsOf(moduleOf('live')).filter((i) => i.specifier.startsWith('@domain/'))).toEqual([{ specifier: '@domain/contracts', typeOnly: true, reexport: false }])
    for (const file of MODULES.filter((f) => f !== moduleOf('events') && f !== moduleOf('membership') && f !== moduleOf('clubs') && f !== moduleOf('admin') && f !== moduleOf('scanner') && f !== moduleOf('live'))) {
      expect(importsOf(file).filter((i) => i.specifier.startsWith('@domain/')), file).toEqual([])
    }
    // The scanner (WS15) takes its answers from the contracts in type-only lines too, in each of its files.
    for (const file of filesOf(moduleOf('scanner'))) {
      const domain = importsOf(file).filter((i) => i.specifier.startsWith('@domain/'))
      expect(domain.length, file).toBeGreaterThan(0)
      expect(domain.every((i) => i.specifier === '@domain/contracts' && i.typeOnly), file).toBe(true)
    }
  })

  it('puts the scan call in the scanner area (moved from live), with the RawScan type import and nowhere else', () => {
    // Moved by WS15: the scan call left live for the scanner area, with its type import, and the map followed.
    expect(MAP.scanScoresheet).toBe('scanner')
    const holders = MODULE_FILES.filter((f) => importsOf(f).some((i) => i.specifier === '@/lib/scanner/types'))
    expect(holders).toEqual([moduleOf('scanner')])
    expect(importsOf(moduleOf('scanner')).find((i) => i.specifier === '@/lib/scanner/types')?.typeOnly).toBe(true)
    // Any call that fetches a scan or scoresheet route sits in the scanner, today's and the reading jobs' alike.
    for (const file of MODULE_FILES.filter((f) => f !== moduleOf('scanner'))) {
      expect(read(file), file).not.toMatch(/fetch\(\s*[`'"]\/api\/(scan|scoresheet)/)
    }
    expect(read(moduleOf('scanner'))).toMatch(/fetch\(\s*'\/api\/scan'/)
    expect(read(moduleOf('scanner'))).toMatch(/fetch\(\s*'\/api\/scan\/jobs'/)
  })

  it('keeps the member export helper private to membership, used only there', () => {
    expect(MAP.exportQuery).toBe('membership')
    expect(SNAPSHOT).not.toContain('exportQuery')
    for (const file of MODULES) {
      const uses = (read(file).match(/\bexportQuery\b/g) ?? []).length
      if (file === moduleOf('membership')) expect(uses, file).toBe(3)
      else expect(uses, file).toBe(0)
    }
    expect(read(moduleOf('membership'))).not.toMatch(/export\s+(async\s+)?function\s+exportQuery/)
  })

  it('exports the two request helpers from http by name and from no area module', () => {
    const http = parse(HTTP)
    const lists = http.statements.filter((s): s is ts.ExportDeclaration => ts.isExportDeclaration(s) && !s.moduleSpecifier)
    expect(lists).toHaveLength(1)
    expect((lists[0].exportClause as ts.NamedExports).elements.map((e) => e.name.text)).toEqual(['authHeaders', 'handleResponse'])
    for (const area of AREAS) {
      const text = read(moduleOf(area))
      expect(text, area).not.toMatch(/\b(async\s+)?function\s+(authHeaders|handleResponse)\b/)
    }
  })
})

describe('the modules import in one direction', () => {
  it('only names what a module may import', () => {
    const allowed = (file: string, i: ImportInfo): boolean => {
      if (file === HTTP) return i.specifier === '@/lib/authClient'
      if (i.specifier === '@/lib/http') return !i.typeOnly
      if (i.specifier === '@domain/contracts') return i.typeOnly
      if (i.specifier === '@/lib/scanner/types') return i.typeOnly
      return /^@\/areas\/\w+\/api$/.test(i.specifier) && i.typeOnly && i.specifier !== `@/areas/${file.split('/')[2]}/api`
    }
    const stray = MODULE_FILES.flatMap((file) => importsOf(file).filter((i) => !i.reexport && !allowed(file, i)).map((i) => `${file}: ${i.typeOnly ? 'import type' : 'import'} '${i.specifier}'`))
    expect(stray).toEqual([])
    // A module re-exports nothing but a file of its own folder, whole (the scanner's gamesApi.ts), and that file nothing but contract types, by name.
    for (const file of MODULE_FILES) {
      const reexports = importsOf(file).filter((i) => i.reexport)
      const own = (i: ImportInfo) => MODULES.includes(file) && /^\.\/[\w-]+$/.test(i.specifier) && !i.typeOnly
      const contractTypes = (i: ImportInfo) => !MODULES.includes(file) && i.specifier === '@domain/contracts' && i.typeOnly
      expect(reexports.filter((i) => !own(i) && !contractTypes(i)), file).toEqual([])
    }
    expect(siblingsOf(moduleOf('scanner'))).toEqual(['src/areas/scanner/gamesApi.ts'])
    for (const file of MODULES.filter((f) => f !== moduleOf('scanner'))) expect(importsOf(file).some((i) => i.reexport), file).toBe(false)
  })

  it('never imports the barrel, by alias or by relative path', () => {
    for (const file of MODULE_FILES) {
      for (const i of importsOf(file)) expect(resolveSrc(file, i.specifier), `${file} -> ${i.specifier}`).not.toBe(BARREL)
    }
  })

  it('the area-to-area edges are the documented ones, all type-only, with no cycle', () => {
    const documented: Record<string, string[]> = { events: ['registration', 'live'], membership: ['registration', 'households'], clubs: ['membership'] }
    const edges = new Map<string, string[]>()
    for (const area of AREAS) {
      const to = importsOf(moduleOf(area)).filter((i) => /^@\/areas\/\w+\/api$/.test(i.specifier))
      expect(to.every((i) => i.typeOnly), area).toBe(true)
      edges.set(area, to.map((i) => i.specifier.split('/')[2]))
      for (const target of edges.get(area)!) expect(documented[area] ?? [], `${area} -> ${target}`).toContain(target)
    }
    const state = new Map<string, 'open' | 'done'>()
    const visit = (a: string, path: string[]): void => {
      expect(state.get(a), `cycle: ${[...path, a].join(' -> ')}`).not.toBe('open')
      if (state.get(a) === 'done') return
      state.set(a, 'open')
      for (const next of edges.get(a) ?? []) visit(next, [...path, a])
      state.set(a, 'done')
    }
    for (const area of AREAS) visit(area, [])
  })

  it('has no runtime import cycle through the barrel, the modules or what they import', () => {
    const api = new Set([BARREL, ...MODULES])
    const state = new Map<string, 'open' | 'done'>()
    const cycles: string[] = []
    const visit = (file: string, path: string[]): void => {
      if (state.get(file) === 'done') return
      if (state.get(file) === 'open') {
        const loop = [...path.slice(path.indexOf(file)), file]
        if (loop.some((f) => api.has(f))) cycles.push(loop.join(' -> '))
        return
      }
      state.set(file, 'open')
      for (const i of importsOf(file)) {
        if (i.typeOnly) continue
        const next = resolveSrc(file, i.specifier)
        if (next) visit(next, [...path, file])
      }
      state.set(file, 'done')
    }
    visit(BARREL, [])
    expect(cycles).toEqual([])
    // The walk reached the whole client, and src/lib/authClient beyond it (which fetches src/lib/supabase on demand, so the walk does not follow it).
    for (const file of [HTTP, ...AREAS.map(moduleOf), 'src/lib/authClient.ts']) expect(state.get(file), file).toBe('done')
  })

  it('imports no server code, zod or database package', () => {
    for (const file of [BARREL, ...MODULE_FILES]) {
      for (const i of importsOf(file)) expect(i.specifier, file).not.toMatch(/^(zod|drizzle-orm|hono)|functions\/|\/db\/|schema/)
    }
  })

  it('leaves the area index files as they were: none imports an api module', () => {
    for (const area of AREAS) {
      const index = `src/areas/${area}/index.ts`
      expect(existsSync(join(ROOT, index)), index).toBe(true)
      for (const i of importsOf(index)) {
        expect(resolveSrc(index, i.specifier), `${index} -> ${i.specifier}`).not.toBe(moduleOf(area))
        expect(i.specifier, index).not.toMatch(/\/api$|lib\/http$/)
      }
    }
  })

  it('has no area folder holding an api.ts the map does not know', () => {
    const found = readdirSync(join(ROOT, 'src/areas')).filter((a) => existsSync(join(ROOT, 'src/areas', a, 'api.ts'))).sort()
    expect(found).toEqual([...AREAS].sort())
  })
})

describe('the modules hold declarations only', () => {
  it('has no top-level statement that runs when the module loads', () => {
    for (const file of MODULES) {
      const kinds = parse(file).statements.map((s) => ts.SyntaxKind[s.kind])
      const bad = kinds.filter((k) => !['ImportDeclaration', 'FunctionDeclaration', 'ClassDeclaration', 'InterfaceDeclaration', 'TypeAliasDeclaration', 'ExportDeclaration'].includes(k))
      expect(bad, file).toEqual([])
    }
  })

  it('starts each module with its header comment, then its imports', () => {
    for (const file of MODULES) {
      const text = read(file)
      expect(text.startsWith(`// ${file}\n`), file).toBe(true)
      expect(text, file).toMatch(/\nimport /)
    }
  })
})

describe('calls through the barrel send what they sent before', () => {
  const calls = vi.fn()
  afterEach(() => {
    calls.mockReset()
    vi.unstubAllGlobals()
    session.token = null
  })

  const answer = (body: unknown, status = 200) => {
    calls.mockImplementation(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))
    vi.stubGlobal('fetch', calls)
  }
  const sent = () => {
    const [url, init] = calls.mock.calls[0] as [string, RequestInit | undefined]
    return { url, init: init ?? {}, headers: (init?.headers ?? {}) as Record<string, string> }
  }

  it('reaches the same path from every area, signed in', async () => {
    const api = await import('@/lib/api')
    session.token = 'tok-1'
    const cases: Array<[string, () => Promise<unknown>, string, unknown]> = [
      ['events', () => api.getTournaments(), '/api/tournaments', { tournaments: [] }],
      ['registration', () => api.getTournamentReminderStatus('t1'), '/api/tournaments/t1/remind', { opted_in: true }],
      ['households', () => api.getMyChildren(), '/api/me/children?tournamentId=', { children: [] }],
      ['membership', () => api.getMe(), '/api/me', { member: {}, registrations: [], directedTournaments: [] }],
      ['clubs', () => api.getClubs(), '/api/clubs', { clubs: [] }],
      ['admin', () => api.getMyTickets(), '/api/support', { tickets: [] }],
      ['governance', () => api.getBoardSeats(), '/api/board/seats', { seats: [] }],
      ['scanner', () => api.getScanJob('job-sample/1'), '/api/scan/jobs/job-sample%2F1', { status: 'reading', stage: 'reading', notes: [], gameIds: [] }],
    ]
    for (const [area, call, path, body] of cases) {
      calls.mockClear()
      answer(body)
      await call()
      expect(calls, area).toHaveBeenCalledTimes(1)
      expect(sent().url, area).toBe(path)
    }
  })

  it('sends the bearer token and the JSON content type when signed in, and neither token nor stray header when not', async () => {
    const { getMe } = await import('@/lib/api')
    session.token = 'tok-2'
    answer({ member: {}, registrations: [], directedTournaments: [] })
    await getMe()
    expect(sent().headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok-2' })

    calls.mockClear()
    session.token = null
    answer({ member: {}, registrations: [], directedTournaments: [] })
    await getMe()
    expect(sent().headers).toEqual({ 'Content-Type': 'application/json' })
  })

  it('asks what the member may create and sends a payout request, signed in, to the two paths added since the split', async () => {
    const { getTournamentCreation, requestPayoutAccount, ApiError } = await import('@/lib/api')
    // The contact relay's path (WS09 step 26) and Reply through LCA's (WS09 step 27) are held on their own, so the list
    // of the paths before them reads as it did.
    expect(ADDED.paths).toContain('/api/clubs/*/contact')
    expect(ADDED.paths).toContain('/api/clubs/reply/*')
    // Moved at WS09 step 28: Suggest an update's two paths are held on their own the same way.
    expect(ADDED.paths).toEqual(expect.arrayContaining(['/api/clubs/*/reports', '/api/admin/clubs/*/reports/*']))
    // Moved at WS09 step 30: Mark as handled's path is held on its own too, with Suggest a club's, which ends in /reports.
    // Moved at WS09 step 31: Ask to be its named rep's two paths are held on their own the same way.
    expect(ADDED.paths).toEqual(expect.arrayContaining(['/api/clubs/*/rep-requests', '/api/admin/clubs/*/rep-requests/*']))
    // Moved at WS09 step 36: a club's photos' path is held on its own the same way, with its own case below.
    expect(ADDED.paths).toContain('/api/admin/clubs/*/photos')
    // Moved with Add past members (decision 103): its one path is held on its own the same way.
    expect(ADDED.paths).toContain('/api/admin/members/import')
    // Moved with Names to check (nameParts): its one path is held on its own the same way.
    expect(ADDED.paths).toContain('/api/admin/members/names')
    // Moved with the Not delivered list (decision 107): its two paths are held on their own the same way.
    expect(ADDED.paths).toEqual(expect.arrayContaining(['/api/admin/mail/not-delivered', '/api/admin/mail/not-delivered/clear']))
    // Moved with the lint baseline change: the tournament feed's path, which the pages called with fetch, is held on its own too.
    expect(ADDED.paths).toContain('/api/clearinghouse')
    // Moved with Group email's own stop: its one path is held on its own the same way, with its own case below.
    expect(ADDED.paths).toContain('/api/admin/campaigns/*/stop')
    // Moved with the Email page's letter to chosen people: a waiting letter's schedule, changed or stopped, held on its own too.
    expect(ADDED.paths).toContain('/api/admin/campaigns/*/schedule')
    // Moved with the letter pickers' names-only member search: its one path is held on its own the same way.
    expect(ADDED.paths).toContain('/api/admin/mail/people-search')
    // Moved with a director's publish of a round (WS07, WS08): its one path is held on its own the same way.
    expect(ADDED.paths).toContain('/api/admin/tournaments/*/rounds/*/publish')
    // Moved with the scanner's reading jobs and saved games (WS15): the paths the scanner's module fetches are held on their own the same way.
    const scannerPaths = filesOf(moduleOf('scanner')).flatMap((f) => [...read(f).matchAll(/fetch\(\s*[`'"](\/api\/[^`'"?]*)/g)].map((m) => m[1].replace(/\$\{[^}]*\}/g, '*').replace(/\/$/, '')))
    expect(ADDED.paths).toEqual(expect.arrayContaining(['/api/scan/jobs', '/api/scan/jobs/*']))
    // Moved with the News rebuild (WS10): Content › News's four paths and the results index's one are held on their own the same way.
    expect(ADDED.paths).toEqual(expect.arrayContaining(['/api/admin/news', '/api/admin/news/*/promote', '/api/admin/news/*/hide', '/api/admin/news/*/unhide', '/api/results']))
    // Moved with result reports (WS07): the three paths the live module's report calls fetch are held on their own.
    const reportPaths = ['/api/tournaments/*/games/*/report', '/api/admin/tournaments/*/games/*/confirm', '/api/admin/tournaments/*/reports']
    expect(ADDED.paths).toEqual(expect.arrayContaining(reportPaths))
    // Moved with the second path for card payments: the event page's payment check and the admin's two calls are held on their own.
    const paymentCheckPaths = ['/api/tournaments/*/payment-check', '/api/admin/payments-attention', '/api/admin/payments-attention/check']
    expect(ADDED.paths).toEqual(expect.arrayContaining(paymentCheckPaths))
    expect([...ADDED.paths].filter((p) => !scannerPaths.includes(p) && !reportPaths.includes(p) && !paymentCheckPaths.includes(p) && !p.startsWith('/api/admin/news') && p !== '/api/results' && p !== '/api/clubs/*/contact' && p !== '/api/clubs/reply/*' && !p.endsWith('/reports') && !p.endsWith('/reports/*') && p !== '/api/admin/club-reports/*' && !p.includes('/rep-requests') && p !== '/api/admin/clubs/*/photos' && p !== '/api/admin/members/import' && p !== '/api/admin/members/names' && p !== '/api/clearinghouse' && p !== '/api/events' && p !== '/api/events/partner/*' && !p.startsWith('/api/admin/mail/not-delivered') && p !== '/api/admin/campaigns/*/stop' && p !== '/api/admin/campaigns/*/schedule' && p !== '/api/admin/mail/people-search' && p !== '/api/admin/queue' && p !== '/api/admin/meeting' && p !== '/api/meeting' && !p.startsWith('/api/admin/automations') && p !== '/api/admin/tournaments/*/rounds/*/publish').sort()).toEqual([
      '/api/admin/clubs/*/confirm', '/api/admin/clubs/monthly-check', '/api/admin/control-room', '/api/admin/household-orders', '/api/admin/household-orders/*/release', '/api/admin/household-orders/*/settle', '/api/admin/mail/announce-requests', '/api/admin/mail/newsletter', '/api/admin/mail/newsletter/issue',
      '/api/admin/mail/newsletter/issue/schedule', '/api/admin/mail/newsletter/issue/send', '/api/admin/mail/newsletter/issue/start', '/api/admin/mail/newsletter/issues', '/api/admin/mail/newsletter/picture', '/api/admin/mail/newsletter/stop', '/api/admin/mail/newsletter/templates', '/api/admin/mail/newsletter/test',
      '/api/admin/tournaments/*/approval', '/api/admin/tournaments/*/cancel', '/api/clubs/*/page', '/api/clubs/confirm/*', '/api/live/now', '/api/mail/preferences/*', '/api/mail/unsubscribe/*', '/api/me/follows', '/api/me/media-manager', '/api/me/payout-request', '/api/me/tournament-creation', '/api/membership/status-email', '/api/registrations/household', '/api/registrations/household/*', '/api/tournaments/*/live', '/api/workspace/region',
    ])
    session.token = 'tok-5'
    const grant = { grant: 'standing_director', canCreate: true, canChargeFees: true, clubId: null }
    answer(grant)
    expect(await getTournamentCreation()).toEqual(grant)
    expect(sent().url).toBe('/api/me/tournament-creation')
    expect(sent().init.method).toBeUndefined()
    expect(sent().init.body).toBeUndefined()
    expect(sent().headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok-5' })

    const ticket = { ticket: { id: 'k1', kind: 'payout_request', status: 'open' }, created: true }
    for (const [tournamentId, body] of [['t1', '{"tournamentId":"t1"}'], [null, '{"tournamentId":null}'], [undefined, '{}']] as const) {
      calls.mockClear()
      answer(ticket, 201)
      expect(await requestPayoutAccount(tournamentId), String(tournamentId)).toEqual(ticket)
      expect(sent().url).toBe('/api/me/payout-request')
      expect(sent().init.method).toBe('POST')
      expect(sent().init.body, String(tournamentId)).toBe(body)
      expect(sent().headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok-5' })
    }

    // A refusal reads as ApiError with the server's words, as every call's does.
    answer({ error: 'Not available yet.' }, 403)
    const refused = await requestPayoutAccount().then(() => null, (e: unknown) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused).toMatchObject({ message: 'Not available yet.', status: 403 })
  })

  it('stops a Group email campaign at the path added with its stop, signed in, its id written into the path', async () => {
    const { stopCampaign, ApiError } = await import('@/lib/api')
    session.token = 'tok-9'
    answer({ stopped: 30, sent: 12 })
    expect(await stopCampaign('campaign-sample/one')).toEqual({ stopped: 30, sent: 12 })
    expect(sent().url).toBe('/api/admin/campaigns/campaign-sample%2Fone/stop')
    expect(sent().init.method).toBe('POST')
    expect(sent().init.body).toBeUndefined()
    expect(sent().headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok-9' })
    // A refusal reads as ApiError with the server's words.
    answer({ error: 'This email is not sending now, so there is nothing to stop.' }, 409)
    const refused = await stopCampaign('campaign-sample').then(() => null, (e: unknown) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused).toMatchObject({ message: 'This email is not sending now, so there is nothing to stop.', status: 409 })
  })

  it('lists, adds, saves and removes a club\'s photos at the path added at WS09 step 36, signed in', async () => {
    const { addClubPhoto, getClubPhotos, removeClubPhoto, saveClubPhotos } = await import('@/lib/api')
    session.token = 'tok-7'
    const photos = { photos: [{ id: 1, url: '/api/clubs/example-chess-club/photos/1', caption: 'Two players at a board' }] }

    answer(photos)
    expect(await getClubPhotos('example-chess-club')).toEqual(photos)
    expect(sent().url).toBe('/api/admin/clubs/example-chess-club/photos')
    expect(sent().init.method).toBeUndefined()
    expect(sent().headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok-7' })

    calls.mockClear()
    answer(photos)
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
    await addClubPhoto('example-chess-club', jpeg, 'Two players & a board')
    expect(sent().url).toBe('/api/admin/clubs/example-chess-club/photos?caption=Two%20players%20%26%20a%20board')
    expect(sent().init.method).toBe('POST')
    expect(sent().init.body).toBe(jpeg)
    expect(sent().headers).toEqual({ 'Content-Type': 'image/jpeg', Authorization: 'Bearer tok-7' })

    calls.mockClear()
    answer(photos)
    await saveClubPhotos('example-chess-club', { photos: [{ id: 1, caption: 'Two players at a board' }] })
    expect(sent().init.method).toBe('PATCH')
    expect(sent().init.body).toBe('{"photos":[{"id":1,"caption":"Two players at a board"}]}')

    calls.mockClear()
    answer({ photos: [] })
    expect(await removeClubPhoto('example-chess-club', 1)).toEqual({ photos: [] })
    expect(sent().url).toBe('/api/admin/clubs/example-chess-club/photos')
    expect(sent().init.method).toBe('DELETE')
    expect(sent().init.body).toBe('{"id":1}')
  })

  it('reads the tournament list signed out, as every page has, and signed in only when asked', async () => {
    const { getTournaments } = await import('@/lib/api')
    session.token = 'tok-6'
    answer({ tournaments: [{ id: 't1' }] })
    expect(await getTournaments()).toEqual([{ id: 't1' }])
    expect(calls.mock.calls[0]).toEqual(['/api/tournaments'])

    calls.mockClear()
    answer({ tournaments: [] })
    await getTournaments({ signedIn: false })
    expect(calls.mock.calls[0]).toEqual(['/api/tournaments'])

    calls.mockClear()
    answer({ tournaments: [] })
    await getTournaments({ signedIn: true })
    expect(sent().url).toBe('/api/tournaments')
    expect(sent().headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer tok-6' })
  })

  it('sends a scan as a POST of the photo with its own content type and the token', async () => {
    const { scanScoresheet } = await import('@/lib/api')
    session.token = 'tok-3'
    answer({ scan: { rows: [] }, scansLeftToday: 4 })
    const photo = new Blob(['x'], { type: 'image/png' })
    const result = await scanScoresheet(photo)
    expect(result).toEqual({ scan: { rows: [] }, scansLeftToday: 4 })
    const { url, init, headers } = sent()
    expect(url).toBe('/api/scan')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(photo)
    expect(headers).toEqual({ 'Content-Type': 'image/png', Authorization: 'Bearer tok-3' })
  })

  it('builds the member export query in membership: type, who, children, then the list format', async () => {
    const { adminExportEmailList, adminExportMembers } = await import('@/lib/api')
    session.token = 'tok-4'
    answer('a@x.org\n\nb@x.org\n')
    expect(await adminExportEmailList({ type: 'full', who: 'lapsed', children: true })).toEqual(['a@x.org', 'b@x.org'])
    expect(sent().url).toBe('/api/admin/members/export?type=emails&who=lapsed&children=1&format=list')

    calls.mockClear()
    calls.mockImplementation(async () => new Response('csv', { status: 200, headers: { 'Content-Disposition': 'attachment; filename="m.csv"', 'X-Row-Count': '7' } }))
    vi.stubGlobal('fetch', calls)
    const file = await adminExportMembers({ type: 'full', who: 'current' })
    expect(sent().url).toBe('/api/admin/members/export?type=full&who=current')
    expect(file.filename).toBe('m.csv')
    expect(file.count).toBe(7)
  })

  it('throws ApiError with the server message and status, the same class from the barrel and from http', async () => {
    const barrel = await import('@/lib/api')
    const http = await import('@/lib/http')
    expect(barrel.ApiError).toBe(http.ApiError)
    answer({ error: 'Sign in again.' }, 401)
    const failure = await barrel.getMe().then(() => null, (e: unknown) => e)
    expect(failure).toBeInstanceOf(http.ApiError)
    expect(failure).toBeInstanceOf(Error)
    expect(failure).toMatchObject({ name: 'ApiError', message: 'Sign in again.', status: 401 })
  })

  it('names the status when a failure has no error field or is not JSON, and says so when a good answer is not JSON', async () => {
    const { getClubs, ApiError } = await import('@/lib/api')
    answer({}, 500)
    await expect(getClubs()).rejects.toMatchObject({ message: 'Request failed (500)', status: 500 })
    answer('<html>Bad gateway</html>', 502)
    const gateway = await getClubs().catch((e: unknown) => e)
    expect(gateway).toBeInstanceOf(ApiError)
    expect(gateway).toMatchObject({ message: 'Request failed (502)', status: 502 })
    answer('<html>Hello</html>', 200)
    await expect(getClubs()).rejects.toMatchObject({ message: 'The server returned an unreadable response.', status: 200 })
  })

  it('does not put the private helpers on the barrel', async () => {
    const barrel: Record<string, unknown> = await import('@/lib/api')
    for (const name of ['authHeaders', 'handleResponse', 'exportQuery']) expect(barrel[name], name).toBeUndefined()
  })
})

describe('a bundle of the barrel', () => {
  /** Every folder the case makes under the system's temporary folder, removed when it is done. */
  const TEMP_FOLDERS: string[] = []
  afterAll(() => {
    for (const dir of TEMP_FOLDERS.splice(0)) rmSync(dir, { recursive: true, force: true })
  }, 60_000)

  it('has no circular-import warning, no zod, and carries the calls of all nine areas', async () => {
    const work = mkdtempSync(join(tmpdir(), 'api-bundle-'))
    TEMP_FOLDERS.push(work)
    const src = join(work, 'src')
    const out = join(work, 'assets')
    mkdirSync(src, { recursive: true })
    const page = join(src, 'page.ts')
    writeFileSync(page, "export * from '@/lib/api'\n")
    const warnings: Array<{ code?: string; message: string }> = []
    await build({
      configFile: false,
      logLevel: 'silent',
      root: src,
      resolve: { alias: { '@domain': join(ROOT, 'domain'), '@': join(ROOT, 'src') } },
      build: {
        outDir: out,
        emptyOutDir: true,
        minify: true,
        lib: { entry: page, formats: ['es'], fileName: () => 'page.js' },
        rollupOptions: { onwarn: (w) => warnings.push({ code: w.code, message: w.message }) },
      },
    })
    expect(warnings.filter((w) => w.code === 'CIRCULAR_DEPENDENCY')).toEqual([])
    expect(findZod(out)).toEqual([])
    const code = readFileSync(join(out, 'page.js'), 'utf8')
    for (const path of ['/api/tournaments', '/api/me/children', '/api/me', '/api/clubs', '/api/support', '/api/board/seats', '/api/scan', '/api/scan/jobs']) {
      expect(code, path).toContain(path)
    }
    expect(code).toContain('ApiError')
  }, 60_000)
})
