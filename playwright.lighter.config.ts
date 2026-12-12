// playwright.lighter.config.ts
//
// The lighter homepage's browser tests (npm run test:home-lighter) and its measurement (npm run measure:home): run
// test/home-lighter on two builds served side by side, the homepage as it is ("current") and the same with homeLighter
// on ("lighter"). Separate from playwright.config.ts so the shipped project list is unchanged. Run
// test/home-lighter/setup.ts first (the npm scripts do).
import { defineConfig, devices } from '@playwright/test'
import { A11Y_SERVER_ENV, ROOT, a11yServerArgs } from './test/a11y/global-setup.ts'
import { HOME_CURRENT as current, HOME_LIGHTER as lighter } from './test/home-lighter/setup.ts'

const chromiumPath = process.env.PW_CHROMIUM_PATH
const projectUse = (v: typeof current) => ({ ...devices['Desktop Chrome'], launchOptions: chromiumPath ? { executablePath: chromiumPath } : {}, baseURL: `http://127.0.0.1:${v.port}`, trace: 'off' as const })

export default defineConfig({
  testDir: 'test/home-lighter',
  outputDir: 'test-results-lighter',
  reporter: [['list']],
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 2,
  projects: [
    { name: 'current', testMatch: [/measure\.spec\.ts$/, /shots\.spec\.ts$/], use: projectUse(current) },
    { name: 'lighter', testMatch: [/measure\.spec\.ts$/, /shots\.spec\.ts$/, /home-lighter\.spec\.ts$/], use: projectUse(lighter) },
  ],
  webServer: [current, lighter].map((w) => ({
    command: [
      'node node_modules/wrangler/bin/wrangler.js pages dev', w.dist,
      `--ip 127.0.0.1 --port ${w.port} --inspector-port ${w.inspectorPort}`,
      `--persist-to ${w.persist}`, '--show-interactive-dev-session=false --log-level warn', ...a11yServerArgs(),
    ].join(' '),
    url: `http://127.0.0.1:${w.port}/`, cwd: ROOT, env: A11Y_SERVER_ENV, timeout: 180_000, reuseExistingServer: false,
    stdout: 'ignore' as const, stderr: 'pipe' as const,
  })),
})
