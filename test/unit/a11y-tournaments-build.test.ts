// The new Tournaments page's browser-test build, checked without a browser: test/a11y/global-setup.ts gives it its own
// entry (the a11y-on build's switches and newTournaments, nothing else), on a port, an inspector port and a database of
// its own; playwright.config.ts gives it a project that runs the page's own spec file and the scopes spec, and no other
// project runs the page's own file. The app ships the switch on, so this build is the a11y-on build plus a switch that is already on, kept for the page's own spec file.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_PERSIST, A11Y_TOURNAMENTS_VARIANT, A11Y_VARIANTS } from '../a11y/global-setup'

const ROOT = resolve(__dirname, '../..')
const A11Y = join(ROOT, 'test/a11y')

interface Project { name: string; testMatch?: RegExp[]; testIgnore?: RegExp[]; use?: { baseURL?: string } }
interface Server { command: string; url: string }
interface Config { projects: Project[]; webServer: Server[] }

const saved = process.env.LCA_PW_PROJECTS
beforeEach(() => vi.resetModules())
afterEach(() => {
  if (saved === undefined) delete process.env.LCA_PW_PROJECTS
  else process.env.LCA_PW_PROJECTS = saved
})

async function configFor(projects: string): Promise<Config> {
  vi.resetModules()
  process.env.LCA_PW_PROJECTS = projects
  return (await import('../../playwright.config')).default as unknown as Config
}

const runs = (project: Project, file: string) =>
  (project.testMatch ?? []).some((re) => re.test(file)) && !(project.testIgnore ?? []).some((re) => re.test(file))

describe('the tournaments build', () => {
  it('turns on the a11y-on build\'s switches and newTournaments, nothing else', () => {
    const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!
    expect(A11Y_TOURNAMENTS_VARIANT.flags).toBe(`${on.flags},newTournaments`)
  })

  it('has a folder, port, inspector port and database of its own', () => {
    expect([A11Y_TOURNAMENTS_VARIANT.dist, A11Y_TOURNAMENTS_VARIANT.port, A11Y_TOURNAMENTS_VARIANT.inspectorPort, A11Y_TOURNAMENTS_VARIANT.persist])
      .toEqual(['dist-a11y-tournaments', 8812, 9242, `${A11Y_PERSIST}/tournaments`])
    for (const key of ['dist', 'port', 'inspectorPort', 'persist'] as const) {
      expect(new Set(A11Y_ALL_VARIANTS.map((v) => v[key])).size, key).toBe(A11Y_ALL_VARIANTS.length)
    }
  })

  it('has the switch on in the app itself, so the build names it only as the a11y-on build\'s own lists do', () => {
    expect(readFileSync(join(ROOT, 'src/lib/features.ts'), 'utf8')).toMatch(/^ {2}newTournaments: true,$/m)
  })

  it('runs the page\'s own spec on its project alone, and the scopes spec on it as well as on the a11y-on build', async () => {
    const config = await configFor('a11y-tournaments,a11y-on,a11y-off')
    const project = (name: string) => config.projects.find((p) => p.name === name)!
    const own = join(A11Y, 'tournaments-new.spec.ts')
    const scopes = join(A11Y, 'scopes.spec.ts')
    expect(runs(project('a11y-tournaments'), own)).toBe(true)
    expect(runs(project('a11y-tournaments'), scopes)).toBe(true)
    expect(runs(project('a11y-tournaments'), join(A11Y, 'home.spec.ts'))).toBe(false)
    for (const other of config.projects.filter((p) => p.name.startsWith('a11y') && p.name !== 'a11y-tournaments')) expect(runs(other, own), other.name).toBe(false)
    expect(runs(project('a11y-on'), scopes)).toBe(true)
    expect(project('a11y-tournaments').use?.baseURL).toBe('http://127.0.0.1:8812')
  })

  it('starts its server only when its project is asked for', async () => {
    expect((await configFor('a11y-on')).webServer.some((s) => s.url.includes(':8812'))).toBe(false)
    const asked = await configFor('a11y-tournaments')
    expect(asked.webServer.find((s) => s.url.includes(':8812'))?.command).toContain('pages dev dist-a11y-tournaments')
  })
})
