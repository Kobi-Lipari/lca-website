// scripts/check-chunks.ts
//
// Run after `npm run build` (npm run check:chunks). It reads the built page
// (dist/index.html) and the files beside it, and fails when the first load has
// grown past what a slow line should be asked for:
//   - the page head names more than MAX_PRELOAD_LINKS modulepreload links;
//   - the first script's static imports reach more than MAX_ENTRY_FILES files
//     (each is a request, and on a slow line a request costs a round trip);
//   - the build wrote more than MAX_ASSET_FILES files of any kind under dist/assets;
//   - the page names no first script, so none of this could be counted;
//   - the <meta charset> tag is not within the first 1024 bytes of the page
//     (the browser only looks that far for it).
// The shared files are grouped in vite.config.ts (codeSplitting groups): when
// new pages share more modules, the bundler can split what the first script
// loads into many small files, and this check is what notices.
//
// Usage (see package.json):
//   node --no-warnings --experimental-strip-types scripts/check-chunks.ts [--dir <folder>]
// where the folder is the build's (default dist), holding index.html and assets/.
//
// It only reads files.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The most modulepreload links the page head may name (25 with the groups set, 43 with none). */
export const MAX_PRELOAD_LINKS = 28
/** The most files the first script reaches through static imports, itself included (26 with the groups set, 44 with none). */
export const MAX_ENTRY_FILES = 28
/** The most files the build may write under assets/, of every kind (350 for the site build, 357 for the accessibility builds, 377 with no groups; one more, 376, for the page names and descriptions table, src/lib/pageNames.ts, which every page reads; one more, 377, for the List icon the Tournaments view buttons draw; one more, 378, for the spam check the public forms share; one more, 379, for the Mail archive page, a lazy page of its own at /admin/mail-archive: its icon and its words share files already there; three more, 382, for the Become a sponsor page and the Sponsors admin page, each a lazy page of its own, and the school icon the Become a sponsor page draws: nothing else loads it; one more, 383, for the Site photos page, a lazy page of its own at /admin/site-photos; one more, 384, for the join path words and tier prices the Membership page and the Join page now both read, which makes them a shared file; one more, 385, for the handshake icon the About menu and the phone sheet draw for Become a sponsor; one more, 386, for the Admin guide page, a lazy page of its own at /admin/guide; one more, 387, for the shared event row, a lazy file of its own that the lighter homepage fetches only with the eventRow switch on, so it stays out of the first load; one more, 388, for the governance year helpers, which the Annual meeting page's newest minutes row now shares with the Bylaws and Minutes pages; three more, 391, for the hall photos of Slides 2, 4 and 5 that the page headers draw behind their words with pageHeaderPhotos on, one WebP file each: Slides 1 and 3 are files the build already held; four more, 395, for the club pages behind clubProfile, clubCards and clubsOwnMap: the site's own map of the clubs, a lazy file of its own that only its switch fetches, the badge and day labels that the directory and a club's page now share, the directory's words that map shares with the page, and the crossed-out pin icon two maps now share; one more, 396, for the Privacy page, a lazy page of its own at /privacy. None of them is in the first load). */
export const MAX_ASSET_FILES = 396
/** How far into the page the browser looks for the charset. */
export const CHARSET_WINDOW = 1024

export interface BuildMeasure {
  preloadLinks: number
  /** The first script's file name, or null when the page names none. */
  entry: string | null
  entryFiles: number
  assetFiles: number
  /** Where `<meta charset` starts in the page, or -1 when the page has none. */
  charsetAt: number
}

/** The script file the page loads first, as written in index.html (e.g. assets/index-abc.js), or null. */
function entryScript(html: string): string | null {
  const m = /<script[^>]*\ssrc="\/?(assets\/[^"]+\.js)"/.exec(html)
  return m?.[1] ?? null
}

/** The files a built file imports statically (`from"./x.js"` or `import"./x.js"`; a dynamic import has a bracket). */
function staticImports(file: string): string[] {
  return [...file.matchAll(/\b(?:from|import)\s*"\.\/([^"]+\.js)"/g)].map((m) => `assets/${m[1]}`)
}

export function measureBuild(dir: string): BuildMeasure {
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  const assets = existsSync(join(dir, 'assets')) ? readdirSync(join(dir, 'assets')) : []
  const entry = entryScript(html)
  const seen = new Set<string>()
  const walk = (name: string): void => {
    if (seen.has(name) || !existsSync(join(dir, name))) return
    seen.add(name)
    for (const dep of staticImports(readFileSync(join(dir, name), 'utf8'))) walk(dep)
  }
  if (entry) walk(entry)
  return {
    preloadLinks: (html.match(/<link[^>]*\srel="modulepreload"/g) ?? []).length,
    entry,
    entryFiles: seen.size,
    assetFiles: assets.length,
    charsetAt: html.search(/<meta\s+charset/i),
  }
}

/** What is wrong with a build, in words; an empty list is a pass. */
export function checkBuild(dir: string): string[] {
  const m = measureBuild(dir)
  const problems: string[] = []
  if (m.entry === null) problems.push('the page names no first script (a <script type="module" src="/assets/...js"> tag), so the file count cannot be checked')
  if (m.preloadLinks > MAX_PRELOAD_LINKS) problems.push(`the page head names ${m.preloadLinks} modulepreload links (at most ${MAX_PRELOAD_LINKS})`)
  if (m.entryFiles > MAX_ENTRY_FILES) problems.push(`the first script reaches ${m.entryFiles} files through static imports (at most ${MAX_ENTRY_FILES})`)
  if (m.assetFiles > MAX_ASSET_FILES) problems.push(`the build wrote ${m.assetFiles} files under assets/ (at most ${MAX_ASSET_FILES}, of every kind)`)
  if (m.charsetAt < 0 || m.charsetAt + '<meta charset="utf-8">'.length > CHARSET_WINDOW) problems.push(`<meta charset> is not within the first ${CHARSET_WINDOW} bytes of the page (at ${m.charsetAt})`)
  return problems
}

function main(): number {
  const argv = process.argv.slice(2)
  const at = argv.indexOf('--dir')
  const dir = at >= 0 ? argv[at + 1] ?? '' : 'dist'
  if (!dir || !existsSync(dir) || !statSync(dir).isDirectory() || !existsSync(join(dir, 'index.html'))) {
    console.error(`Stopped: ${dir || 'no folder given'} holds no index.html. Run npm run build first.`)
    return 1
  }
  const problems = checkBuild(dir)
  const m = measureBuild(dir)
  if (problems.length > 0) {
    console.error(`The first load has grown (${dir}):`)
    for (const p of problems) console.error(`  - ${p}`)
    console.error('Shared modules are being split into many small files. See the codeSplitting groups in vite.config.ts.')
    return 1
  }
  console.log(`First load within bounds: ${m.preloadLinks} preload links, ${m.entryFiles} files from the first script, ${m.assetFiles} asset files in ${dir}.`)
  return 0
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) process.exit(main())
