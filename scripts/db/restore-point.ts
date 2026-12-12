// scripts/db/restore-point.ts
//
// Prints the D1 Time Travel bookmark for production as it is now, and
// nothing else. The migration workflow runs it just before applying
// migrations, so every run's log holds the point to restore to if a
// migration goes wrong:
//
//   npx wrangler d1 time-travel restore lca-db --bookmark=<the bookmark>
//
// A restore puts the whole database back as it was at the bookmark, rows
// included, so anything written after it is lost.
//
// A bookmark is an id for a moment in the database's history; it holds no
// data. The script reads wrangler's JSON answer and prints the bookmark only
// when it has the shape of one, so nothing else from the answer reaches the
// log.
//
// Usage:
//   node --no-warnings --experimental-strip-types scripts/db/restore-point.ts
//
// Exits 1 when no bookmark can be read; the workflow then applies nothing.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/** Hex groups joined by dashes, as D1 writes a bookmark. */
export const BOOKMARK = /^[0-9a-f]+(?:-[0-9a-f]+)+$/i

/** The bookmark in wrangler's `d1 time-travel info --json` answer, which can follow other lines. */
export function bookmarkFrom(output: string): string {
  const start = output.indexOf('{')
  if (start < 0) throw new Error('wrangler gave no JSON')
  let answer: unknown
  try {
    answer = JSON.parse(output.slice(start))
  } catch {
    throw new Error('wrangler\'s answer is not JSON')
  }
  const bookmark = (answer as { bookmark?: unknown } | null)?.bookmark
  if (typeof bookmark !== 'string' || !BOOKMARK.test(bookmark)) throw new Error('wrangler\'s answer holds no bookmark')
  return bookmark
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  try {
    const output = execFileSync('npx', ['wrangler', 'd1', 'time-travel', 'info', 'lca-db', '--json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    console.log(bookmarkFrom(output))
  } catch (err) {
    console.error(`::error::Could not read a restore point for production: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }
}
