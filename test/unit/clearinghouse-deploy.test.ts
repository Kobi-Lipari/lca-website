// The listing sync deploys itself from main, like the other two workers.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8')

describe('deploy-clearinghouse-sync.yml', () => {
  const workflow = read('.github/workflows/deploy-clearinghouse-sync.yml')

  it('runs on a change to the worker or to itself, on main only, and by hand', () => {
    expect(workflow).toContain("branches: [main]")
    expect(workflow).toContain("- 'workers/clearinghouse-sync/**'")
    expect(workflow).toContain("- '.github/workflows/deploy-clearinghouse-sync.yml'")
    expect(workflow).toContain('workflow_dispatch:')
    expect(workflow).toContain('npx wrangler deploy --config workers/clearinghouse-sync/wrangler.toml')
  })

  it('needs no other folder, since the worker imports nothing', () => {
    expect(read('workers/clearinghouse-sync/index.ts')).not.toMatch(/^import /m)
  })
})
