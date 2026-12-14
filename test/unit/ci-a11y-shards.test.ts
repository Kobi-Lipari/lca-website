// The browser accessibility suite in CI, split across parts that run side by side, checked without a browser: every
// build of test/a11y/global-setup.ts is in exactly one part, a project split by --shard has every one of its shards,
// the check a merge waits for keeps its name and passes only when every part passed, and the setup builds only the
// builds a part asks for. Nothing here starts a server, a build or a browser.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_CLUBS_VARIANT, selectedVariants, variantsToBuild } from '../a11y/global-setup'

const ROOT = resolve(__dirname, '../..')
const CI = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')
const ALL = A11Y_ALL_VARIANTS.map((v) => v.name as string)

interface Part { part: string; projects: string[]; shard: string }

/** The matrix entries of the a11y-part job, in order. */
const parts: Part[] = [...CI.matchAll(/^ {10}- part: (.+)\n {12}projects: (.+)\n {12}shard: (.+)$/gm)].map((m) => ({
  part: m[1],
  projects: m[2].split(','),
  shard: m[3] === "''" ? '' : m[3],
}))

/** The lines of one job, from its id to the next job's. */
function job(id: string): string {
  const start = CI.indexOf(`\n  ${id}:\n`)
  expect(start, id).toBeGreaterThan(-1)
  const rest = CI.slice(start + 1)
  const next = rest.slice(1).search(/\n {2}[a-z0-9-]+:\n/)
  return next === -1 ? rest : rest.slice(0, next + 1)
}

describe('the accessibility parts in CI', () => {
  it('has ten parts, each with a name of its own', () => {
    expect(parts).toHaveLength(10)
    expect(new Set(parts.map((p) => p.part)).size).toBe(parts.length)
  })

  it('tests every build in exactly one part, a build split by --shard in every one of its shards', () => {
    const shared = parts.filter((p) => p.shard === '').flatMap((p) => p.projects)
    const split = parts.filter((p) => p.shard !== '')
    for (const p of split) expect(p.projects, p.part).toHaveLength(1)
    const splitNames = [...new Set(split.map((p) => p.projects[0]))]
    for (const name of splitNames) {
      const shards = split.filter((p) => p.projects[0] === name).map((p) => p.shard)
      const n = shards.length
      expect(shards, name).toEqual(Array.from({ length: n }, (_, i) => `${i + 1}/${n}`))
    }
    expect(new Set(shared).size, 'a build in two parts').toBe(shared.length)
    expect(shared.filter((name) => splitNames.includes(name)), 'a build both split and shared').toEqual([])
    expect([...shared, ...splitNames].sort()).toEqual([...ALL].sort())
  })

  it('splits the two biggest projects, a11y-on in four and a11y-off in two', () => {
    expect(parts.filter((p) => p.projects[0] === 'a11y-on').map((p) => p.shard)).toEqual(['1/4', '2/4', '3/4', '4/4'])
    expect(parts.filter((p) => p.projects[0] === 'a11y-off').map((p) => p.shard)).toEqual(['1/2', '2/2'])
  })

  it('runs each part on pull requests, lets every part finish, and passes its builds to the setup and to Playwright', () => {
    const part = job('a11y-part')
    expect(part).toContain("    name: Accessibility part (${{ matrix.part }})\n")
    expect(part).toContain("    if: github.event_name == 'pull_request'\n")
    expect(part).toContain('      fail-fast: false\n')
    expect(part).toContain('          LCA_PW_PROJECTS: ${{ matrix.projects }}\n')
    expect(part).toContain('          SHARD: ${{ matrix.shard }}\n')
    expect(part).toContain('          node --no-warnings --experimental-strip-types test/a11y/global-setup.ts\n')
    expect(part).toContain('for name in "${names[@]}"; do args+=("--project=$name"); done')
    expect(part).toContain('if [ -n "$SHARD" ]; then args+=("--shard=$SHARD"); fi')
    expect(part).toContain('          npx playwright test "${args[@]}"\n')
    // No retries, no skipping, no other filter on which tests run.
    expect(part).not.toMatch(/--retries|--grep|--last-failed|--only-changed|continue-on-error/)
    // Each part keeps its own report under a name of its own.
    expect(part).toContain('          name: playwright-report-${{ strategy.job-index }}\n')
  })

  it('keeps the check a merge waits for under its name, passing only when every part passed', () => {
    const final = job('a11y')
    expect(final).toContain('    name: Accessibility (Playwright and axe)\n')
    expect(final).toContain("    if: always() && github.event_name == 'pull_request'\n")
    expect(final).toContain('    needs: a11y-part\n')
    expect(final).toContain('          PARTS: ${{ needs.a11y-part.result }}\n')
    expect(final).toContain('          test "$PARTS" = success\n')
    // The merge script looks for the name as a substring, so no part's name may hold it.
    expect(CI.match(/Accessibility \(Playwright and axe\)/g)).toHaveLength(1)
    for (const p of parts) expect(`Accessibility part (${p.part})`).not.toContain('Accessibility (Playwright and axe)')
    expect(job('check')).toContain('    name: Build and test\n')
  })

  it('still runs every project in npm run test:a11y on a machine', () => {
    const script = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts['test:a11y']
    expect([...script.matchAll(/--project=([a-z0-9-]+)/g)].map((m) => m[1]).sort()).toEqual([...ALL].sort())
  })
})

describe('which builds the setup makes', () => {
  it('makes every build when no project is named, all are, or a name holds a *', () => {
    expect(selectedVariants(undefined)).toEqual([...A11Y_ALL_VARIANTS])
    expect(selectedVariants('')).toEqual([...A11Y_ALL_VARIANTS])
    expect(selectedVariants('all')).toEqual([...A11Y_ALL_VARIANTS])
    expect(selectedVariants('a11y-*')).toEqual([...A11Y_ALL_VARIANTS])
  })

  it('makes the databases of the builds named alone, in the order of the list of builds', () => {
    expect(selectedVariants('a11y-tournaments,a11y-clubs').map((v) => v.name)).toEqual(['a11y-clubs', 'a11y-tournaments'])
    expect(selectedVariants('a11y-seal-event').map((v) => v.name)).toEqual(['a11y-seal-event'])
    expect(selectedVariants('a11y-email,e2e-preview').map((v) => v.name)).toEqual(['a11y-email'])
  })

  it('stops for a name that is no build, and for a list that names none', () => {
    expect(() => selectedVariants('a11y-onn')).toThrow(/a11y-onn, which is no accessibility build/)
    expect(() => selectedVariants('e2e-preview')).toThrow(/names no accessibility build/)
  })

  it('builds the sites of the builds named, and a11y-on and a11y-off together, as builds.spec.ts compares the two', () => {
    const names = (list: string) => variantsToBuild(selectedVariants(list)).map((v) => v.name)
    expect(names('a11y-on')).toEqual(['a11y-on', 'a11y-off'])
    expect(names('a11y-off')).toEqual(['a11y-on', 'a11y-off'])
    expect(names('a11y-clubs,a11y-tournaments')).toEqual(['a11y-clubs', 'a11y-tournaments'])
    expect(names('all')).toEqual(ALL)
  })

  it('gives a database to each build it makes, and makes the clubs server only when the clubs build is asked for', () => {
    const setup = readFileSync(join(ROOT, 'test/a11y/global-setup.ts'), 'utf8')
    expect(setup).toContain('  const built = variantsToBuild(chosen)\n')
    expect(setup).toContain('  for (const variant of built) buildDatabase(variant)\n')
    expect(setup).toContain('  if (chosen.includes(A11Y_CLUBS_VARIANT)) makeClubsServer()\n')
    expect(selectedVariants('a11y-clubs')).toContain(A11Y_CLUBS_VARIANT)
  })
})

describe('which servers a part starts', () => {
  const saved = process.env.LCA_PW_PROJECTS
  beforeEach(() => vi.resetModules())
  afterEach(() => {
    if (saved === undefined) delete process.env.LCA_PW_PROJECTS
    else process.env.LCA_PW_PROJECTS = saved
  })

  async function serversFor(projects: string): Promise<string[]> {
    vi.resetModules()
    process.env.LCA_PW_PROJECTS = projects
    const config = (await import('../../playwright.config')).default as unknown as { webServer: Array<{ url: string }> }
    return config.webServer.map((s) => s.url)
  }

  it('starts the servers of its own builds and no other, a11y-on and a11y-off together, as signed-in-edges.spec.ts visits the other', async () => {
    const pair = ['a11y-on', 'a11y-off']
    for (const p of parts) {
      const asks = (name: string) => p.projects.includes(name) || (pair.includes(name) && p.projects.some((asked) => pair.includes(asked)))
      const ports = A11Y_ALL_VARIANTS.filter((v) => asks(v.name)).map((v) => `http://127.0.0.1:${v.port}/`)
      expect(await serversFor(p.projects.join(',')), p.part).toEqual(ports)
    }
  })

  it('starts every server when every accessibility project is asked for, as npm run test:a11y does', async () => {
    expect(await serversFor(ALL.join(','))).toEqual(A11Y_ALL_VARIANTS.map((v) => `http://127.0.0.1:${v.port}/`))
  })
})
