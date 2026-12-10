// test/unit/follows-private.test.ts
//
// A follow is private to the follower (WS07). The `follows` table is read by the follower's own endpoint and, once
// followerAlerts is on, by the round-email code under functions/utils/live; no other file under functions reads it,
// so no public answer can carry a follow. The endpoint's every statement is bound to the login's member.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : /\.ts$/.test(name) ? [path] : []
  })

describe('who reads the follows table', () => {
  it('is the follower\'s endpoint and the live utilities alone', () => {
    const readers = files(join(ROOT, 'functions'))
      .filter((f) => /\b(?:FROM|JOIN|INTO|UPDATE)\s+follows\b/i.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length + 1))
      .filter((f) => f !== 'functions/api/me/follows.ts' && !f.startsWith('functions/utils/live/'))
    expect(readers).toEqual([])
  })

  it('binds every statement of the endpoint to the signed-in member', () => {
    const text = readFileSync(join(ROOT, 'functions/api/me/follows.ts'), 'utf8')
    const statements = [...text.matchAll(/prepare\(\s*'([^']*\bfollows\b[^']*)'/g)].map((m) => m[1])
    expect(statements.length).toBeGreaterThanOrEqual(3)
    for (const sql of statements) expect(sql, sql).toMatch(/member_id\s*(=|,)|\(member_id/)
    expect(text).not.toMatch(/body\.(memberId|member_id)/)
  })
})
