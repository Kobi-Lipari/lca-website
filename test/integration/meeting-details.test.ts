// The annual meeting's join details: GET /api/meeting (public) and GET and PATCH /api/admin/meeting, through the real
// handlers and guard on the migrated database. Every value here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as adminGet, onRequestPatch as adminPatch } from '../../functions/api/admin/meeting'
import { onRequestGet as publicGet } from '../../functions/api/meeting'
import { onRequestGet as bannersPublic } from '../../functions/api/announcement'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedAdmin, seedMember, seedSeat } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ toolsOn: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return { ...real, get MAIL_TOOLS_ON() { return flags.toolsOn } }
})

const VALID = {
  title: 'Sample spring meeting', intro: 'A sample intro line.', startsAt: '2027-09-05 16:30', lengthMinutes: '90', agenda: 'First item\nSecond item',
  joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '100 000 000', passcode: 'sample1', dialIn: '+1 555 010 0100', bannerLeadHours: '24', banner: '',
}
const OTHERS = { title: '', intro: '', startsAt: '', lengthMinutes: '', agenda: '', joinUrl: '', meetingId: '', passcode: '', dialIn: '', bannerLeadHours: '', banner: '' }
let seq = 0
const person = (role?: string) => seedMember({ fullName: 'Player One', email: `meeting-${++seq}@sample.test.lca`, role })
const patch = (as: string | undefined, body: unknown, aal: 'aal1' | 'aal2' = 'aal2') => invoke(adminPatch, { method: 'PATCH', as, aal, body })
/** Gives the member the seat with that link name now: the seat itself if the migrations made it, else a new one. */
async function hold(slug: string, role: string, memberId: string): Promise<void> {
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(slug).first<{ id: string }>()
  if (!seat) { await seedSeat({ slug, role }, [memberId]); return }
  await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
    .bind(`term-sample-${++seq}`, seat.id, memberId).run()
}
const rows = () => env.DB.prepare(`SELECT actor_id, action, target_label, detail FROM admin_audit_log WHERE action = 'meeting_details_set' ORDER BY rowid`).all<{ actor_id: string; target_label: string; detail: string }>()

beforeEach(async () => {
  resetHarness()
  flags.toolsOn = true
  await env.DB.prepare('DELETE FROM site_settings').run()
  await env.DB.prepare('DELETE FROM board_seat_assignments').run()
  await env.DB.prepare("DELETE FROM admin_audit_log WHERE action = 'meeting_details_set'").run()
})

describe('public GET /api/meeting', () => {
  it('answers an empty object while nothing is filled in', async () => {
    const res = await invoke(publicGet, {})
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ meeting: {}, updatedAt: null })
  })

  it('answers only the fields that are filled in', async () => {
    const admin = await seedAdmin()
    expect((await patch(admin, { ...OTHERS, joinUrl: VALID.joinUrl, meetingId: VALID.meetingId })).status).toBe(200)
    expect(await (await invoke(publicGet, {})).json()).toEqual({ meeting: { joinUrl: VALID.joinUrl, meetingId: VALID.meetingId }, updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/) })
  })

  it('answers an empty object again once every field is cleared, and the row is gone', async () => {
    const admin = await seedAdmin()
    await patch(admin, VALID)
    expect((await patch(admin, OTHERS)).status).toBe(200)
    expect(await (await invoke(publicGet, {})).json()).toEqual({ meeting: {}, updatedAt: null })
    expect(await env.DB.prepare('SELECT 1 FROM site_settings').first()).toBeNull()
  })
})

describe('who may edit', () => {
  it('admits an LCA admin with a second factor, and asks one without it for the second factor', async () => {
    const admin = await seedAdmin()
    expect((await patch(admin, VALID)).status).toBe(200)
    const res = await patch(admin, VALID, 'aal1')
    expect(res.status).toBe(403)
    expect((await res.json<{ mfaRequired?: boolean }>()).mfaRequired).toBe(true)
  })

  it('admits the President seat holder and the Media manager seat holder, whatever their role', async () => {
    const president = await person('member')
    await hold('president', 'President', president)
    const media = await person('lca_officer')
    await hold(MEDIA_MANAGER_SEAT, 'Media manager', media)
    for (const who of [president, media]) {
      expect((await patch(who, VALID)).status).toBe(200)
      expect((await invoke(adminGet, { as: who })).status).toBe(200)
    }
  })

  it('refuses a member, an observer, a club rep, and a person signed out', async () => {
    for (const role of ['member', 'lca_observer', 'lca_officer', 'club_rep']) {
      const who = await person(role)
      expect((await patch(who, VALID)).status, role).toBe(403)
      expect((await invoke(adminGet, { as: who })).status, role).toBe(403)
    }
    expect((await patch(undefined, VALID)).status).toBe(401)
    expect(await env.DB.prepare('SELECT 1 FROM site_settings').first()).toBeNull()
  })

  it('admits the Media manager seat holder only while the mail tools are on; the President seat holder and an admin do not depend on them', async () => {
    const media = await person('member')
    await hold(MEDIA_MANAGER_SEAT, 'Media manager', media)
    const president = await person('member')
    await hold('president', 'President', president)
    flags.toolsOn = false
    expect((await patch(media, VALID)).status).toBe(403)
    expect((await patch(president, VALID)).status).toBe(200)
    expect((await patch(await seedAdmin(), VALID)).status).toBe(200)
  })

  it('stops admitting a seat holder whose term has ended', async () => {
    const president = await person('member')
    await hold('president', 'President', president)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(president).run()
    expect((await patch(president, VALID)).status).toBe(403)
  })
})

describe('saving', () => {
  it('refuses a link that is not https, markup, and long values, and writes nothing', async () => {
    const admin = await seedAdmin()
    for (const bad of [
      { ...VALID, joinUrl: 'http://example.zoom.us/my/a' },
      { ...VALID, joinUrl: 'https://meet.example.org/my/a' },
      { ...VALID, startsAt: '2027-02-30 10:00' },
      { ...VALID, lengthMinutes: '5' },
      { ...VALID, agenda: '<script>x</script>' },
      { ...VALID, joinUrl: 'javascript:alert(1)' },
      { ...VALID, passcode: '<script>x</script>' },
      { ...VALID, meetingId: '1'.repeat(31) },
      { ...VALID, dialIn: 'not a number' },
    ]) {
      const res = await patch(admin, bad)
      expect(res.status).toBe(400)
      expect(typeof (await res.json<{ error: string }>()).error).toBe('string')
    }
    expect(await env.DB.prepare('SELECT 1 FROM site_settings').first()).toBeNull()
    expect((await rows()).results).toHaveLength(0)
  })

  it('trims, keeps what was saved for the admin form, and reads it back', async () => {
    const admin = await seedAdmin()
    await patch(admin, { ...VALID, passcode: '  sample1  ' })
    const res = await invoke(adminGet, { as: admin })
    expect(await res.json()).toEqual({ meeting: VALID })
  })

  it('writes one Admin activity row naming the fields that changed, never their values', async () => {
    const admin = await seedAdmin()
    await patch(admin, VALID)
    await patch(admin, VALID)
    await patch(admin, { ...VALID, passcode: 'sample2' })
    const { results } = await rows()
    expect(results).toHaveLength(2)
    expect(results.every((r) => r.actor_id === admin && r.target_label === 'Annual meeting details')).toBe(true)
    expect(JSON.parse(results[0].detail)).toEqual({ changed: ['title', 'intro', 'startsAt', 'lengthMinutes', 'agenda', 'joinUrl', 'meetingId', 'passcode', 'dialIn', 'bannerLeadHours'] })
    expect(JSON.parse(results[1].detail)).toEqual({ changed: ['passcode'] })
    for (const r of results) for (const v of Object.values(VALID).filter((x) => x.length > 3)) expect(JSON.stringify(r), v).not.toContain(v)
  })
})

/** A Central wall-clock time, "YYYY-MM-DD HH:MM", the given number of hours from now. */
function centralIn(hours: number): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(Date.now() + hours * 3_600_000)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}

describe('the site-wide banner, from GET /api/announcement', () => {
  const ids = async () => (await (await invoke(bannersPublic, {})).json<{ announcements: Array<{ id: string; message: string; linkUrl: string | null; linkLabel: string | null }> }>()).announcements
  const save = async (change: Partial<typeof OTHERS>) => patch(await seedAdmin(), { ...OTHERS, joinUrl: VALID.joinUrl, ...change })

  beforeEach(async () => { await env.DB.prepare('DELETE FROM site_announcements').run() })

  it('shows nothing while no start is set, and nothing without a join link', async () => {
    await save({ startsAt: '' })
    expect(await ids()).toEqual([])
    await patch(await seedAdmin(), { ...OTHERS, startsAt: centralIn(1) })
    expect(await ids()).toEqual([])
  })

  it('comes up a day before the start by default, with the Join link, and not before', async () => {
    await save({ startsAt: centralIn(30) })
    expect(await ids()).toEqual([])
    await save({ startsAt: centralIn(20) })
    const [banner] = await ids()
    expect(banner.id).toBe('meeting-banner')
    expect(banner.linkUrl).toBe(VALID.joinUrl)
    expect(banner.linkLabel).toBe('Join the meeting')
    expect(banner.message).toMatch(/^Annual business meeting: .* Central\.$/)
  })

  it('comes up at the lead time the editor chose, and takes the editor\'s title', async () => {
    await save({ startsAt: centralIn(10), bannerLeadHours: '6', title: 'Sample spring meeting' })
    expect(await ids()).toEqual([])
    await save({ startsAt: centralIn(5), bannerLeadHours: '6', title: 'Sample spring meeting' })
    expect((await ids())[0].message).toMatch(/^Sample spring meeting: /)
  })

  it('stays up through the meeting and two hours after its end, and then the server stops sending it', async () => {
    await save({ startsAt: centralIn(-1), lengthMinutes: '60' })
    expect(await ids()).toHaveLength(1)
    await save({ startsAt: centralIn(-2.5), lengthMinutes: '60' })
    expect(await ids()).toHaveLength(1)
    await save({ startsAt: centralIn(-3.5), lengthMinutes: '60' })
    expect(await ids()).toEqual([])
  })

  it('never shows when the editor turned it off, and sits beside the banners that are stored', async () => {
    await save({ startsAt: centralIn(2), banner: 'off' })
    expect(await ids()).toEqual([])
    await env.DB.prepare("INSERT INTO site_announcements (id, enabled, message) VALUES ('ann-sample', 1, 'Sample banner words.')").run()
    await save({ startsAt: centralIn(2) })
    expect((await ids()).map((b) => b.id)).toEqual(['ann-sample', 'meeting-banner'])
  })
})
