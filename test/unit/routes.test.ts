// test/unit/routes.test.ts
// The route scan shared by the route audit and the contract coverage test
// (./routes.ts). The audit keeps its behaviour only if the scan names routes
// the way file routing does, and the coverage test is only as good as its
// reading of which methods a file exports.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { collectRouteFiles, collectRoutes, exportedMethods, fileMethods } from './routes'

const base = mkdtempSync(join(tmpdir(), 'routes-scan-'))
afterAll(() => rmSync(base, { recursive: true, force: true }), 60_000)

function put(rel: string, text = 'export const x = 1') {
  mkdirSync(join(base, rel, '..'), { recursive: true })
  writeFileSync(join(base, rel), text)
}

put('api/tournaments.ts')
put('api/tournaments/[id].ts')
put('api/tournaments/[id]/remind.ts')
put('api/admin/index.ts')
put('api/admin/members/[id]/club.ts')
put('api/ignored.test.ts')
put('api/types.d.ts')
put('api/readme.md', '# not a handler')
put('utils/response.ts')

describe('collectRoutes', () => {
  it('names routes as file routing does: [id] params kept, index.ts takes its folder', () => {
    expect(collectRoutes(base).map((s) => s.join('/')).sort()).toEqual([
      'api/admin',
      'api/admin/members/[id]/club',
      'api/tournaments',
      'api/tournaments/[id]',
      'api/tournaments/[id]/remind',
      'utils/response',
    ])
  })

  it('skips .test.ts, .d.ts and non-TypeScript files', () => {
    const joined = collectRoutes(base).map((s) => s.join('/'))
    expect(joined).not.toContain('api/ignored.test')
    expect(joined).not.toContain('api/types.d')
    expect(joined).not.toContain('api/readme')
  })

  it('applies a prefix to every route', () => {
    expect(collectRoutes(join(base, 'api', 'tournaments'), ['api', 'tournaments']).map((s) => s.join('/')).sort())
      .toEqual(['api/tournaments/[id]', 'api/tournaments/[id]/remind'])
  })

  it('returns the same segments as collectRouteFiles, in the same order', () => {
    expect(collectRoutes(base)).toEqual(collectRouteFiles(base).map((r) => r.segments))
  })
})

describe('collectRoutes on the real functions folder', () => {
  const real = collectRoutes(join(__dirname, '../../functions')).map((s) => s.join('/'))

  it('finds the 205 handler files under api plus the page routes', () => {
    // 88 at the end of checkpoint F; functions/api/search.ts, a new route rather than a moved one, is the 89th since WS02 step 9;
    // functions/api/me/tournament-creation.ts and functions/api/me/payout-request.ts, two new routes, are the 90th and 91st since WS08 step 7;
    // functions/api/mail/unsubscribe/[token].ts and functions/api/mail/preferences/[token].ts, two new routes, are the 92nd and 93rd since WS16 step 3;
    // functions/api/admin/mail/newsletter.ts, newsletter/test.ts and newsletter/stop.ts, three new routes, are the 94th to 96th since WS16 step 4;
    // functions/api/me/media-manager.ts, a new route, is the 97th since WS16 step 6;
    // functions/api/mail/ses-events.ts, the receiver of Amazon's reports, a new route, is the 98th since WS16 step 8;
    // functions/api/admin/clubs/[id]/places.ts, a club's places, a new route, is the 99th since WS09 step 6;
    // functions/api/admin/clubs/[id]/confirm.ts, Still accurate, and functions/api/workspace/region.ts, My region's answer, two new routes, are the 100th and 101st since WS09 step 10.
    // functions/api/clubs/confirm/[token].ts, the monthly check's link, and functions/api/admin/clubs/monthly-check.ts, the LCA admin's button, two new routes, are the 102nd and 103rd since WS09 step 14.
    // functions/api/admin/tournaments/[id]/approval.ts, the LCA admins' wait for a representative's club event, a new route, is the 104th since WS09 step 18.
    // functions/api/admin/mail/newsletter/issue.ts, issue/start.ts and issues.ts, three new routes of WS16 part two, page step 3, are the 105th to 107th since main was brought in.
    // functions/api/admin/mail/newsletter/templates.ts, the newsletter's saved templates, a new route of WS16 part two, is the 108th.
    // functions/api/clubs/[id]/page.ts, the new club page's answer, a new route of WS09 step 20, is the 109th since checkpoint W took main in again.
    // functions/api/clubs/[id]/contact.ts, the contact relay, a new route, is the 110th since WS09 step 26.
    // functions/api/clubs/reply/[token].ts, Reply through LCA, a new route, is the 111th since WS09 step 27.
    // functions/api/clubs/[id]/reports.ts, Suggest an update, and functions/api/admin/clubs/[id]/reports/[reportId].ts, a keeper's answer to it, two new routes, are the 112th and 113th since WS09 step 28.
    // functions/api/clubs/reports.ts, Suggest a club and Start a club, and functions/api/admin/club-reports/[reportId].ts, Mark as handled for its rows, two new routes, are the 114th and 115th since WS09 step 30.
    // functions/api/clubs/[id]/rep-requests.ts, Ask to be its named rep, and functions/api/admin/clubs/[id]/rep-requests/[requestId].ts, a keeper's decision on it, two new routes, are the 116th and 117th since WS09 step 31.
    // functions/api/admin/mail/newsletter/issue/send.ts, the page's real Send, a new route of WS16 part two, is the 118th here: the 110th on main, counted after checkpoint X's eight.
    // functions/api/admin/mail/newsletter/issue/schedule.ts, sending a letter later, a new route of WS16 part two, is the 119th, the mail stream's after main's 118.
    // functions/api/admin/mail/announce-requests.ts, asking LCA to announce an event, a new route of WS16 part 3, change F, is the 120th.
    // functions/api/admin/clubs/[id]/photos.ts, a club's photos for its keepers, and functions/api/clubs/[id]/photos/[photoId].ts, a photo served, two new routes, are the 121st and 122nd since WS09 step 36, after the mail stream's 120th came in first.
    // functions/api/admin/members/import.ts, Add past members (decision 103), a new route, is the 123rd.
    // functions/api/admin/campaigns/preview.ts, Group email's review of a filter, went with the Group email preview's removal (decision 107): 124.
    // functions/api/admin/campaigns/[id]/stop.ts, Group email's own stop, a new route, is the 125th.
    // functions/api/admin/members/names.ts, Admin's "Names to check" (nameParts), a new route, is the 126th.
    // The newsletter letter's pictures add two, functions/api/admin/mail/newsletter/picture.ts and functions/api/letter-images/[name].ts: 128.
    // functions/api/instagram-posts.ts, the home page's Instagram section (instagram switch), a new route: 129.
    // functions/api/feed-stale-report.ts, the stale feed note's report (feedStaleNote switch), a new route: 130.
    // functions/api/admin/campaigns/[id]/schedule.ts, a letter to chosen people's time changed or stopped (migration 0090): 131.
    // functions/api/admin/mail/people-search.ts, the letter pickers' names-only member search: 132.
    // functions/api/home.ts, GET /api/home for the redesigned homepage (WS03): 133.
    // The scanner's ten (WS15): scan/jobs/index.ts, scan/jobs/[id].ts, me/games.ts, me/tournament-games.ts,
    // me/children/[id]/game-sharing.ts, games/[id].ts, games/[id]/photos/[page].ts, games/shared/[slug].ts,
    // tournaments/[id]/scanned-games.ts and admin/tournaments/[id]/scanned-games/[scannedGameId]/unlink.ts: 147.
    // functions/api/me/event-mode.ts, where the signed-in person's events stand (WS02 step 13): 148.
    // functions/api/meeting.ts and functions/api/admin/meeting.ts, the annual meeting's join details, the public read and the editors' read and save: 150. Moved by the News rebuild (WS10) to 155: functions/api/results.ts, functions/api/admin/news.ts and the promote, hide and unhide handlers beside it (the news feed's own functions/api/news.ts was already counted).
    // functions/api/live/now.ts and functions/api/tournaments/[id]/live.ts, the live pages' two public reads (WS07): 157.
    // WS07: tournaments/[id]/games/[gameId]/report.ts, admin/tournaments/[id]/reports.ts and
    // admin/tournaments/[id]/games/[gameId]/confirm.ts for result reports, then me/round-alerts.ts, me/follows.ts and
    // round-alerts/unsubscribe/[token].ts for the round emails: 163.
    // functions/api/events.ts, the events list's one read (WS04): 164.
    // functions/api/events/partner/[slug].ts, a partner listing's read for its page (WS04): 165.
    // functions/api/events/feed.ts, the events list as a calendar feed (WS04): 166.
    // functions/api/admin/manual-events.ts, manual-events/[id].ts and manual-events/[id]/approve.ts for the external tournaments added by hand,
    // admin/event-merges.ts for the not-the-same answers, and admin/members/invite.ts and invite/resend.ts for Invite a member (self-serve admin): 172.
    // functions/api/admin/tournaments/[id]/rounds/[round]/publish.ts, a director's publish and take-back of a round (WS07, WS08): 173.
    // functions/api/series/[id]/standings.ts, the Grand Prix series standings read (gpSeries): 174.
    // functions/api/admin/series.ts, the Grand Prix series list for admins (gpSeries): 178.
    // functions/api/admin/mail-archive.ts, mail-archive/[id].ts and mail-archive/[id]/download.ts, the mail archive's list, one message and its download (mailArchive): 195.
    // functions/api/admin/mail-archive/routes.ts, the forwarding addresses an LCA admin or the President saves and removes (mailArchive): 196.
    // functions/api/admin/mail-archive/[id]/attachment/[index].ts, one attachment of a message as a download (mailArchive): 197.
    // functions/api/admin/queue/recipients.ts, who else gets the morning Needs attention email, made it 202.
    // functions/api/admin/control-room.ts, the control room's read, made it 203.
    // functions/api/me/children/[id]/game-sharing.ts left with the junior sharing OK, so 202.
    // functions/api/admin/tournaments/[id]/cancel.ts, the cancel step, made it 203.
    expect(real.filter((r) => r.startsWith('api/')).length).toBe(205)
    // functions/sitemap.xml.ts, the sitemap, is a page route outside api (WS09 step 24), so the count of api files stands.
    expect(real).toEqual(expect.arrayContaining(['tournaments/[id]', 'clubs/[id]', 'news/[slug]', 'sitemap.xml']))
    // functions/robots.txt.ts, the robots file that names the sitemap, is a page route outside api too (checkpoint W, decision 11).
    expect(real).toContain('robots.txt')
  })

  it('serves the manage page from admin/tournaments/[id]/manage', () => {
    expect(real).toEqual(expect.arrayContaining(['api/admin/tournaments/[id]', 'api/admin/tournaments/[id]/manage']))
  })
})

describe('exportedMethods', () => {
  it('reads every declaration form', () => {
    expect(exportedMethods([
      'export const onRequestGet: PagesFunction<Env> = async () => x',
      'export let onRequestPost = f',
      'export var onRequestPut = f',
      'export async function onRequestPatch() {}',
      'export function onRequestDelete() {}',
      'export const onRequestHead = f',
    ].join('\n')).sort()).toEqual(['DELETE', 'GET', 'HEAD', 'PATCH', 'POST', 'PUT'])
  })

  it('reads a multi-line export list with renames', () => {
    expect(exportedMethods('export {\n  a as onRequestPatch,\n  b as onRequestGet,\n  helper,\n}').sort()).toEqual(['GET', 'PATCH'])
  })

  it('reports a bare onRequest as ALL', () => {
    expect(exportedMethods('export const onRequest = f')).toEqual(['ALL'])
    expect(exportedMethods('export async function onRequest() {}')).toEqual(['ALL'])
  })

  it('ignores a handler that is declared but not exported', () => {
    expect(exportedMethods('const onRequestGet = f\nasync function onRequestPost() {}')).toEqual([])
  })

  it('ignores names that only start like a method or are not methods', () => {
    expect(exportedMethods('export const onRequestFoo = f\nexport const onRequestGetAll = f\nexport const onRequestor = f')).toEqual([])
  })

  it('ignores an export written inside a line comment, a block comment or a string', () => {
    expect(exportedMethods('// export const onRequestPost = f\nexport const onRequestGet = f')).toEqual(['GET'])
    expect(exportedMethods('/*\nexport const onRequestDelete = f\n*/\nexport const onRequestGet = f')).toEqual(['GET'])
    expect(exportedMethods('  // export { a as onRequestPut }\nexport const onRequestGet = f')).toEqual(['GET'])
    expect(exportedMethods('const s = "export const onRequestPut = 1"')).toEqual([])
  })

  it('counts a method once however it is exported', () => {
    expect(exportedMethods('export const onRequestGet = f\nexport { g as onRequestGet }')).toEqual(['GET'])
  })

  it('reads a real file: functions/api/tournaments.ts', () => {
    expect(fileMethods(join(__dirname, '../../functions/api/tournaments.ts')).sort()).toEqual(['GET', 'OPTIONS'])
  })

  it('reads functions/api/admin/tournaments/[id].ts as OPTIONS, PATCH and DELETE only', () => {
    expect(fileMethods(join(__dirname, '../../functions/api/admin/tournaments/[id].ts')).sort()).toEqual(['DELETE', 'OPTIONS', 'PATCH'])
    expect(fileMethods(join(__dirname, '../../functions/api/admin/tournaments/[id]/manage.ts'))).toContain('GET')
  })
})
