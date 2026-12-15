// functions/utils/pageNotes.ts
//
// The page notes (domain/settings/pageNotes.ts): one row of site_settings each, under "setting.pageNote.<name>",
// its value the plain text. Read for the public answer and for Admin's Site settings page; written by the admin route
// with its log row. Nothing here runs while SITE_SETTINGS_ON (./siteSettingsSwitch) is unset.
import { EMPTY_PAGE_NOTES, PAGE_NOTE_NAMES, pageNoteKey, parsePageNote, type PageNoteName, type PageNotes } from '../../domain/settings/pageNotes'

export interface StoredPageNotes {
  notes: PageNotes
  changed: Partial<Record<PageNoteName, { at: string; byId: string | null }>>
}

/** Every note, empty for one with no row. A database fault reads as no notes, so a page never breaks for it. */
export async function readPageNotes(db: D1Database): Promise<StoredPageNotes> {
  const out: StoredPageNotes = { notes: { ...EMPTY_PAGE_NOTES }, changed: {} }
  try {
    const keys = PAGE_NOTE_NAMES.map(pageNoteKey)
    const { results } = await db
      .prepare(`SELECT key, value, updated_by, updated_at FROM site_settings WHERE key IN (${keys.map(() => '?').join(', ')})`)
      .bind(...keys)
      .all<{ key: string; value: string; updated_by: string | null; updated_at: string }>()
    for (const row of results ?? []) {
      const name = PAGE_NOTE_NAMES.find((n) => pageNoteKey(n) === row.key)
      if (!name) continue
      out.notes[name] = parsePageNote(name, row.value)
      out.changed[name] = { at: row.updated_at, byId: row.updated_by }
    }
  } catch (err) {
    console.error('site settings: the page notes could not be read', err)
  }
  return out
}
