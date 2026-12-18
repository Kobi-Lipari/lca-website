// The Seal Left header builds of the browser tests, checked without a browser: test/a11y/global-setup.ts gives the
// fifth and sixth builds their own entries (the a11y-on build's switches and pageHeaderSeal, and the same with
// newEventPage), each on a port, an inspector port and a database of its own; playwright.config.ts gives them projects
// that run the header's own spec files (test/a11y/seal-*.spec.ts) and nothing else. The app keeps both switches off.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_PERSIST, A11Y_SEAL_EVENT_VARIANT, A11Y_SEAL_VARIANT, A11Y_VARIANTS } from '../a11y/global-setup'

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

const specs = readdirSync(A11Y).filter((f) => /\.spec\.ts$/.test(f)).map((f) => join(A11Y, f))
const sealSpecs = specs.filter((f) => /seal-[^/]*\.spec\.ts$/.test(f))

describe('the seal builds', () => {
  it('are the fifth and sixth entries, after the four that keep their names', () => {
    expect(A11Y_VARIANTS.map((v) => v.name)).toEqual(['a11y-on', 'a11y-off'])
    expect(A11Y_ALL_VARIANTS.slice(5, 7).map((v) => v.name)).toEqual(['a11y-seal', 'a11y-seal-event'])
  })

  it('turn on the a11y-on build\'s switches and pageHeaderSeal (the second adds newEventPage), nothing else', () => {
    const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!
    expect(A11Y_SEAL_VARIANT.flags).toBe(`${on.flags},pageHeaderSeal`)
    expect(A11Y_SEAL_EVENT_VARIANT.flags).toBe(`${on.flags},pageHeaderSeal,newEventPage`)
  })

  it('each have a folder, port, inspector port and database of their own', () => {
    expect([A11Y_SEAL_VARIANT.dist, A11Y_SEAL_VARIANT.port, A11Y_SEAL_VARIANT.inspectorPort, A11Y_SEAL_VARIANT.persist]).toEqual(['dist-a11y-seal', 8807, 9237, `${A11Y_PERSIST}/seal`])
    expect([A11Y_SEAL_EVENT_VARIANT.dist, A11Y_SEAL_EVENT_VARIANT.port, A11Y_SEAL_EVENT_VARIANT.inspectorPort, A11Y_SEAL_EVENT_VARIANT.persist]).toEqual(['dist-a11y-seal-event', 8808, 9238, `${A11Y_PERSIST}/seal-event`])
    for (const key of ['dist', 'port', 'inspectorPort', 'persist'] as const) {
      expect(new Set(A11Y_ALL_VARIANTS.map((v) => v[key])).size, key).toBe(A11Y_ALL_VARIANTS.length)
    }
  })

  it('leave pageHeaderSeal and newEventPage on in the app itself', () => {
    const source = readFileSync(join(ROOT, 'src/lib/features.ts'), 'utf8').split('\n')
    expect(source, 'pageHeaderSeal').toContain('  pageHeaderSeal: true,')
    expect(source, 'newEventPage').toContain('  newEventPage: true,')
  })

  it('are ignored by git and by the linter like the other builds', () => {
    for (const dist of ['dist-a11y-seal', 'dist-a11y-seal-event']) {
      expect(readFileSync(join(ROOT, '.gitignore'), 'utf8')).toContain(`${dist}/`)
      expect(readFileSync(join(ROOT, 'eslint.config.js'), 'utf8')).toContain(`'${dist}'`)
    }
  })
})

describe('the seal projects', () => {
  it('run the header\'s own spec files and no other spec, which the other four projects do not run', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs,a11y-email,a11y-seal,a11y-seal-event')
    expect(sealSpecs.length).toBeGreaterThanOrEqual(1)
    for (const name of ['a11y-seal', 'a11y-seal-event']) {
      const project = projects.find((p) => p.name === name)!
      expect(specs.filter((f) => runs(project, f)), name).toEqual(sealSpecs)
    }
    for (const name of ['a11y-on', 'a11y-off', 'a11y-clubs', 'a11y-email']) {
      const project = projects.find((p) => p.name === name)!
      for (const file of sealSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
    }
  })

  it('point at the servers on 8807 and 8808, started only when the project is asked for', async () => {
    const without = await configFor('a11y-on,a11y-off')
    expect(without.webServer.map((s) => s.url)).not.toContain('http://127.0.0.1:8807/')
    expect(without.webServer.map((s) => s.url)).not.toContain('http://127.0.0.1:8808/')
    const { projects, webServer } = await configFor('a11y-seal,a11y-seal-event')
    expect(projects.find((p) => p.name === 'a11y-seal')!.use?.baseURL).toBe('http://127.0.0.1:8807')
    expect(projects.find((p) => p.name === 'a11y-seal-event')!.use?.baseURL).toBe('http://127.0.0.1:8808')
    expect(webServer.find((s) => s.url === 'http://127.0.0.1:8807/')!.command).toContain(`pages dev ${join(ROOT, 'dist-a11y-seal')} `) // by its full path, since its server runs from its copy of functions/
    expect(webServer.find((s) => s.url === 'http://127.0.0.1:8808/')!.command).toContain('pages dev dist-a11y-seal-event ')
  })
})
