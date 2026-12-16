import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import { readdirSync } from 'node:fs'

// domain/ holds pure code shared by the site, the server functions and the
// workers, so it may not reach into any of them, into React, or into the
// Workers runtime. Relative paths are matched by the folder they name.
const domainImportBans = [
  { regex: '^@/', message: 'domain/ is shared with the server and workers; it cannot import the site (@/).' },
  { regex: '(^|/)src(/|$)', message: 'domain/ cannot import from src/.' },
  { regex: '(^|/)functions(/|$)', message: 'domain/ cannot import from functions/.' },
  { regex: '^react(-dom)?(/|$)', message: 'domain/ holds no React code.' },
  { regex: '^cloudflare:', message: 'domain/ holds no Workers runtime code.' },
]

// The base block gives every file the browser globals, and flat-config
// globals merge rather than replace, so removing them here would not help.
// typescript-eslint also turns no-undef off for TypeScript. Naming the
// globals is what makes a use of them fail inside domain/.
const domainGlobalBans = ['window', 'document', 'localStorage', 'navigator'].map((name) => ({
  name,
  message: `domain/ code runs on the server and in workers too, where \`${name}\` does not exist.`,
}))

// src/areas holds the site's code by area (events, live, clubs and so on).
// Pages compose the areas, so an area never reaches back into a page.
const areaPageBans = [
  { regex: '^@/pages(/|$)', message: 'src/areas cannot import a page; move the shared piece into the area instead.' },
  { regex: '^(\\.\\./)+pages(/|$)', message: 'src/areas cannot import a page; move the shared piece into the area instead.' },
  { regex: '(^|/)src/pages(/|$)', message: 'src/areas cannot import a page; move the shared piece into the area instead.' },
]

// One area reaches another only through that area's index.ts or api.ts
// (`@/areas/events`, `@/areas/events/index` or `@/areas/events/api`), so each
// area can rearrange its own files freely. Imports inside an area are not
// limited. An error since the deep imports that existed when the rule was
// added were all mended (REDESIGN_STATUS.md, "Imports across areas").
const AREAS = readdirSync(new URL('./src/areas', import.meta.url), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
const crossAreaBans = (area) => {
  const others = `(?!${area}/)(?:${AREAS.join('|')})`
  const deep = '/(?!(?:index|api)(?:\\.[jt]sx?)?$)'
  const message = `Import another area through its index.ts or api.ts, not one of its files (this file is in src/areas/${area}).`
  return [
    { regex: `^@/areas/${others}${deep}`, message },
    { regex: `^(?:\\.\\./)+(?:areas/)?${others}${deep}`, message },
  ]
}

// Pages get their data through the area api modules, not by calling fetch
// themselves. An error since the pages that called fetch when the rule was
// added were all mended (REDESIGN_STATUS.md, "Pages that call fetch").
const pageFetchMessage = "Pages call the area api modules (such as '@/areas/events/api') rather than fetch."

export default defineConfig([
  // The lint fixtures break the domain/ and src/areas rules on purpose; their
  // tests lint them. The rest are build and test output: the accessibility
  // test builds, wrangler's local state and bundles (.wrangler), and the
  // Playwright results and report.
  globalIgnores([
    'dist',
    '.claude',
    'test/unit/fixtures/lint',
    'dist-a11y-on',
    'dist-a11y-off',
    'dist-a11y-clubs',
    'dist-a11y-email',
    'dist-a11y-home',
    'dist-a11y-event',
    'dist-a11y-event-old',
    'test-results-event',
    'dist-a11y-seal',
    'dist-a11y-seal-event',
    'dist-a11y-live',
    'dist-a11y-follows',
    'dist-a11y-tournaments',
    '.wrangler',
    'test-results',
    'playwright-report',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ['domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: domainImportBans }],
      'no-restricted-globals': ['error', ...domainGlobalBans],
    },
  },
  {
    files: ['src/areas/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: areaPageBans }],
    },
  },
  // The TypeScript twin of no-restricted-imports carries the cross-area rule:
  // a later block that set no-restricted-imports again would replace the page
  // rule's patterns above rather than add to them. Both are errors.
  ...AREAS.map((area) => ({
    files: [`src/areas/${area}/**/*.{ts,tsx}`],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: crossAreaBans(area) }],
    },
  })),
  {
    files: ['src/pages/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: pageFetchMessage }],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].map((object) => ({ object, property: 'fetch', message: pageFetchMessage })),
      ],
    },
  },
])
