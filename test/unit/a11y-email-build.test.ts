// The email build of the browser tests (the one Email page's browser test), checked without a browser:
// test/a11y/global-setup.ts gives the fourth build its own entry, the a11y-on build's switches and mailOnePage and
// mailRequestsTab, on a port, an inspector port and a database of its own, served from the tree's functions/ like the
// first two; playwright.config.ts gives it a project that runs the Email page's own spec files
// (test/a11y/email-*.spec.ts) and nothing else, and starts its server only when the project is asked for. The app
// itself keeps both switches off; only this build turns them on. Nothing here starts a server or a browser.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_CLUBS_VARIANT, A11Y_EMAIL_VARIANT, A11Y_PERSIST, A11Y_SERVER_ENV, A11Y_VARIANTS, a11yServerArgs } from '../a11y/global-setup'

const ROOT = resolve(__dirname, '../..')
const A11Y = join(ROOT, 'test/a11y')

interface Project { name: string; testMatch?: RegExp[]; testIgnore?: RegExp[]; use?: { baseURL?: string } }
interface Server { command: string; url: string; cwd: string; env: Record<string, string> }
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
const emailSpecs = specs.filter((f) => /email-[^/]*\.spec\.ts$/.test(f))

describe('the email build', () => {
  it('is a fourth entry beside the other three, which keep their names', () => {
    expect(A11Y_VARIANTS.map((v) => v.name)).toEqual(['a11y-on', 'a11y-off'])
    expect(A11Y_ALL_VARIANTS.map((v) => v.name)).toEqual(['a11y-on', 'a11y-off', 'a11y-clubs', 'a11y-email', 'a11y-home', 'a11y-seal', 'a11y-seal-event', 'a11y-scholastic', 'a11y-tournaments', 'a11y-news', 'a11y-live', 'a11y-follows', 'a11y-membership', 'a11y-masthead', 'a11y-navy'])
  })

  it('is the a11y-on build\'s switches and mailOnePage and mailRequestsTab, nothing else', () => {
    const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!
    expect(A11Y_EMAIL_VARIANT.flags).toBe(`${on.flags},mailOnePage,mailRequestsTab`)
    expect(A11Y_EMAIL_VARIANT.flags.split(',')).toHaveLength(14) // 13 until the a11y-on build took orgNews
  })

  it('has its own folder, port, inspector port and database, inside the setup\'s folder', () => {
    const { dist, port, inspectorPort, persist } = A11Y_EMAIL_VARIANT
    expect([dist, port, inspectorPort, persist]).toEqual(['dist-a11y-email', 8804, 9234, `${A11Y_PERSIST}/email`])
    for (const v of [...A11Y_VARIANTS, A11Y_CLUBS_VARIANT]) {
      expect(v.dist).not.toBe(dist)
      expect(v.port).not.toBe(port)
      expect(v.inspectorPort).not.toBe(inspectorPort)
      expect(v.persist).not.toBe(persist)
    }
    expect('serveFrom' in A11Y_EMAIL_VARIANT).toBe(false)
  })

  it('names both switches although the app itself ships them on, so the build keeps them on if the app turns one off', () => {
    const source = readFileSync(join(ROOT, 'src/lib/features.ts'), 'utf8')
    for (const name of ['mailOnePage', 'mailRequestsTab']) expect(source, name).toMatch(new RegExp(`^  ${name}: true,$`, 'm'))
  })

  it('is ignored by git and by the linter like the other builds', () => {
    expect(readFileSync(join(ROOT, '.gitignore'), 'utf8')).toContain('dist-a11y-email/')
    expect(readFileSync(join(ROOT, 'eslint.config.js'), 'utf8')).toContain("'dist-a11y-email'")
  })
})

describe('the email project', () => {
  it('has the Email page\'s own spec files, and they are the only files it runs', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs,a11y-email')
    expect(emailSpecs.length).toBeGreaterThanOrEqual(1)
    const email = projects.find((p) => p.name === 'a11y-email')!
    expect(readdirSync(A11Y).map((f) => join(A11Y, f)).filter((f) => runs(email, f))).toEqual(emailSpecs)
  })

  it('keeps those specs out of the other three projects, and runs no other spec in this one', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs,a11y-email')
    for (const name of ['a11y-on', 'a11y-off', 'a11y-clubs']) {
      const project = projects.find((p) => p.name === name)!
      for (const file of emailSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
    }
    const email = projects.find((p) => p.name === 'a11y-email')!
    for (const file of specs.filter((f) => !emailSpecs.includes(f))) expect(runs(email, file), file).toBe(false)
  })

  it('points at the server on 8804, started only when the project is asked for, from the tree\'s functions/ with the same bindings', async () => {
    const without = await configFor('a11y-on,a11y-off,a11y-clubs')
    expect(without.webServer.map((s) => s.url)).not.toContain('http://127.0.0.1:8804/')
    const { projects, webServer } = await configFor('a11y-email')
    expect(projects.find((p) => p.name === 'a11y-email')!.use?.baseURL).toBe('http://127.0.0.1:8804')
    const email = webServer.find((s) => s.url === 'http://127.0.0.1:8804/')!
    expect(email.cwd).toBe(ROOT)
    expect(email.command).toContain('pages dev dist-a11y-email')
    expect(email.command).toContain('--port 8804 --inspector-port 9234')
    expect(email.command).toContain('--persist-to .wrangler/a11y/email ')
    expect(email.command.endsWith(a11yServerArgs().join(' '))).toBe(true)
    expect(email.env).toEqual(A11Y_SERVER_ENV)
  })
})
