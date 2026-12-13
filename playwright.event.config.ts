// playwright.event.config.ts
//
// The event page's readiness test (npm run test:a11y:event): runs test/a11y-event on the a11y-event build, which is
// the a11y-on build's switches and newEventPage. Separate from playwright.config.ts so the shipped project list is
// unchanged. Run test/a11y-event/setup.ts first (the npm script does).
import { defineConfig, devices } from '@playwright/test'
import { join } from 'node:path'
import { A11Y_SERVER_ENV, ROOT, a11yServerArgs } from './test/a11y/global-setup.ts'
import { A11Y_EVENT_OLD_VARIANT as o, A11Y_EVENT_VARIANT as v } from './test/a11y-event/setup.ts'

const chromiumPath = process.env.PW_CHROMIUM_PATH
export default defineConfig({
  testDir: 'test/a11y-event',
  testMatch: [/\.spec\.ts$/],
  outputDir: 'test-results-event',
  reporter: [['list']],
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // The fake sign-in service the servers check tokens with (test/a11y/fake-sign-in.ts).
  globalSetup: join(ROOT, 'test/a11y/fake-sign-in.ts'),
  use: { ...devices['Desktop Chrome'], launchOptions: chromiumPath ? { executablePath: chromiumPath } : {}, baseURL: `http://127.0.0.1:${v.port}`, trace: 'off' },
  projects: [{ name: 'a11y-event' }],
  webServer: [v, o].map((w) => ({
    command: [
      'node node_modules/wrangler/bin/wrangler.js pages dev', w.dist,
      `--ip 127.0.0.1 --port ${w.port} --inspector-port ${w.inspectorPort}`,
      `--persist-to ${w.persist}`, '--show-interactive-dev-session=false --log-level warn', ...a11yServerArgs(),
    ].join(' '),
    url: `http://127.0.0.1:${w.port}/`, cwd: ROOT, env: A11Y_SERVER_ENV, timeout: 180_000, reuseExistingServer: false,
    stdout: 'ignore' as const, stderr: 'pipe' as const,
  })),
})
