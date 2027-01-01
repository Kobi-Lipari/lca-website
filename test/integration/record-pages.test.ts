// test/integration/record-pages.test.ts
//
// What the server sends for the association's records: one record's page with the record's own title, first words and
// canonical link in its head (functions/about/records/[id].ts), a 404 for an id that is no record, and the records'
// place in the sitemap. Every record here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { resetHarness } from './harness'
import { onRequestGet as recordPage } from '../../functions/about/records/[id]'
import { onRequestGet as sitemap } from '../../functions/sitemap.xml'
import type { Env } from '../../functions/types'

const SITE = 'https://www.example.org'
const SHELL = '<!doctype html><html><head><title>Louisiana Chess Association</title><meta name="description" content="x"></head><body><div id="root"></div></body></html>'

async function add(id: string, category: string, title: string, doc_date: string | null, content: string | null = '<p>Made-up &amp; plain words.</p><p>More.</p>') {
  await env.DB.prepare('INSERT INTO governance_documents (id, category, title, doc_date, content) VALUES (?, ?, ?, ?, ?)').bind(id, category, title, doc_date, content).run()
}

async function ask(handler: unknown, path: string, params: Record<string, string> = {}, db: unknown = env.DB): Promise<{ status: number; text: string; headers: Headers }> {
  const res = await (handler as (c: unknown) => Promise<Response>)({
    request: new Request(`${SITE}${path}`), env: { ...(env as unknown as Env), DB: db, SITE_URL: SITE }, params, data: {}, waitUntil: () => {},
    next: async () => new Response(SHELL, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"shell"' } }),
  })
  return { status: res.status, text: await res.text(), headers: res.headers }
}
const page = (id: string, db?: unknown) => ask(recordPage, `/about/records/${id}`, { id }, db)

beforeEach(async () => {
  await resetHarness()
  await env.DB.prepare('DELETE FROM governance_documents').run()
})

describe("one record's page", () => {
  it("carries the record's own title, first words and address, and no validator of the shell's", async () => {
    await add('fx-m', 'minutes', 'Made-up minutes "2023"', '2023-09-03')
    const { status, text, headers } = await page('fx-m')
    expect(status).toBe(200)
    expect(text).toContain('Made-up minutes')
    expect(text).toContain('Made-up &amp; plain words. More.')
    expect(text).toContain(`<link rel="canonical" href="${SITE}/about/records/fx-m"`)
    expect(headers.get('ETag')).toBeNull()
  })

  it('names the Bylaws page as the address of the bylaws in force', async () => {
    await add('fx-law', 'bylaws', 'Made-up bylaws', '2016-09-01')
    await add('fx-am', 'bylaws', '2018 Amendments', '2018-09-01')
    expect((await page('fx-law')).text).toContain(`<link rel="canonical" href="${SITE}/about/bylaws"`)
    expect((await page('fx-am')).text).toContain(`<link rel="canonical" href="${SITE}/about/records/fx-am"`)
  })

  it('answers 404 for an id that is no record, kept by no one and out of search, and the plain shell when the records cannot be read', async () => {
    const none = await page('nothing')
    expect([none.status, none.headers.get('X-Robots-Tag'), none.headers.get('Cache-Control')]).toEqual([404, 'noindex', 'no-store'])
    const broken = await page('fx', { prepare: () => { throw new Error('made-up failure') } })
    expect([broken.status, broken.text]).toEqual([200, SHELL])
  })
})

describe('the sitemap', () => {
  it('lists each record with a page of its own, newest first, the Records page, and neither the bylaws in force twice nor the old Minutes address', async () => {
    await add('fx-old', 'minutes', 'Made-up minutes', '2019-09-01')
    await add('fx-law', 'bylaws', 'Made-up bylaws', '2020-09-01')
    await add('fx-before', 'bylaws', 'Made-up earlier bylaws', '2010-09-01')
    await add('fx-new', 'treasurer', "Made-up treasurer's report", '2025-09-01')
    await add('..', 'minutes', 'Made-up', '2026-01-01')
    const { status, text } = await ask(sitemap, '/sitemap.xml')
    expect(status).toBe(200)
    const about = [...text.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].slice(SITE.length)).filter((p) => /^\/about\/(records|minutes|bylaws)/.test(p))
    expect(about).toEqual(['/about/bylaws', '/about/records', '/about/records/fx-new', '/about/records/fx-old', '/about/records/fx-before'])
  })
})
