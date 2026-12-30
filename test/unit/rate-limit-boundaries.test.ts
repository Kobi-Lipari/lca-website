// test/unit/rate-limit-boundaries.test.ts
//
// What the two guards of WS09 step 25 must stay, read from the tree: the
// limit (functions/utils/rateLimit.ts) and the spam check
// (functions/utils/spamCheck.ts). The limiter's shortest secret is the
// tokens' own; the visitor's address is read only from the header the
// platform sets, in one place; neither guard logs anything but the
// limiter's one fixed line; the spam check sends no address of the visitor;
// the one caller of the limit is the monthly check's confirm endpoint, and
// no file calls the spam check yet; and neither reads a switch.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MIN_SECRET_LENGTH as LIMITER_MIN } from '../../functions/utils/rateLimit'
import { MIN_SECRET_LENGTH as TOKENS_MIN } from '../../functions/utils/tokens'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
const codeOf = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const LIMIT = 'functions/utils/rateLimit.ts'
const SPAM = 'functions/utils/spamCheck.ts'
const CONFIRM = 'functions/api/clubs/confirm/[token].ts'
const server = [...walk('functions'), ...walk('domain'), ...walk('workers').filter((f) => !f.includes('node_modules'))].filter((f) => /\.tsx?$/.test(f))

describe('the limit and the spam check, as the tree holds them', () => {
  it('the limiter counts only with a secret as long as a token needs', () => {
    expect(LIMITER_MIN).toBe(TOKENS_MIN)
    expect(LIMITER_MIN).toBe(32)
  })

  it('reads the visitor\'s address only from the header the platform sets, and only in the limiter', () => {
    const readers = server.filter((f) => /cf-connecting-ip/i.test(codeOf(f)))
    expect(readers).toEqual([LIMIT])
    expect(codeOf(LIMIT)).toContain('export const ADDRESS_HEADER = \'CF-Connecting-IP\'')
    for (const file of server) expect(codeOf(file), file).not.toMatch(/x-forwarded-for|x-real-ip|true-client-ip|remoteip/i)
  })

  it('logs nothing but the limiter\'s one fixed line, which names no address', () => {
    // The spam check logs one fixed line, with no variable in it, and only when its switch is on and the secret is missing.
    expect(codeOf(SPAM).match(/console\.\w+\(/g)).toEqual(['console.error('])
    expect(codeOf(SPAM)).toMatch(/console\.error\('[^'$`]*'\)/)
    expect(codeOf(LIMIT).match(/console\.\w+\([^)]*\)/g)).toEqual(['console.warn(RATE_LIMITS_MISSING_LOG)'])
  })

  it('the spam check sends the secret and the token alone', () => {
    expect(codeOf(SPAM)).toContain('body: new URLSearchParams({ secret, response: token }),')
    expect(codeOf(SPAM)).not.toMatch(/headers\.get|ADDRESS_HEADER/)
  })

  it('the callers of the limit are the confirm endpoint and the contact relay, and the relay is the one caller of the spam check', () => {
    const importsOf = (target: string) => server.filter((f) => f !== target && new RegExp(`['"][./]+(?:utils/)?${target.split('/').pop()!.replace('.ts', '')}['"]`).test(read(f)))
    // The contact relay (WS09 step 26) is the first form to call both.
    const CONTACT = 'functions/api/clubs/[id]/contact.ts'
    // Reply through LCA (WS09 step 27) calls the limit too, counted by the member, and not the spam check.
    const REPLY = 'functions/api/clubs/reply/[token].ts'
    // Moved at WS09 step 28: Suggest an update calls both, and a keeper's reply to a suggestion calls the limit alone.
    const SUGGEST = 'functions/api/clubs/[id]/reports.ts'
    const ANSWER = 'functions/api/admin/clubs/[id]/reports/[reportId].ts'
    // Moved at WS09 step 30: Suggest a club and Start a club calls both.
    const NEW_CLUB = 'functions/api/clubs/reports.ts'
    // Moved at WS09 step 31: Ask to be its named rep calls the limit alone, counted by the member and by the keepers.
    const REP = 'functions/api/clubs/[id]/rep-requests.ts'
    // Moved by the people rework (WS09 checkpoint Z): the keepers' search for the people who run a club calls the limit alone, counted by the keeper.
    const PEOPLE = 'functions/api/admin/clubs/[id]/officers.ts'
    // Moved by WS16 part 3, change F: asking LCA to announce an event calls the limit alone, counted by the member.
    const ASK = 'functions/api/admin/mail/announce-requests.ts'
    // Moved by WS07: a player's report of a result calls the limit alone, counted by the member.
    const REPORT = 'functions/api/tournaments/[id]/games/[gameId]/report.ts'
    // Moved by WS07: following and unfollowing call the limit alone, counted by the member.
    const FOLLOWS = 'functions/api/me/follows.ts'
    // Moved by the self-serve admin: inviting a member and sending a new sign-in link call the limit alone, counted by the admin.
    const INVITE = 'functions/api/admin/members/invite.ts'
    const RESEND = 'functions/api/admin/members/invite/resend.ts'
    // Moved by WS14: the Champions tab's Missing years card sends a general message through POST /api/contact, counted per place (5 an hour), and nothing else there is counted.
    const GENERAL = 'functions/api/contact.ts'
    // Moved by the membership lookup (Am I a member?): the status email calls the limit alone, counted per place.
    const STATUS = 'functions/api/membership/status-email.ts'
    // The guard on the public support and contact forms counts tickets an hour per place (or per member) and calls the limit alone.
    const TICKET_GUARD = 'functions/utils/ticketAbuseGuard.ts'
    // Moved by the sponsor logo upload: an admin's uploads and removals call the limit alone, counted by the admin.
    const SPONSOR_LOGO = 'functions/api/admin/site-settings/sponsors/logo.ts'
    // Moved by Site photos: an admin's saves and uploads and removals of a photo's files call the limit alone, counted by the member.
    const PHOTOS_SAVE = 'functions/api/admin/site-photos.ts'
    const PHOTOS_FILES = 'functions/api/admin/site-photos/files.ts'
    // Gift checkouts, counted by place, and a member's payment lookups on an event, counted by the member, call the limit alone.
    const GIFT = 'functions/api/donations/checkout.ts'
    const PAYMENT_CHECK = 'functions/api/tournaments/[id]/payment-check.ts'
    // The one hourly cap for the costly public doors (outside lookups, a ticket reply).
    const BUSY = 'functions/utils/busy.ts'
    // The member lookup by name, for those who may not read the list, calls the limit alone, counted by the member.
    const LOOKUP = 'functions/api/admin/members.ts'
    // The Directors window's name search, for those who may not read the list, counted by the member.
    const DIRECTORS = 'functions/api/admin/tournaments/[id]/directors.ts'
    expect(importsOf(LIMIT).sort()).toEqual([DIRECTORS, CONTACT, CONFIRM, REPLY, SPAM, SUGGEST, ANSWER, NEW_CLUB, REP, PEOPLE, ASK, REPORT, FOLLOWS, INVITE, RESEND, GENERAL, STATUS, TICKET_GUARD, SPONSOR_LOGO, PHOTOS_SAVE, PHOTOS_FILES, GIFT, PAYMENT_CHECK, BUSY, LOOKUP].sort())
    // Moved by the spam check on the public ticket forms: the general contact endpoint and the support endpoint call it too, through verifyFormSpamCheck.
    const SUPPORT = 'functions/api/support.ts'
    expect(importsOf(SPAM).sort()).toEqual([CONTACT, SUGGEST, NEW_CLUB, GENERAL, SUPPORT].sort())
    expect(codeOf(CONFIRM)).toContain('const counted = await limit(context.env, context.request, LINK_LIMIT_ROUTE, { perHour: LINK_CALLS_AN_HOUR })')
    // Only once the token holds: after the forged link's refusal and before the club is read.
    const code = codeOf(CONFIRM)
    expect(code.indexOf('return refuse(LINK_FORGED, 400)\n')).toBeLessThan(code.indexOf('await limit('))
    expect(code.indexOf('await limit(')).toBeLessThan(code.indexOf('FROM clubs WHERE id = ?'))
  })

  it('neither guard reads a switch, and the secret names are read where they belong', () => {
    for (const file of [LIMIT, SPAM]) expect(codeOf(file), file).not.toMatch(/_ON\b|FEATURES|features|CLUB_EMAIL_HIDDEN|ROSTER_SHORT_NAMES/)
    expect(server.filter((f) => /\bTURNSTILE_SECRET_KEY\b/.test(codeOf(f))).sort()).toEqual(['functions/types.ts', SPAM])
  })
})
