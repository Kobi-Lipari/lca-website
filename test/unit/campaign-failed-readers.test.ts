// test/unit/campaign-failed-readers.test.ts
//
// A letter to chosen people waiting for its time is stored as
// email_campaigns.status 'failed' with no completed_at (migration 0084),
// since the status's CHECK allows no new value. So any SQL that reads that
// status, or failed_count, across sends would count waiting letters as
// failed ones. This scans every SQL template in functions/ and workers/
// that names email_campaigns and reads 'failed' or failed_count, and holds
// that each is scoped: to a list (list_id, which a letter to chosen people
// never has), through waitingSql, staleSql, statusSql or heldReasonSql
// (functions/utils/admin/campaignLater.ts), or to one send by its id. The few
// left are named below with why each is safe. A new reader fails here until
// it is scoped or named.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')

/** The SQL left, each "file: the start of the template", with why it is safe. */
const ALLOWED: Record<string, string> = {
  'functions/utils/admin/campaigns.ts: UPDATE email_campaigns SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id AND ${stale(\'r.\')}) WHERE ${closed}':
    'writeOffClosed: ${closed} is "list_id IS NOT NULL AND status <> \'sending\'", so only list sends.',
  'functions/utils/admin/campaigns.ts: UPDATE email_campaign_recipients SET status = \'failed\', error = ?2 WHERE ${stale(\'\')} AND campaign_id IN (SELECT id FROM email_campaigns WHERE ${closed})':
    'writeOffClosed: rows of list sends alone, by ${closed}; and a waiting letter has no row marked sending.',
}

/** Every .ts file under a folder, as a path from the repository's root. */
function tsFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = `${dir}/${name}`
    if (statSync(join(ROOT, path)).isDirectory()) out.push(...tsFiles(path))
    else if (name.endsWith('.ts')) out.push(path)
  }
  return out
}

/** The templates of a source that name email_campaigns and read 'failed' or failed_count but are not scoped, each "file: its start". */
function unscopedReaders(file: string, source: string): string[] {
  const found: string[] = []
  for (const match of source.matchAll(/`([^`]*)`/g)) {
    const sql = match[1]
    if (!/\bemail_campaigns\b/.test(sql)) continue
    if (!/'failed'|\bfailed_count\b/.test(sql)) continue
    if (/\blist_id\b|\b(?:waitingSql|staleSql|statusSql|heldReasonSql)\(/.test(sql)) continue
    // One send by its id: a write the send's own run or stop makes, which reads no other send.
    if (/\b(?:WHERE|AND)\s+(?:\w+\.)?(?:campaign_)?id\s*=\s*\?/.test(sql)) continue
    found.push(`${file}: ${sql.split(/\s+/).join(' ').trim().slice(0, 160)}`)
  }
  return found
}

describe('SQL that reads a send\'s failed status or count', () => {
  const offenders = [...tsFiles('functions'), ...tsFiles('workers')]
    .flatMap((file) => unscopedReaders(relative(ROOT, join(ROOT, file)).split('\\').join('/'), readFileSync(join(ROOT, file), 'utf8')))

  it('is scoped to a list, to a waiting letter\'s own SQL or to one send, or named here with why it is safe', () => {
    expect(offenders.filter((o) => !Object.keys(ALLOWED).some((allowed) => o.startsWith(allowed.slice(0, 120))))).toEqual([])
  })

  it('names only SQL that is still there', () => {
    for (const allowed of Object.keys(ALLOWED)) expect(offenders.some((o) => o.startsWith(allowed.slice(0, 120))), allowed).toBe(true)
  })

  it('finds a reader that counts failed sends across every send, so the scan is not blind', () => {
    const source = 'const sql = `SELECT COUNT(*) FROM email_campaigns WHERE status = \'failed\'`'
    expect(unscopedReaders('sample.ts', source)).toEqual(["sample.ts: SELECT COUNT(*) FROM email_campaigns WHERE status = 'failed'"])
    expect(unscopedReaders('sample.ts', 'const sql = `SELECT SUM(failed_count) FROM email_campaigns WHERE list_id = ?1`')).toEqual([])
    expect(unscopedReaders('sample.ts', 'const sql = `SELECT ${statusSql()} AS status, failed_count FROM email_campaigns`')).toEqual([])
    expect(unscopedReaders('sample.ts', 'const sql = `UPDATE email_campaigns SET failed_count = failed_count + 1 WHERE id = ?`')).toEqual([])
  })
})
