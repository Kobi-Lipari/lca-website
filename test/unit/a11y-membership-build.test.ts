// The Membership and Give build of the browser tests (WS12), checked without a browser: test/a11y/global-setup.ts gives
// it an entry of its own, the a11y-on build's switches and newMembership, on a port, an inspector port and a database of
// its own; playwright.config.ts gives it a project that runs test/a11y/give-membership-*.spec.ts and nothing else, and
// starts its server only when the project is asked for. The app itself keeps newMembership off. Nothing here starts a
// server or a browser.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_MEMBERSHIP_VARIANT, A11Y_PERSIST, A11Y_VARIANTS } from '../a11y/global-setup'

const ROOT = resolve(__dirname, '../..')
const A11Y = join(ROOT, 'test/a11y')

interface Project { name: string; testMatch?: RegExp[]; testIgnore?: RegExp[]; use?: { baseURL?: string } }
interface Config { projects: Project[]; webServer: Array<{ url: string; cwd: string }> }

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
const own = specs.filter((f) => /give-membership-[^/]*\.spec\.ts$/.test(f))
// The button rule's two specs read /join here, the one page only this build draws as the site has it (test/a11y/public-pages.ts).
const buttonRule = specs.filter((f) => /(one-gold|links-underlined)\.spec\.ts$/.test(f))

describe('the Membership and Give build', () => {
  it('is a build of its own, the a11y-on build\'s switches, newMembership and joinPath, nothing else', () => {
    const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!
    // joinPath, the guided join and renew path the Membership page's Join leads into, is read on this build too.
    expect(A11Y_MEMBERSHIP_VARIANT.flags).toBe(`${on.flags},newMembership,joinPath`)
    expect(A11Y_ALL_VARIANTS.at(-3)).toBe(A11Y_MEMBERSHIP_VARIANT)
  })

  it('has its own folder, port, inspector port and database, shared with no other build', () => {
    const { dist, port, inspectorPort, persist } = A11Y_MEMBERSHIP_VARIANT
    expect([dist, port, inspectorPort, persist]).toEqual(['dist-a11y-membership', 8814, 9244, `${A11Y_PERSIST}/membership`])
    for (const v of A11Y_ALL_VARIANTS.filter((x) => x !== A11Y_MEMBERSHIP_VARIANT)) {
      expect(v.dist).not.toBe(dist)
      expect(v.port).not.toBe(port)
      expect(v.inspectorPort).not.toBe(inspectorPort)
      expect(v.persist).not.toBe(persist)
    }
  })

  it('has its own spec file, which its project runs and nothing else, and a11y-on and a11y-off skip', async () => {
    expect(own.length).toBeGreaterThanOrEqual(1)
    const { projects } = await configFor('a11y-on,a11y-off,a11y-membership')
    const project = projects.find((p) => p.name === 'a11y-membership')!
    expect(specs.filter((f) => runs(project, f)).sort()).toEqual([...own, ...buttonRule].sort())
    expect(project.use?.baseURL).toBe('http://127.0.0.1:8814')
    for (const name of ['a11y-on', 'a11y-off']) {
      const other = projects.find((p) => p.name === name)!
      for (const file of own) expect(runs(other, file), `${name} runs ${file}`).toBe(false)
    }
  })

  it('starts its server only when its project is asked for, and is on the test:a11y script', async () => {
    expect((await configFor('a11y-on,a11y-off')).webServer.map((s) => s.url)).not.toContain('http://127.0.0.1:8814/')
    const asked = (await configFor('a11y-on,a11y-off,a11y-membership')).webServer.find((s) => s.url === 'http://127.0.0.1:8814/')
    expect(asked?.cwd).toBe(ROOT)
    const script = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts['test:a11y']
    expect(script).toContain('--project=a11y-membership')
  })
})
