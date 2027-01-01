// test/unit/contracts-status.test.ts
// REDESIGN_STATUS.md records step 7 (K1d, the ratchet). Only the living parts
// are held to the code: the sum of contracted and pending methods, and the
// pending count, which never rises above the 110 the K1d row gives for the
// close of WS01. The dated step 7 notes are history, and so is that row's
// figure since WS09 step 1 lowered the count: each workstream writes only in
// its own section of the record, so the step that lowers the count says so
// there, and later steps that shrink the pending list or add handlers must
// not have to rewrite them.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contracts } from '../../domain/contracts'
import { PENDING_CONTRACTS, PENDING_COUNT } from './contracts-pending'
import { collectRouteFiles, exportedMethods } from './routes'
import { notFixedPage } from './helpers/fixedPageFiles'

const ROOT = join(__dirname, '../..')
const status = readFileSync(join(ROOT, 'docs/history/REDESIGN_STATUS-2026-11-18.md'), 'utf8')
const functionsDir = join(ROOT, 'functions')

const apiMethods = collectRouteFiles(functionsDir)
  .filter((r) => r.segments[0] === 'api')
  .flatMap((r) => exportedMethods(readFileSync(r.file, 'utf8')).filter((m) => m !== 'OPTIONS'))
const contracted = Object.values(contracts).reduce((n, methods) => n + Object.keys(methods).length, 0)

describe('REDESIGN_STATUS.md, step 7', () => {
  const k1d = status.split('\n').find((l) => l.startsWith('| K1d')) ?? ''

  it('has a K1d row for step 7 that says partial: ratchet', () => {
    expect(k1d).toMatch(/^\| K1d \| .* \| 7 \| \*\*Partial: ratchet\.\*\*/)
  })

  it('states the pending count at the close of WS01, which the file\'s count never rises above', () => {
    expect(k1d).toContain('110 lines, count pinned')
    expect(PENDING_CONTRACTS.length).toBe(PENDING_COUNT)
    expect(PENDING_COUNT).toBeLessThanOrEqual(110)
  })

  it('accounts for every api method: contracted plus pending, and the six that serve a file', () => {
    // GET /api/clubs/[id]/photos/[photoId] (WS09 step 36), GET /api/letter-images/[name] (a newsletter letter's
    // picture) and GET /api/games/[id]/photos/[page] (a scoresheet's photo, WS15) answer with the image, not JSON, so
    // they have no contract and no pending line: test/unit/contract-coverage.test.ts leaves them out, with the reason.
    // WS04's calendar feed, GET /api/events/feed, answers with text/calendar, so it is the fourth left out the same way.
    // A sponsor's logo, GET /api/sponsor-logos/[file], answers with the image, so it is the fifth.
    // The mail archive's download, GET /api/admin/mail-archive/[id]/download, answers with the stored .eml file, so it is the sixth.
    // One attachment of an archived message, GET /api/admin/mail-archive/[id]/attachment/[index], answers with the file, so it is the seventh.
    // One size of a site photo, GET /api/site-photos/[file], answers with the image, so it is the eighth.
    const pictures = 8
    expect(contracted + PENDING_COUNT + pictures).toBe(apiMethods.length)
  })

  it('names each page route outside functions/api as excluded', () => {
    const pageFiles = collectRouteFiles(functionsDir)
      .filter((r) => r.segments[0] !== 'api' && r.segments[0] !== 'utils' && r.segments[0] !== 'db')
      .map((r) => r.file.slice(ROOT.length + 1).split('\\').join('/'))
      .filter((f) => exportedMethods(readFileSync(join(ROOT, f), 'utf8')).length > 0)
      .filter(notFixedPage)
    expect(pageFiles.sort()).toEqual(['functions/about/records/[id].ts', 'functions/assets/[[path]].ts', 'functions/clubs/[id].ts', 'functions/index.ts', 'functions/news/[slug].ts', 'functions/news/rss.xml.ts', 'functions/robots.txt.ts', 'functions/sitemap.xml.ts', 'functions/tournaments/[id].ts', 'functions/tournaments/p/[slug].ts'])
    // functions/index.ts, the page function of `/` that writes the hero picture's preload, is WS03's, and the status record
    // names it in WS03's own entry; step 7's record names the five it found.
    for (const f of pageFiles.filter((p) => p !== 'functions/index.ts')) expect(status, f).toContain(`\`${f}\``)
  })

  it('records the deviations and verify items it resolved', () => {
    expect(status).toContain('**Page routes (step 7).**')
    expect(status).toContain('**Client types (step 7).**')
    for (const item of ['Endpoint count and naming', 'Error response shape', 'Methods on the admin tournament endpoint']) {
      expect(status, item).toContain(`**${item} (step 7).**`)
    }
  })
})
