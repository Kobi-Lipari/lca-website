// The projects and servers of playwright.config.ts once the clubs build is
// a third (WS09 step 24, the browser half), read by importing the config as
// the browser runner does and asking which spec files each project would
// run and which servers a run starts:
//
// - the clubs pages' own spec files (test/a11y/clubs-*.spec.ts) are run by
//   the a11y-clubs project and by neither of the two builds, so each of the
//   two runs exactly the specs it ran before
// - every other spec file is run by both a11y-on and a11y-off and never by
//   a11y-clubs, and the recorded baseline (baseline.ts) by a11y-off alone
// - a run of the two projects alone starts the same two servers as before,
//   on ports 8801 and 8802; a run that names the clubs project adds the third,
//   on 8803, from the copy of functions/ the setup makes, with the same
//   bindings as the other two and the same environment, none of it the
//   shell's
// Nothing here starts a server or a browser.
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A11Y_CLUBS_SERVER, A11Y_SERVER_ENV, a11yServerArgs } from '../a11y/global-setup'

const ROOT = resolve(__dirname, '../..')
const A11Y = join(ROOT, 'test/a11y')

interface Project {
  name: string
  testDir?: string
  testMatch?: RegExp[]
  testIgnore?: RegExp[]
  use?: { baseURL?: string }
}
interface Server {
  command: string
  url: string
  cwd: string
  env: Record<string, string>
}
interface Config {
  projects: Project[]
  webServer: Server[]
}

const saved = process.env.LCA_PW_PROJECTS
beforeEach(() => vi.resetModules())
afterEach(() => {
  if (saved === undefined) delete process.env.LCA_PW_PROJECTS
  else process.env.LCA_PW_PROJECTS = saved
})

/** The config as a run that names these projects loads it. */
async function configFor(projects: string): Promise<Config> {
  process.env.LCA_PW_PROJECTS = projects
  return (await import('../../playwright.config')).default as unknown as Config
}

/** True when the project would run the file: matched by testMatch and not by testIgnore. */
const runs = (project: Project, file: string) =>
  (project.testMatch ?? []).some((re) => re.test(file)) && !(project.testIgnore ?? []).some((re) => re.test(file))

const files = readdirSync(A11Y).filter((f) => /\.ts$/.test(f)).map((f) => join(A11Y, f))
const specs = files.filter((f) => /\.spec\.ts$/.test(f))
const clubsSpecs = specs.filter((f) => /clubs-[^/]*\.spec\.ts$/.test(f))
// The one Email page's own spec files belong to the a11y-email project (test/unit/a11y-email-build.test.ts) and to neither of the first two.
const emailSpecs = specs.filter((f) => /email-[^/]*\.spec\.ts$/.test(f))
// The new home page's specs (and the site photo one, which needs sitePhotos on) belong to the a11y-home project alone.
const homeSpecs = specs.filter((f) => /home-(new|v2|site-photo)\.spec\.ts$/.test(f))
// The Scholastic page's own spec files belong to the a11y-scholastic project alone.
const scholasticSpecs = specs.filter((f) => /scholastic-[^/]*\.spec\.ts$/.test(f))
// The News pages' own spec files belong to the a11y-news project alone, which also runs the matrix (scopes.spec.ts).
const newsSpecs = specs.filter((f) => /news-[^/]*\.spec\.ts$/.test(f))
// The follow star's spec files belong to the a11y-follows project alone.
const followsSpecs = specs.filter((f) => /follows-[^/]*\.spec\.ts$/.test(f))
const liveSpecs = specs.filter((f) => /(live-[^/]*|hall-tv)\.spec\.ts$/.test(f))
const membershipSpecs = specs.filter((f) => /give-membership-[^/]*\.spec\.ts$/.test(f))
const mastheadSpecs = specs.filter((f) => /masthead-[^/]*\.spec\.ts$/.test(f))
const navySpecs = specs.filter((f) => /navy-[^/]*\.spec\.ts$/.test(f))
const sealSpecs = specs.filter((f) => /seal-[^/]*\.spec\.ts$/.test(f))
const buttonRuleSpecs = specs.filter((f) => /(one-gold|links-underlined)\.spec\.ts$/.test(f))
const tournamentsSpecs = specs.filter((f) => /(tournaments-new|manual-event-page)\.spec\.ts$/.test(f))

describe('which project runs which file', () => {
  it('has the clubs pages\' own spec files, and they are the only files the clubs project runs', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs')
    expect(projects.map((p) => p.name).filter((n) => n.startsWith('a11y'))).toEqual(['a11y-on', 'a11y-off', 'a11y-clubs', 'a11y-email', 'a11y-home', 'a11y-seal', 'a11y-seal-event', 'a11y-scholastic', 'a11y-tournaments', 'a11y-news', 'a11y-live', 'a11y-follows', 'a11y-membership', 'a11y-masthead', 'a11y-navy'])
    expect(clubsSpecs.length).toBeGreaterThanOrEqual(2)
    const clubs = projects.find((p) => p.name === 'a11y-clubs')!
    // The clubs pages' own files, and the layout shift guard, which each of four builds runs for its own page.
    expect(files.filter((f) => runs(clubs, f)).sort()).toEqual([...clubsSpecs, ...specs.filter((f) => /cls-guard\.spec\.ts$/.test(f))].sort())
  })

  it('keeps every clubs spec out of a11y-on and a11y-off, and every other spec in both', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs')
    for (const name of ['a11y-on', 'a11y-off']) {
      const project = projects.find((p) => p.name === name)!
      for (const file of clubsSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of emailSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of homeSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of scholasticSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of newsSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of liveSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of followsSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of membershipSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of mastheadSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of navySpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of sealSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of tournamentsSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
      for (const file of specs.filter((f) => !clubsSpecs.includes(f) && !emailSpecs.includes(f) && !homeSpecs.includes(f) && !sealSpecs.includes(f) && !scholasticSpecs.includes(f) && !newsSpecs.includes(f) && !liveSpecs.includes(f) && !followsSpecs.includes(f) && !tournamentsSpecs.includes(f) && !membershipSpecs.includes(f) && !mastheadSpecs.includes(f) && !navySpecs.includes(f) && !(name === 'a11y-off' && buttonRuleSpecs.includes(f)))) expect(runs(project, file), `${name} skips ${file}`).toBe(true)
      // The button rule's specs read the look visitors see, so the a11y-off build (every redesign switch off) leaves them out.
      if (name === 'a11y-off') for (const file of buttonRuleSpecs) expect(runs(project, file), `${name} runs ${file}`).toBe(false)
    }
  })

  it('runs the recorded baseline in a11y-off alone', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs')
    const baseline = join(A11Y, 'baseline.ts')
    expect(projects.filter((p) => runs(p, baseline)).map((p) => p.name)).toEqual(['a11y-off'])
  })

  it('points each project at its own server', async () => {
    const { projects } = await configFor('a11y-on,a11y-off,a11y-clubs')
    const urls = Object.fromEntries(projects.filter((p) => p.name.startsWith('a11y')).map((p) => [p.name, p.use?.baseURL]))
    expect(urls).toEqual({ 'a11y-on': 'http://127.0.0.1:8801', 'a11y-off': 'http://127.0.0.1:8802', 'a11y-clubs': 'http://127.0.0.1:8803', 'a11y-email': 'http://127.0.0.1:8804', 'a11y-home': 'http://127.0.0.1:8805', 'a11y-seal': 'http://127.0.0.1:8807', 'a11y-seal-event': 'http://127.0.0.1:8808', 'a11y-scholastic': 'http://127.0.0.1:8809', 'a11y-tournaments': 'http://127.0.0.1:8812', 'a11y-news': 'http://127.0.0.1:8810', 'a11y-live': 'http://127.0.0.1:8811', 'a11y-follows': 'http://127.0.0.1:8813', 'a11y-membership': 'http://127.0.0.1:8814', 'a11y-masthead': 'http://127.0.0.1:8830', 'a11y-navy': 'http://127.0.0.1:8831' })
  })
})

describe('which servers a run starts', () => {
  it('starts the two servers of the two builds, as before, when only the two are asked for', async () => {
    const { webServer } = await configFor('a11y-on,a11y-off')
    expect(webServer.map((s) => s.url)).toEqual(['http://127.0.0.1:8801/', 'http://127.0.0.1:8802/'])
    // a11y-on runs from its copy of functions/ with ORG_NEWS_ON set (test/unit/a11y-org-news-build.test.ts); a11y-off from the tree's.
    expect(webServer.map((s) => s.cwd)).toEqual([join(ROOT, '.wrangler/a11y/org-news-on-server'), ROOT])
  })

  it('adds the clubs server, from its copy of functions/, when the clubs project is asked for', async () => {
    const { webServer } = await configFor('a11y-on,a11y-off,a11y-clubs')
    expect(webServer.map((s) => s.url)).toEqual(['http://127.0.0.1:8801/', 'http://127.0.0.1:8802/', 'http://127.0.0.1:8803/'])
    const clubs = webServer[2]
    expect(clubs.cwd).toBe(join(ROOT, A11Y_CLUBS_SERVER))
    expect(clubs.command).toContain(`--port 8803 --inspector-port 9233`)
    expect(clubs.command).toContain(`${join(ROOT, 'dist-a11y-clubs')} `)
    expect(clubs.command).toContain(`--persist-to ${join(ROOT, '.wrangler/a11y/clubs')} `)
  })

  it('binds the same variables to all three servers, and takes none from the shell', async () => {
    const { webServer } = await configFor('a11y-on,a11y-off,a11y-clubs')
    const bound = a11yServerArgs().join(' ')
    for (const server of webServer) {
      expect(server.command.endsWith(bound), server.url).toBe(true)
      expect(server.env).toEqual(A11Y_SERVER_ENV)
    }
    expect(A11Y_SERVER_ENV.CLOUDFLARE_INCLUDE_PROCESS_ENV).toBe('false')
    expect(A11Y_SERVER_ENV.CLOUDFLARE_CF_FETCH_ENABLED).toBe('false')
    expect(A11Y_SERVER_ENV.WRANGLER_HIDE_BANNER).toBe('true')
  })
})
