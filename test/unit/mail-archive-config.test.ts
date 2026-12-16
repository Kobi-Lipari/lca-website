// test/unit/mail-archive-config.test.ts
// The archive Worker's own configuration (workers/mail-archive/wrangler.toml) and the rules the archive's files keep: the
// Worker binds the site's database and its own private bucket, has no schedule and no public route, names the shared inbox, and
// is not deployed by any workflow (the owner deploys it by hand, in the order the runbook gives); the migration makes the two
// tables and their three indexes; the switches ship off together; and the runbook holds the steps the owner follows.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'smol-toml'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8')
const PROD_ID = 'e891b93f-e7fe-48d0-9afc-8570d805ef08'

interface WorkerConfig {
  name: string
  main: string
  compatibility_date: string
  d1_databases: Array<{ binding: string; database_name: string; database_id: string }>
  r2_buckets: Array<{ binding: string; bucket_name: string }>
  vars: Record<string, string>
  [key: string]: unknown
}

const worker = parse(read('workers/mail-archive/wrangler.toml')) as unknown as WorkerConfig

describe('workers/mail-archive/wrangler.toml', () => {
  it('is its own Worker, lca-mail-archive, that no other Worker shares a name with', () => {
    expect(worker.name).toBe('lca-mail-archive')
    expect(worker.main).toBe('src/index.ts')
    for (const other of ['workers/daily-emails/wrangler.toml', 'workers/clearinghouse-sync/wrangler.toml']) {
      expect((parse(read(other)) as { name: string }).name).not.toBe(worker.name)
    }
  })

  it('binds the site database as DB, the same one as the site, and the archive bucket as MAIL_ARCHIVE', () => {
    expect(worker.d1_databases).toEqual([{ binding: 'DB', database_name: 'lca-db', database_id: PROD_ID }])
    expect(worker.r2_buckets).toEqual([{ binding: 'MAIL_ARCHIVE', bucket_name: 'lca-mail-archive' }])
  })

  it('names the shared inbox, as an address, and nothing else secret in its variables', () => {
    expect(Object.keys(worker.vars)).toEqual(['SHARED_INBOX'])
    expect(worker.vars.SHARED_INBOX).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/i)
  })

  it('has no schedule, no route and no public address: only Email Routing reaches it', () => {
    for (const key of ['triggers', 'routes', 'route', 'workers_dev', 'kv_namespaces', 'queues', 'services', 'durable_objects']) expect(worker[key], key).toBeUndefined()
    expect(read('workers/mail-archive/wrangler.toml')).not.toMatch(/^\s*(crons|routes?|workers_dev)\s*=/m)
  })

  it('holds no secret: no key, token or password is written in the file', () => {
    expect(read('workers/mail-archive/wrangler.toml')).not.toMatch(/(secret|token|password|api[_-]?key)\s*=/i)
  })
})

describe('the Worker is deployed by hand, not by a workflow', () => {
  it('no workflow names the mail-archive config', () => {
    for (const file of readdirSync(join(ROOT, '.github/workflows'))) expect(read(`.github/workflows/${file}`), file).not.toContain('mail-archive')
  })

  it('the runbook gives the bucket, the dry run, the deploy and the way back, in order', () => {
    const runbook = read('docs/runbook.md')
    const start = runbook.indexOf('## Starting the mail archive')
    expect(start).toBeGreaterThan(0)
    const section = runbook.slice(start, runbook.indexOf('## Turning a switch on'))
    const order = [
      'npm run db:migrate:status:remote',
      'npx wrangler r2 bucket create lca-mail-archive',
      'Destination addresses',
      'INSERT INTO mail_archive_routes',
      'npx wrangler deploy --dry-run --outdir /tmp/lca-mail-archive-dry --config workers/mail-archive/wrangler.toml',
      'npx wrangler deploy --config workers/mail-archive/wrangler.toml',
      'archive-test',
      'Send to a Worker',
      'Send to an email',
    ]
    let at = -1
    for (const step of order) {
      const found = section.indexOf(step, at + 1)
      expect(found, step).toBeGreaterThan(at)
      at = found
    }
    expect(section).not.toMatch(/api[_-]?key|token\s*[:=]/i)
  })
})

describe('migration 0111', () => {
  const sql = read('migrations/0111_mail_archive.sql')

  it('creates the archive and its routes, and indexes the received time, the address it arrived at and the sender', () => {
    expect(sql).toMatch(/CREATE TABLE `mail_archive` \(/)
    expect(sql).toMatch(/CREATE TABLE `mail_archive_routes` \(/)
    expect(sql).toMatch(/CREATE INDEX `idx_mail_archive_received` ON `mail_archive` \(`received_at`\)/)
    expect(sql).toMatch(/CREATE INDEX `idx_mail_archive_to` ON `mail_archive` \(`envelope_to`,`received_at`\)/)
    expect(sql).toMatch(/CREATE INDEX `idx_mail_archive_from` ON `mail_archive` \(`envelope_from`,`received_at`\)/)
  })

  it('only adds: no drop, no rebuild and no change to a row that is there', () => {
    expect(sql).not.toMatch(/\b(DROP|DELETE|UPDATE|ALTER|PRAGMA)\b/i)
  })

  it('keeps no member in the archive: no foreign key to any table', () => {
    expect(sql).not.toMatch(/REFERENCES|FOREIGN KEY/i)
  })
})

describe('the switches', () => {
  it('ship off together: the site\'s mailArchive and the server\'s MAIL_ARCHIVE_ON', () => {
    expect(read('src/lib/features.ts')).toMatch(/^\s*mailArchive: false,$/m)
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_ARCHIVE_ON = false$/m)
  })

  it('the Worker follows no switch: it imports neither switch file', () => {
    const source = read('workers/mail-archive/src/index.ts')
    expect(source).not.toMatch(/switches|features|MAIL_ARCHIVE_ON/)
  })
})
