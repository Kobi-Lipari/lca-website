// functions/utils/admin/meetingDetails.ts
//
// Reading and saving the annual meeting's join details in site_settings (migration 0100), under one key whose value
// is a small JSON object. Nothing about a meeting is held in the code: a row that is missing, empty or unreadable
// reads as no details at all.
import type { Env } from '../../types'
import { EMPTY_MEETING, MEETING_FIELDS, filledMeetingDetails, type MeetingDetails } from '../../../domain/meeting/details'

export const MEETING_SETTING_KEY = 'annual_meeting'

/** The saved details, each a string, empty where nothing is filled in. */
export async function readMeetingDetails(db: Env['DB']): Promise<MeetingDetails> {
  const row = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(MEETING_SETTING_KEY).first<{ value: string }>()
  if (!row) return { ...EMPTY_MEETING }
  try {
    const parsed = JSON.parse(row.value) as unknown
    const out: MeetingDetails = { ...EMPTY_MEETING }
    if (typeof parsed === 'object' && parsed !== null) {
      for (const field of MEETING_FIELDS) {
        const v = (parsed as Record<string, unknown>)[field]
        if (typeof v === 'string') out[field] = v
      }
    }
    return out
  } catch {
    return { ...EMPTY_MEETING }
  }
}

/** When the saved details were last changed (UTC, "YYYY-MM-DD HH:MM:SS"), or null when none are saved. */
export async function readMeetingUpdatedAt(db: Env['DB']): Promise<string | null> {
  const row = await db.prepare('SELECT updated_at FROM site_settings WHERE key = ?').bind(MEETING_SETTING_KEY).first<{ updated_at: string | null }>()
  return row?.updated_at ?? null
}

/** Saves the details, or removes the row when every field is empty. */
export async function saveMeetingDetails(db: Env['DB'], details: MeetingDetails, memberId: string): Promise<void> {
  if (Object.keys(filledMeetingDetails(details)).length === 0) {
    await db.prepare('DELETE FROM site_settings WHERE key = ?').bind(MEETING_SETTING_KEY).run()
    return
  }
  await db
    .prepare(
      `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
    .bind(MEETING_SETTING_KEY, JSON.stringify(details), memberId)
    .run()
}
