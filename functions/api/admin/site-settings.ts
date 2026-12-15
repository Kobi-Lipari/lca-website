// functions/api/admin/site-settings.ts
//
// GET   /api/admin/site-settings  the eight settings, the change log and the events a setting chosen per event can name
// PATCH /api/admin/site-settings  { name, value, events?, reason? }  one change; the answer is the page again
// PUT   /api/admin/site-settings  { value: { legalName, statusLine, mailingAddress, contactEmail, phone } | null }  the Organization details
//
// Admin's Site settings page (siteSettings). An LCA admin with the second sign-in step only, for reading and for
// changing (requireAdmin). Both answer 404 while SITE_SETTINGS_ON is unset, before anything else.
//
// A change is refused with:
//   400  a value this setting cannot hold, no events for 'chosen', an event that does not exist, or no reason to
//        pause email;
//   409  turning on a setting that is locked (its build switch, or what it needs first, is not there yet); the answer's
//        error says why. Turning a setting off, or pausing email, is never refused for that.
// A change to the value the setting already has writes nothing. Any other is written with its log row in one batch,
// so a change is never kept without its log row: the admin log's 'site_setting_set', with who, when, the value before
// and after, and the reason. The log is read back from there, newest first; the site has no way to change or remove a
// row of it.
import type { Env } from '../../types'
import {
  SETTING_NAMES,
  SETTING_WORDS,
  isPerEvent,
  switchOn,
  validValue,
  valueWords,
  type SettingName,
  type StoredSetting,
} from '../../../domain/settings/siteSettings'
import { adminOrgDetailsRequestSchema, adminSiteSettingRequestSchema, type AdminSiteSettingsResponse, type SiteSettingView } from '../../../domain/contracts/siteSettings'
import { auditId } from '../../utils/admin/auditId'
import { isResponse, requireAdmin } from '../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { GOVERNANCE_TIDY_ON, SITE_SETTINGS_ON } from '../../utils/siteSettingsSwitch'
import { readNextMeeting } from '../../utils/nextMeeting'
import { ORG_DETAILS_KEY, readOrgDetails } from '../../utils/orgDetails'
import { ORG_DETAILS_LABEL, cleanOrgDetails, orgDetailsEmpty, orgDetailsWords } from '../../../domain/settings/orgDetails'
import {
  buildSwitch,
  clearSiteSettingsCache,
  currentValue,
  lockedReason,
  readSiteSettings,
  settingKey,
  type SiteSettings,
} from '../../utils/siteSettings'

/** The admin log's action for a change of a site setting. */
export const SITE_SETTING_ACTION = 'site_setting_set'

/** How many changes the page shows. */
export const LOG_LIMIT = 100

/** How many events the page offers to choose from. */
export const EVENTS_LIMIT = 60

export const PAUSE_REASON_WORDS = 'Give a reason for pausing all newsletter and group email.'
export const CHOOSE_EVENTS_WORDS = 'Choose at least one event.'
export const UNKNOWN_EVENT_WORDS = 'One of the chosen events was not found.'

const NO_STORE = { 'Cache-Control': 'no-store' }

type SiteEnv = Env & { INSTAGRAM_ACCESS_TOKEN?: string; INSTAGRAM_ACCOUNT_ID?: string }

/** Whether a setting works now: a plain switch is on, or a setting chosen per event is on for some event. */
function worksNow(name: SettingName, stored: StoredSetting): boolean {
  const build = buildSwitch(name)
  if (!isPerEvent(name)) return switchOn(name, build, stored)
  if (!build) return false
  return stored.value === 'all' || (stored.value === 'chosen' && stored.events.length > 0)
}

async function namesOf(db: D1Database, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const { results } = await db
    .prepare(`SELECT id, full_name FROM members WHERE id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: string; full_name: string | null }>()
  return new Map((results ?? []).map((r) => [r.id, r.full_name?.trim() || 'An admin']))
}

/** The page: every setting, the newest changes, and the events to choose from. */
export async function sitePage(env: SiteEnv, settings: SiteSettings): Promise<AdminSiteSettingsResponse> {
  const db = env.DB
  const ids = [...new Set(Object.values(settings.changed).map((c) => c?.byId).filter((id): id is string => !!id))]
  const names = await namesOf(db, ids)

  const views: SiteSettingView[] = SETTING_NAMES.map((name) => {
    const stored = currentValue(settings, name)
    const changed = settings.changed[name]
    const words = SETTING_WORDS[name]
    return {
      name,
      group: words.group,
      label: words.label,
      help: words.help,
      kind: isPerEvent(name) ? 'perEvent' : 'switch',
      value: stored.value,
      events: stored.events,
      on: worksNow(name, stored),
      locked: lockedReason(name, env),
      changedAt: changed?.at ?? null,
      changedBy: changed ? (changed.byId ? (names.get(changed.byId) ?? 'An admin') : 'A deleted account') : null,
    }
  })

  const { results: logRows } = await db
    .prepare(
      `SELECT a.created_at, a.detail, a.target_label,
              coalesce(nullif(trim(m.full_name), ''), a.actor_label, 'A deleted account') AS who
         FROM admin_audit_log a LEFT JOIN members m ON m.id = a.actor_id
        WHERE a.action = ?
        ORDER BY a.created_at DESC, a.rowid DESC
        LIMIT ?`,
    )
    .bind(SITE_SETTING_ACTION, LOG_LIMIT)
    .all<{ created_at: string; detail: string | null; target_label: string | null; who: string }>()

  const log = (logRows ?? []).map((row) => {
    let detail: Record<string, unknown>
    try {
      detail = row.detail ? (JSON.parse(row.detail) as Record<string, unknown>) : {}
    } catch {
      detail = {}
    }
    return {
      at: row.created_at,
      by: row.who,
      name: typeof detail.setting === 'string' ? detail.setting : '',
      label: row.target_label ?? '',
      from: typeof detail.from === 'string' ? detail.from : '',
      to: typeof detail.to === 'string' ? detail.to : '',
      reason: typeof detail.reason === 'string' && detail.reason ? detail.reason : null,
    }
  })

  const { results: eventRows } = await db
    .prepare(
      `SELECT id, name, substr(date, 1, 10) AS date FROM tournaments
        WHERE substr(date, 1, 10) >= date('now', '-1 day')
        ORDER BY date ASC, name ASC
        LIMIT ?`,
    )
    .bind(EVENTS_LIMIT)
    .all<{ id: string; name: string; date: string }>()

  const page: AdminSiteSettingsResponse = { settings: views, log, events: (eventRows ?? []).map((e) => ({ id: e.id, name: e.name, date: e.date })) }
  if (GOVERNANCE_TIDY_ON) {
    const meeting = await readNextMeeting(db)
    const byId = meeting?.changedById ?? null
    const who = byId ? ((await namesOf(db, [byId])).get(byId) ?? 'An admin') : meeting ? 'A deleted account' : null
    page.nextMeeting = { value: meeting?.value ?? null, changedAt: meeting?.changedAt ?? null, changedBy: who }
  }
  const org = await readOrgDetails(db)
  const orgBy = org?.changedById ?? null
  const orgWho = orgBy ? ((await namesOf(db, [orgBy])).get(orgBy) ?? 'An admin') : org ? 'A deleted account' : null
  page.orgDetails = { value: org?.value ?? null, changedAt: org?.changedAt ?? null, changedBy: orgWho }
  return page
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON) return errorResponse('Not found', 404)
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  clearSiteSettingsCache()
  const settings = await readSiteSettings(context.env.DB)
  return jsonResponse(await sitePage(context.env, settings), 200, NO_STORE)
}

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON) return errorResponse('Not found', 404)
  const env = context.env as SiteEnv
  const authed = await requireAdmin(context.request, env)
  if (isResponse(authed)) return authed

  const body = await parseBody(context.request, adminSiteSettingRequestSchema)
  if (body instanceof Response) return body
  const name = body.name as SettingName
  if (!validValue(name, body.value)) return errorResponse('That value does not fit this setting.', 400)
  const reason = body.reason?.trim() ?? ''

  const events = body.value === 'chosen' ? [...new Set((body.events ?? []).map((e) => e.trim()).filter(Boolean))] : []
  if (body.value === 'chosen') {
    if (events.length === 0) return errorResponse(CHOOSE_EVENTS_WORDS, 400)
    const { results } = await env.DB
      .prepare(`SELECT id FROM tournaments WHERE id IN (${events.map(() => '?').join(', ')})`)
      .bind(...events)
      .all<{ id: string }>()
    if ((results ?? []).length !== events.length) return errorResponse(UNKNOWN_EVENT_WORDS, 400)
  }

  if (name === 'emailPaused' && body.value === 'on' && !reason) return errorResponse(PAUSE_REASON_WORDS, 400)
  if (name !== 'emailPaused' && body.value !== 'off') {
    const locked = lockedReason(name, env)
    if (locked) return errorResponse(locked, 409)
  }

  clearSiteSettingsCache()
  const before = await readSiteSettings(env.DB)
  if (!before.fromDatabase) return errorResponse('The settings could not be read. Nothing was changed.', 503)
  const old = currentValue(before, name)
  const next: StoredSetting = { value: body.value, events }
  const same = old.value === next.value && old.events.length === next.events.length && old.events.every((e, i) => e === next.events[i])

  if (!same) {
    const db = env.DB
    await db.batch([
      db
        .prepare(
          `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        )
        .bind(settingKey(name), JSON.stringify(next), authed.member.id),
      db
        .prepare(
          `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          auditId(),
          authed.member.id,
          authed.member.email,
          SITE_SETTING_ACTION,
          SETTING_WORDS[name].label,
          JSON.stringify({ setting: name, from: valueWords(old.value, old.events), to: valueWords(next.value, next.events), events: next.events, reason: reason || null }),
        ),
    ])
    clearSiteSettingsCache()
  }

  const after = await readSiteSettings(env.DB)
  return jsonResponse(await sitePage(env, after), 200, NO_STORE)
}

/**
 * PUT /api/admin/site-settings  { value: { legalName, statusLine, mailingAddress, contactEmail, phone } | null }
 * The "Organization details" setting: one change, and the answer is the page again. An LCA admin with the second
 * sign-in step only. A null value, or one with every field empty, clears the details, so the public site goes back to
 * showing none of them. A value is refused with 400 unless each field is plain words within its limit, the contact email
 * looks like an email address and the phone like a phone number (domain/settings/orgDetails.ts). A change to the value
 * already kept writes nothing; any other is written with its log row in one batch, the log naming the fields filled and
 * never their values.
 */
export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireAdmin(context.request, env)
  if (isResponse(authed)) return authed

  const body = await parseBody(context.request, adminOrgDetailsRequestSchema)
  if (body instanceof Response) return body

  let next = null
  if (body.value !== null) {
    const clean = cleanOrgDetails(body.value)
    if (clean.value === null) return errorResponse(clean.error, 400)
    next = orgDetailsEmpty(clean.value) ? null : clean.value
  }

  const old = (await readOrgDetails(env.DB))?.value ?? null
  const same = JSON.stringify(old) === JSON.stringify(next)
  if (!same) {
    const db = env.DB
    const log = db
      .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(
        auditId(),
        authed.member.id,
        authed.member.email,
        SITE_SETTING_ACTION,
        ORG_DETAILS_LABEL,
        JSON.stringify({ setting: 'orgDetails', from: orgDetailsWords(old), to: orgDetailsWords(next), events: [], reason: null }),
      )
    await db.batch([
      next
        ? db
            .prepare(
              `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            )
            .bind(ORG_DETAILS_KEY, JSON.stringify(next), authed.member.id)
        : db.prepare('DELETE FROM site_settings WHERE key = ?').bind(ORG_DETAILS_KEY),
      log,
    ])
    clearSiteSettingsCache()
  }

  return jsonResponse(await sitePage(env, await readSiteSettings(env.DB)), 200, { 'Cache-Control': 'no-store' })
}
