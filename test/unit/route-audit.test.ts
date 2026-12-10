// test/unit/route-audit.test.ts
// Guards against this repo's most repeated bug class: the site's API client
// calling a route that no file under functions/ actually serves.
//
// The client is src/lib/api.ts (now a barrel), the shared helpers in
// src/lib/http.ts and each area's src/areas/<area>/api.ts, with the files of
// its folder an area's api.ts re-exports whole (the scanner's gamesApi.ts). The paths found
// across all of them must be the same set as before the client was split
// by area (fixtures/api-fetch-paths.json, taken from the unsplit api.ts),
// with the paths the area modules have called since
// (fixtures/api-added-since-split.json), less the paths no call fetches
// since (that fixture's "removed"), so a file left out of the scan
// cannot drop coverage unnoticed. The split's fixture stays as the split
// left it; a new call adds its path to the second.
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { collectRoutes } from './routes'

const ROOT = join(__dirname, '../..')
const FUNCTIONS_DIR = join(ROOT, 'functions')
const AREAS_DIR = join(ROOT, 'src/areas')
const PATHS_BEFORE_SPLIT = JSON.parse(readFileSync(join(__dirname, 'fixtures/api-fetch-paths.json'), 'utf8')) as string[]
/** What the area modules gained after the split: the paths they call, and the names they export with the module that declares each. */
const ADDED = JSON.parse(readFileSync(join(__dirname, 'fixtures/api-added-since-split.json'), 'utf8')) as { paths: string[]; exports: Record<string, string>; removed: { paths: string[]; exports: string[] } }

/** The files of its own folder an area's api.ts re-exports whole (`export * from './gamesApi'`). */
const siblingsOf = (file: string) =>
  [...readFileSync(join(ROOT, file), 'utf8').matchAll(/^export \* from '\.\/([\w-]+)'/gm)].map((m) => file.replace(/[^/]+$/, `${m[1]}.ts`))

/** Every file of the site's API client, relative to the repository root. */
const API_FILES = [
  'src/lib/api.ts',
  'src/lib/http.ts',
  ...readdirSync(AREAS_DIR)
    .filter((area) => existsSync(join(AREAS_DIR, area, 'api.ts')))
    .flatMap((area) => [`src/areas/${area}/api.ts`, ...siblingsOf(`src/areas/${area}/api.ts`)]),
]

/** Extract '/api/...' fetch paths from a client file; '${expr}' → '*' */
function extractFetchPaths(source: string): string[] {
  const paths = new Set<string>()
  const regex = /fetch\(\s*[`'"](\/api\/[^`'"]*)[`'"]/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(source)) !== null) {
    let path = match[1]
    path = path.split('?')[0] // drop query strings
    path = path.replace(/\$\{[^}]*\}/g, '*') // template exprs → wildcard
    if (path.endsWith('/')) path = path.slice(0, -1)
    if (path) paths.add(path)
  }
  return [...paths]
}

function routeMatches(callSegments: string[], routeSegments: string[]): boolean {
  if (callSegments.length !== routeSegments.length) return false
  return callSegments.every((seg, i) => {
    const route = routeSegments[i]
    const isParam = route.startsWith('[') && route.endsWith(']')
    if (seg === '*') return isParam
    return isParam || seg === route
  })
}

describe('route audit: every API client fetch path has a serving file', () => {
  const routes = collectRoutes(FUNCTIONS_DIR)
  const fetchPaths = [...new Set(API_FILES.flatMap((file) => extractFetchPaths(readFileSync(join(ROOT, file), 'utf-8'))))].sort()

  it('scans the barrel, the shared helpers and all eight area modules', () => {
    // Moved by WS15: the scanner area's api.ts and the gamesApi.ts it re-exports make nine area modules in eleven files.
    expect(API_FILES).toHaveLength(12)
    expect(API_FILES).toEqual(expect.arrayContaining(['src/areas/scanner/api.ts', 'src/areas/scanner/gamesApi.ts']))
  })

  it('found a plausible number of paths (guard against regex rot)', () => {
    expect(fetchPaths.length).toBeGreaterThan(20)
  })

  it('found the same paths as the unsplit api.ts, with the paths added since the split', () => {
    expect(fetchPaths).toEqual([...PATHS_BEFORE_SPLIT, ...ADDED.paths].filter((path) => !ADDED.removed.paths.includes(path)).sort())
    // A path removed since the split is one the unsplit file fetched.
    expect(ADDED.removed.paths.filter((path) => !PATHS_BEFORE_SPLIT.includes(path))).toEqual([])
  })

  it('adds no path the split already had, and none twice', () => {
    expect(ADDED.paths.filter((path) => PATHS_BEFORE_SPLIT.includes(path))).toEqual([])
    expect(new Set(ADDED.paths).size).toBe(ADDED.paths.length)
  })

  for (const path of fetchPaths) {
    it(`${path} is served`, () => {
      const callSegments = path.replace(/^\//, '').split('/') // e.g. ['api','tournaments','*','remind']
      const matched = routes.some((r) => routeMatches(callSegments, r))
      expect(matched, `No file under functions/ serves ${path}`).toBe(true)
    })
  }
})