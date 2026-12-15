// test/unit/migrate-db-safety.test.ts
//
// The production migration run's three guards:
// - a restore point read before anything is applied, whose bookmark id is the
//   only thing printed (scripts/db/restore-point.ts);
// - a schema check after applying that fails when anything the migrations
//   build is missing (scripts/db/check-schema.ts), run here on a database
//   built from the real migrations;
// - the scheduled-jobs worker deploy waiting on the migration run when the
//   same push changes migrations.
// The workflows' job names, which branch protection and the logs refer to,
// stay as they were.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compareSchemas, expectedSchema, rowsFromWrangler, SCHEMA_SQL, schemaOf, type Schema, type SchemaRow } from '../../scripts/db/check-schema'
import { BOOKMARK, bookmarkFrom } from '../../scripts/db/restore-point'
import { openMigratedDb } from './helpers/sqlite'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

const EXAMPLE_BOOKMARK = '00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683'

describe('the restore point', () => {
  it('reads the bookmark from wrangler\'s answer, after any banner lines', () => {
    const output = `\n ⛅️ wrangler 4.112.0\n-------------------\n{\n  "bookmark": "${EXAMPLE_BOOKMARK}"\n}\n`
    expect(bookmarkFrom(output)).toBe(EXAMPLE_BOOKMARK)
    expect(BOOKMARK.test(EXAMPLE_BOOKMARK)).toBe(true)
  })

  it('prints nothing but a bookmark: an answer without one, or with anything else in its place, fails without echoing it', () => {
    for (const output of ['', 'no json here', '{"bookmark": 42}', '{"bookmark": "DROP TABLE members"}', '{"bookmark": "abc"}', '{"error": "x"}', '{not json']) {
      expect(() => bookmarkFrom(output), output).toThrow()
      try {
        bookmarkFrom(output)
      } catch (err) {
        if (output.length > 0) expect((err as Error).message).not.toContain(output)
      }
    }
  })
})

describe('the schema check', () => {
  const expected = expectedSchema()

  it('builds what the migrations build: renamed tables under their final names, rebuilt tables without their old indexes, and later columns', () => {
    expect(expected.tables.has('admin_audit_log')).toBe(true)
    expect(expected.tables.has('admin_audit_log_0075')).toBe(false)
    expect(expected.tables.get('lca_posts')?.has('active_until')).toBe(true)
    expect(expected.tables.get('club_news')?.has('active_until')).toBe(true)
    expect(expected.tables.get('members')?.has('grade')).toBe(false)
    expect(expected.indexes.has('idx_campaign_recipients_claim')).toBe(false)
    expect(expected.triggers.has('members_name_check_insert')).toBe(true)
    expect(expected.tables.has('d1_migrations')).toBe(false)
    expect(expected.tables.size).toBeGreaterThan(50)
  })

  it('finds nothing missing in a database built by every migration', () => {
    const db = openMigratedDb()
    try {
      const actual = schemaOf(db.prepare(SCHEMA_SQL).all() as unknown as SchemaRow[])
      expect(compareSchemas(expected, actual)).toEqual({ missing: [], extra: [] })
    } finally {
      db.close()
    }
  })

  it('names each table, column, index and trigger a database lacks, and lists what it has beyond them without failing on it', () => {
    const db = openMigratedDb()
    try {
      const index = [...expected.indexes].sort()[0]
      db.exec('ALTER TABLE lca_posts DROP COLUMN active_until')
      db.exec('DROP TRIGGER members_name_check_insert')
      db.exec(`DROP INDEX ${index}`)
      db.exec('DROP TABLE round_alert_optouts')
      db.exec('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT)')
      const actual = schemaOf(db.prepare(SCHEMA_SQL).all() as unknown as SchemaRow[])
      const { missing, extra } = compareSchemas(expected, actual)
      expect(missing.sort()).toEqual(['column lca_posts.active_until', `index ${index}`, 'table round_alert_optouts', 'trigger members_name_check_insert'].sort())
      expect(extra).toEqual(['table d1_migrations'])
    } finally {
      db.close()
    }
  })

  it('reads wrangler\'s JSON answer after its banner, and refuses a failed or empty one', () => {
    const rows: SchemaRow[] = [{ type: 'table', name: 'members', col: 'id' }, { type: 'index', name: 'idx_x', col: null }]
    const output = `⛅️ wrangler\n[\n${JSON.stringify({ results: rows, success: true, meta: {} })}\n]`
    expect(rowsFromWrangler(output)).toEqual(rows)
    const schema: Schema = schemaOf(rows)
    expect([...schema.tables.get('members') ?? []]).toEqual(['id'])
    expect([...schema.indexes]).toEqual(['idx_x'])
    expect(() => rowsFromWrangler('nothing')).toThrow()
    expect(() => rowsFromWrangler('[{"success": false, "results": []}]')).toThrow()
    expect(() => rowsFromWrangler('[]')).toThrow()
  })

  it('asks for names only, never a row of a table', () => {
    expect(SCHEMA_SQL).toMatch(/^SELECT m\.type AS type, m\.name AS name, p\.name AS col FROM sqlite_master m /)
    expect(SCHEMA_SQL.match(/\bFROM\b/g)).toHaveLength(1)
  })
})

describe('the workflows', () => {
  const steps = (workflow: string) => [...workflow.matchAll(/^ {6}- name: (.+)$/gm)].map((m) => m[1])

  it('migrate-db.yml reads the restore point before applying, then checks nothing is left and the schema, and names the bookmark if the run fails', () => {
    const workflow = read('.github/workflows/migrate-db.yml')
    expect(workflow).toMatch(/^ {4}name: Apply D1 migrations$/m)
    expect(steps(workflow)).toEqual([
      'Check the Cloudflare token is configured',
      'Pending migrations',
      'Restore point',
      'Apply',
      'Nothing left to apply',
      'Check the schema',
      'Restore point to use if this run went wrong',
    ])
    const restore = workflow.slice(workflow.indexOf('- name: Restore point\n'), workflow.indexOf('- name: Apply\n'))
    expect(restore).toContain('bookmark=$(node --no-warnings --experimental-strip-types scripts/db/restore-point.ts)')
    expect(restore.match(/echo /g)).toHaveLength(3)
    for (const line of restore.split('\n').filter((l) => l.includes('echo '))) expect(line).toContain('$bookmark')
    expect(workflow).toContain('run: node --no-warnings --experimental-strip-types scripts/db/check-schema.ts\n')
    expect(workflow).toContain("if: failure() && steps.restore-point.outputs.bookmark != ''")
    expect(workflow).toContain('npx wrangler d1 time-travel restore lca-db --bookmark=')
  })

  it('deploy-worker.yml waits for the push\'s migration run when the push changes migrations, and deploys only after it succeeded', () => {
    const workflow = read('.github/workflows/deploy-worker.yml')
    expect(workflow).toMatch(/^ {4}name: Deploy lca-daily-emails$/m)
    expect(steps(workflow)).toEqual(['Check the Cloudflare token is configured', "Wait for this push's database migrations", 'Deploy'])
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n {2}actions: read$/m)
    expect(workflow).toContain('fetch-depth: 0')
    const wait = workflow.slice(workflow.indexOf("- name: Wait for this push's database migrations"), workflow.indexOf('- uses: actions/setup-node@v4'))
    expect(wait).toContain('git diff --name-only "$BEFORE" "$GITHUB_SHA" -- migrations/')
    expect(wait).toContain('actions/workflows/migrate-db.yml/runs?head_sha=$GITHUB_SHA&event=push')
    expect(wait).toContain('"completed success") echo "The migrations were applied and checked."; exit 0 ;;')
    expect(wait).toMatch(/completed\*\) .*exit 1 ;;/)
  })

  it('leaves the required check names of ci.yml as they are', () => {
    const ci = read('.github/workflows/ci.yml')
    expect(ci).toMatch(/^ {4}name: Build and test$/m)
    expect(ci).toMatch(/^ {4}name: Accessibility \(Playwright and axe\)$/m)
  })
})
