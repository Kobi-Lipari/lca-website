// scripts/kit-pdfs.ts
//
// Writes the printed notation kit's PDFs (WS15 part 8) into public/kit, from
// the kit's print pages, with the pinned Playwright. Run by hand, as
// scripts/images.mjs is, whenever a sheet changes, and commit the PDFs:
//
//   node --no-warnings --experimental-strip-types scripts/kit-pdfs.ts [--out <folder>]
//
// What it does:
//   1. starts Vite's development server on 127.0.0.1:8813 with the site's
//      own config, so the sheets are drawn with the site's styles;
//   2. opens scripts/kit-pdfs/kit.html?sheet=<slug> for each sheet in
//      KIT_SHEETS (src/areas/scanner/components/kitSheets.ts), which draws
//      src/pages/ScannerKitPrintPage.tsx, the page /scanner/kit/:sheet
//      draws, and waits for the sheet, its fonts and its piece images;
//   3. prints it to <out>/<file>.pdf (public/kit unless --out says
//      otherwise) on US Letter, with the half inch margins the page asks
//      for, in the print look, and checks the page count each sheet should
//      have: 1 for the cheat sheet and the cards, 2 for the blank scoresheet
//      (moves 51 to 100 on the back);
//   4. stops the browser and the server.
//
// It reads nothing from any database and calls no outside service.
//
// The browser is the one the browser tests use: PW_CHROMIUM_PATH when it is
// set (as in a container that has its own Chromium), otherwise Playwright's
// own Chromium.
import { mkdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { KIT_SHEETS, type KitSheetSlug } from '../src/areas/scanner/components/kitSheets.ts'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const HOST = '127.0.0.1'
const PORT = 8813

/** How many pages of Letter each sheet prints on. */
const PAGES: Record<KitSheetSlug, number> = {
  'cheat-sheet': 1,
  'how-to-scan': 1,
  'blank-scoresheet': 2,
}

/** The folder from the command line, or public/kit. */
function outFolder(argv: string[]): string {
  if (argv.length === 0) return join(ROOT, 'public/kit')
  if (argv[0] === '--out' && argv[1] && argv.length === 2) return resolve(argv[1])
  throw new Error('Usage: scripts/kit-pdfs.ts [--out <folder>]')
}

/** The number of pages in a PDF, counted from its page objects. */
function pageCount(file: string): number {
  return (readFileSync(file, 'latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length
}

async function main(): Promise<void> {
  const out = outFolder(process.argv.slice(2))
  mkdirSync(out, { recursive: true })

  const server = await createServer({
    root: ROOT,
    configFile: join(ROOT, 'vite.config.ts'),
    logLevel: 'error',
    server: { host: HOST, port: PORT, strictPort: true },
  })
  await server.listen()
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined })
  const problems: string[] = []
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1300 } })
    page.on('pageerror', (error) => problems.push(`a page error: ${error.message}`))
    for (const sheet of KIT_SHEETS) {
      await page.goto(`http://${HOST}:${PORT}/scripts/kit-pdfs/kit.html?sheet=${sheet.slug}`, { waitUntil: 'networkidle' })
      await page.waitForSelector('[data-kit-ready]', { timeout: 30_000 })
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))))
      })
      await page.emulateMedia({ media: 'print' })
      const file = join(out, basename(sheet.pdf))
      await page.pdf({ path: file, format: 'Letter', preferCSSPageSize: true, printBackground: false, tagged: true })
      await page.emulateMedia({ media: 'screen' })
      const pages = pageCount(file)
      console.log(`${file}: ${sheet.title}, ${pages} ${pages === 1 ? 'page' : 'pages'}`)
      if (pages !== PAGES[sheet.slug]) problems.push(`${sheet.title} printed on ${pages} pages, not ${PAGES[sheet.slug]}`)
    }
  } finally {
    await browser.close()
    await server.close()
  }
  if (problems.length) {
    for (const problem of problems) console.error(problem)
    process.exitCode = 1
  }
}

await main()
