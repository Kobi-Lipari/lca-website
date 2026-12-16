// src/areas/admin/mail/peopleDraft.ts
//
// The letter to chosen people's draft, kept in this browser tab's session storage (PeopleLetter.tsx), so a person who
// leaves the page and comes back in the same tab finds the subject, the letter and the people picked where they left
// them. One draft per signed-in member, under a key with their account's id. It lives only in this tab, never reaches
// the server and goes when the tab closes. It is cleared once the letter is sent or scheduled. A browser that refuses
// storage, or a draft that cannot be read, counts as no draft: every read and write is held in try/catch, and the page
// works the same without it.

import type { ApiCampaignRecipient } from '@/lib/api'

/** What a draft holds. */
export interface PeopleDraft {
  subject: string
  bodyHtml: string
  picked: ApiCampaignRecipient[]
  typed: string[]
}

const PREFIX = 'lca-people-letter-draft:'

/** The draft's key for this account, or null when nobody is signed in, when nothing is kept. */
export function draftKey(memberId: string | null | undefined): string | null {
  return memberId ? `${PREFIX}${memberId}` : null
}

function isRecipient(value: unknown): value is ApiCampaignRecipient {
  if (typeof value !== 'object' || value === null) return false
  const r = value as Record<string, unknown>
  return typeof r.id === 'string' && typeof r.email === 'string' && typeof r.full_name === 'string'
}

/** The draft kept for this account, or null when there is none, it cannot be read, or storage refuses. */
export function readDraft(key: string | null): PeopleDraft | null {
  if (!key) return null
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw) as Record<string, unknown>
    if (typeof value.subject !== 'string' || typeof value.bodyHtml !== 'string') return null
    const picked = Array.isArray(value.picked) ? value.picked.filter(isRecipient) : []
    const typed = Array.isArray(value.typed) ? value.typed.filter((e): e is string => typeof e === 'string') : []
    return { subject: value.subject, bodyHtml: value.bodyHtml, picked, typed }
  } catch {
    return null
  }
}

/** Keeps the draft, or takes it away when it holds nothing; storage that refuses keeps nothing, and says nothing. */
export function writeDraft(key: string | null, draft: PeopleDraft, empty: boolean): void {
  if (!key) return
  try {
    if (empty) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, JSON.stringify(draft))
  } catch {
    // A browser that refuses storage keeps no draft; the letter on the page is as it was.
  }
}

/** Takes the draft away once the letter is sent or scheduled. */
export function clearDraft(key: string | null): void {
  if (!key) return
  try {
    window.sessionStorage.removeItem(key)
  } catch {
    // Nothing was kept, so there is nothing to take away.
  }
}
