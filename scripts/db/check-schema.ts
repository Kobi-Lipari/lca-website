// scripts/db/check-schema.ts
//
// Checks a D1 database against what migrations/*.sql build. The migration
// workflow runs it straight after applying migrations to production, so a
// migration that is recorded as applied but did not take effect fails the run
// there, loudly, instead of showing up later as a 500 on some page.
//
// What the migrations build is worked out by applying every migration, in
// order, to an empty SQLite database in memory (the same build the unit
// tests use). Every table, column, index and trigger in it must be in the
// database checked. Objects the database has beyond those (D1's own tables,
// the migration log) are listed but do not fail the check.
//
// It reads names only: table, column, index and trigger names, never a row.
//
// Usage:
//   node --no-warnings --experimental-strip-types scripts/db/check-schema.ts            # production (--remote)
//   node --no-warnings --experimental-strip-types scripts/db/check-schema.ts --local    # the local wrangler database
//
// Exits 1 when anything the migrations build is missing, or when the
// database cannot be read.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { openMigratedDb } from '../../test/unit/helpers/sqlite.ts'

/** One row of SCHEMA_SQL: an object, and for a table one of its columns. */
export interface SchemaRow {
  type: string
  name: string
  col: string | null
}

/** A database's tables with their columns, and its indexes and triggers, by name. */
export interface Schema {
  tables: Map<string, Set<string>>
  indexes: Set<string>
  triggers: Set<string>
}

/**
 * Every table with each of its columns, every index and every trigger. SQLite's
 * own objects and Cloudflare's are left out; automatic indexes have no SQL.
 */
export const SCHEMA_SQL = [
  'SELECT m.type AS type, m.name AS name, p.name AS col',
  'FROM sqlite_master m LEFT JOIN pragma_table_info(m.name) p ON m.type = \'table\'',
  'WHERE m.type IN (\'table\', \'index\', \'trigger\') AND m.sql IS NOT NULL',
  'AND m.name NOT LIKE \'sqlite_%\' AND m.name NOT LIKE \'_cf_%\'',
  'ORDER BY m.type, m.name, p.cid',
].join(' ')

export function schemaOf(rows: readonly SchemaRow[]): Schema {
  const schema: Schema = { tables: new Map(), indexes: new Set(), triggers: new Set() }
  for (const row of rows) {
    if (row.type === 'table') {
      const columns = schema.tables.get(row.name) ?? new Set<string>()
      if (row.col !== null) columns.add(row.col)
      schema.tables.set(row.name, columns)
    } else if (row.type === 'index') schema.indexes.add(row.name)
    else if (row.type === 'trigger') schema.triggers.add(row.name)
  }
  return schema
}

/** What the migrations build: every migration applied to an empty database. */
export function expectedSchema(): Schema {
  const db = openMigratedDb()
  try {
    return schemaOf(db.prepare(SCHEMA_SQL).all() as unknown as SchemaRow[])
  } finally {
    db.close()
  }
}

/** What `expected` has and `actual` lacks, and what `actual` has beyond it, one line each. */
export function compareSchemas(expected: Schema, actual: Schema): { missing: string[]; extra: string[] } {
  const missing: string[] = []
  const extra: string[] = []
  for (const [table, columns] of expected.tables) {
    const have = actual.tables.get(table)
    if (!have) {
      missing.push(`table ${table}`)
      continue
    }
    for (const column of columns) if (!have.has(column)) missing.push(`column ${table}.${column}`)
    for (const column of have) if (!columns.has(column)) extra.push(`column ${table}.${column}`)
  }
  for (const table of actual.tables.keys()) if (!expected.tables.has(table)) extra.push(`table ${table}`)
  for (const [kind, want, have] of [['index', expected.indexes, actual.indexes], ['trigger', expected.triggers, actual.triggers]] as const) {
    for (const name of want) if (!have.has(name)) missing.push(`${kind} ${name}`)
    for (const name of have) if (!want.has(name)) extra.push(`${kind} ${name}`)
  }
  return { missing, extra }
}

/** The rows of wrangler's `d1 execute --json` answer, which can follow other lines. */
export function rowsFromWrangler(output: string): SchemaRow[] {
  const start = output.indexOf('[')
  if (start < 0) throw new Error(`wrangler gave no JSON:\n${output.slice(0, 500)}`)
  const answer = JSON.parse(output.slice(start)) as { results?: SchemaRow[]; success?: boolean }[]
  if (!Array.isArray(answer) || answer.length !== 1 || answer[0].success === false || !Array.isArray(answer[0].results)) {
    throw new Error(`wrangler's answer is not one successful result:\n${output.slice(0, 500)}`)
  }
  return answer[0].results
}

function readDatabase(where: '--local' | '--remote'): Schema {
  const output = execFileSync('npx', ['wrangler', 'd1', 'execute', 'lca-db', where, '--json', '--command', SCHEMA_SQL], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  return schemaOf(rowsFromWrangler(output))
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const where = process.argv.includes('--local') ? '--local' : '--remote'
  const scope = where === '--local' ? 'the local database' : 'production'
  let actual: Schema
  try {
    actual = readDatabase(where)
  } catch (err) {
    console.log(`::error::Could not read the schema of ${scope}: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }
  const { missing, extra } = compareSchemas(expectedSchema(), actual)
  for (const line of extra) console.log(`Also in ${scope}, not built by the migrations: ${line}`)
  if (missing.length > 0) {
    console.log(`::error::The schema of ${scope} is missing ${missing.length} thing(s) the migrations build. A migration can be recorded as applied and still not have run.`)
    for (const line of missing) console.log(`::error::Missing from ${scope}: ${line}`)
    process.exit(1)
  }
  console.log(`The schema of ${scope} has every table, column, index and trigger the migrations build.`)
}
