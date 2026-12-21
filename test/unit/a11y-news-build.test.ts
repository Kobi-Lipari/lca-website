// The News build of the browser tests (the new News page and the results index), checked without a browser:
// test/a11y/global-setup.ts gives the eighth build its own entry, the a11y-on build's switches and newNews, on a port,
// an inspector port and a database of its own, served from the tree's functions/ like the first two; playwright.config.ts
// gives it a project that runs the News pages' own spec files (test/a11y/news-*.spec.ts) and nothing else, and starts its
// server only when the project is asked for. Its database holds the shared seed and then scripts/seed/news-fixtures.sql. newNews is on in the app now, so the build's naming it changes nothing. Nothing here starts a server or a browser.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_ALL_VARIANTS, A11Y_NEWS_VARIANT, A11Y_PERSIST, A11Y_VARIANTS } from '../a11y/global-setup'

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
const newsSpecs = specs.filter((f) => /news-[^/]*\.spec\.ts$/.test(f))

describe('the News build', () => {
  it('is a build of its own, the a11y-on build\'s switches and newNews, nothing else', () => {
    const on = A11Y_VARIANTS.find((v) => v.name === 'a11y-on')!
    expect(A11Y_NEWS_VARIANT.flags).toBe(`${on.flags},newNews`)
    // The live pages build and the follow star's (WS07) come after it.
    expect(A11Y_ALL_VARIANTS.at(-6)).toBe(A11Y_NEWS_VARIANT)
  })

  it('has its own folder, port, inspector port and database, shared with no other build', () => {
    const { dist, port, inspectorPort, persist } = A11Y_NEWS_VARIANT
    expect([dist, port, inspectorPort, persist]).toEqual(['dist-a11y-news', 8810, 9240, `${A11Y_PERSIST}/news`])
    for (const v of A11Y_ALL_VARIANTS.filter((x) => x !== A11Y_NEWS_VARIANT)) {
      expect(v.dist).not.toBe(dist)
      expect(v.port).not.toBe(port)
      expect(v.inspectorPort).not.toBe(inspectorPort)
      expect(v.persist).not.toBe(persist)
    }
    // Its server runs from its own copy of functions/ with ORG_NEWS_ON set, as test/unit/a11y-org-news-build.test.ts holds.
    expect(A11Y_NEWS_VARIANT.serveFrom).toBe(`${A11Y_PERSIST}/org-news-news-server`)
  })

  it('has its own spec files, and its project runs them and nothing else', async () => {
    expect(newsSpecs.length).toBeGreaterThanOrEqual(2)
    const { projects } = await configFor('a11y-on,a11y-off,a11y-news')
    const news = projects.find((p) => p.name === 'a11y-news')!
    // Its own files, and the layout shift guard, which each of four builds runs for its own page.
    expect(specs.filter((f) => runs(news, f)).sort()).toEqual([...newsSpecs, ...specs.filter((f) => /cls-guard\.spec\.ts$/.test(f))].sort())
    expect(news.use?.baseURL).toBe('http://127.0.0.1:8810')
  })

  it('keeps its spec files out of a11y-on and a11y-off', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-news')
    for (const name of ['a11y-on', 'a11y-off']) {
      const project = projects.find((p) => p.name === name)!
      for (const file of newsSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
    }
  })

  it('loads the News seed after the shared one, into its own database alone', () => {
    expect(A11Y_NEWS_VARIANT.extraSeeds).toEqual(['scripts/seed/news-fixtures.sql'])
    expect(A11Y_ALL_VARIANTS.filter((v) => 'extraSeeds' in v).map((v) => v.name)).toEqual(['a11y-news'])
    const seed = readFileSync(join(ROOT, 'scripts/seed/news-fixtures.sql'), 'utf8')
    // Every link is a made-up one, and it never reaches a post the shared seed owns but to add its two columns' words.
    expect(seed).not.toMatch(/https?:\/\/(?!example\.org)/)
    expect(seed).not.toMatch(/\bDELETE\b/i)
  })

  it('starts its server, from its copy of functions/, only when its project is asked for', async () => {
    expect((await configFor('a11y-on,a11y-off')).webServer.map((s) => s.url)).not.toContain('http://127.0.0.1:8810/')
    const asked = (await configFor('a11y-on,a11y-off,a11y-news')).webServer.find((s) => s.url === 'http://127.0.0.1:8810/')
    expect(asked?.cwd).toBe(join(ROOT, A11Y_NEWS_VARIANT.serveFrom!))
  })

  it('is on the test:a11y script', () => {
    const script = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts['test:a11y']
    expect(script).toContain('--project=a11y-news')
  })
})
