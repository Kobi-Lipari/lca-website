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

describe('the Worker is deployed by its own workflow, the way lca-daily-emails is', () => {
  const workflow = read('.github/workflows/deploy-mail-archive.yml')
  const steps = [...workflow.matchAll(/^ {6}- (?:name: (.+)|uses: (.+)|run: (.+))$/gm)].map((m) => m[1] ?? m[2] ?? m[3])

  it('only this workflow names the mail-archive config, and the daily emails\' workflow does not deploy it', () => {
    for (const file of readdirSync(join(ROOT, '.github/workflows'))) {
      if (file === 'deploy-mail-archive.yml') continue
      expect(read(`.github/workflows/${file}`), file).not.toContain('workers/mail-archive')
    }
    expect(workflow).toContain('npx wrangler deploy --config workers/mail-archive/wrangler.toml')
  })

  it('runs on a push to main that touches the Worker or what it imports, and by hand', () => {
    expect(workflow).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n {4}paths:\n {6}- 'workers\/mail-archive\/\*\*'\n {6}- 'functions\/utils\/\*\*'\n {6}- 'domain\/\*\*'\n {2}workflow_dispatch:/m)
  })

  it('checks the token, waits for the push\'s migrations, makes the bucket and deploys, in that order', () => {
    expect(steps).toEqual([
      'actions/checkout@v4', 'Check the Cloudflare token is configured', "Wait for this push's database migrations", 'actions/setup-node@v4', 'npm ci',
      "Make sure the archive's bucket exists", 'Deploy',
    ])
    expect(workflow).toMatch(/^ {4}name: Deploy lca-mail-archive$/m)
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n {2}actions: read$/m)
    expect(workflow).toContain('actions/workflows/migrate-db.yml/runs?head_sha=$GITHUB_SHA&event=push')
    expect(workflow).toContain('"completed success") echo "The migrations were applied and checked."; exit 0 ;;')
  })

  it('uses the same secrets as the other deploy and never prints one', () => {
    expect(workflow).toContain('secrets.CLOUDFLARE_API_TOKEN')
    expect(workflow).toContain('secrets.CLOUDFLARE_ACCOUNT_ID')
    expect(workflow).not.toMatch(/echo[^\n]*\$\{\{ *secrets/)
  })

  it('creates the bucket only when it is missing, private by leaving it as made, and warns in words when it cannot', () => {
    const bucket = workflow.slice(workflow.indexOf("- name: Make sure the archive's bucket exists"), workflow.indexOf('- name: Deploy'))
    expect(bucket).toContain('npx wrangler r2 bucket info lca-mail-archive')
    expect(bucket).toContain('npx wrangler r2 bucket create lca-mail-archive')
    expect(bucket).toContain('::warning::')
    expect(bucket.replace('no public access', '')).not.toMatch(/public|dev-url|delete|bucket domain/i)
  })

  it('the runbook needs no terminal: the deploy, the bucket, the Email Routing rules and the people each address goes to are all clicks', () => {
    const runbook = read('docs/runbook.md')
    const start = runbook.indexOf('## Starting the mail archive')
    expect(start).toBeGreaterThan(0)
    const section = runbook.slice(start, runbook.indexOf('## Turning a switch on')).replace(/\s+/g, ' ')
    const order = [
      'Deploy mail archive worker',
      'Create bucket',
      'Destination addresses',
      'Forwarding addresses',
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
    expect(section).toContain('Nobody needs a terminal.')
    expect(section).not.toMatch(/npx |npm run|wrangler (deploy|r2|d1)/)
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

describe('migration 0112', () => {
  const sql = read('migrations/0112_mail_archive_search.sql')

  it('adds the text kept for searching and the likely junk flag, each with a default, so a row filed before it keeps working', () => {
    expect(sql).toMatch(/ALTER TABLE `mail_archive` ADD `search_text` text DEFAULT '' NOT NULL;/)
    expect(sql).toMatch(/ALTER TABLE `mail_archive` ADD `likely_junk` integer DEFAULT 0 NOT NULL;/)
    expect((sql.match(/^ALTER TABLE/gm) ?? [])).toHaveLength(2)
  })

  it('only adds two columns: no drop, no rebuild, no change to a row that is there, no new table', () => {
    expect(sql).not.toMatch(/\b(DROP|DELETE|UPDATE|PRAGMA|CREATE|INSERT)\b/i)
  })

  it('leaves migration 0111 as it was: it names neither new column', () => {
    expect(read('migrations/0111_mail_archive.sql')).not.toMatch(/search_text|likely_junk/)
  })

  it('is named in the schema file too, with the same two columns', () => {
    expect(read('functions/db/schema.ts')).toMatch(/searchText: text\('search_text'\)\.default\(''\)\.notNull\(\)/)
    expect(read('functions/db/schema.ts')).toMatch(/likelyJunk: integer\('likely_junk'\)\.default\(0\)\.notNull\(\)/)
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
