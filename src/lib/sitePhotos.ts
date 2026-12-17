// src/lib/sitePhotos.ts
//
// The site photos a page draws (sitePhotos; the rules are in domain/settings/sitePhotos.ts). While the switch is off nothing
// is fetched and every place draws its built-in picture, exactly as before. With it on, a place's photo is known as early as
// possible: the home page's function writes the photo it chose into the page as a small JSON note, so the first draw already
// has it (no flash of the built-in picture) and the browser has preloaded the same files. A page without a note asks
// GET /api/site-photos once and picks for itself, a random photo once for the visit when the place says so. A missing answer,
// a failed request and a file that will not load all leave the built-in picture.
import { useSyncExternalStore } from 'react'
import { FEATURES } from '@/lib/features'
import { isSlotId, pickPhoto, safeScrim, type PublicPhoto, type PublicSlot, type SlotId } from '@domain/settings/sitePhotos'

/** The id of the JSON note the home page's function writes into the head. */
export const SITE_PHOTO_NOTE_ID = 'site-photos-note'

type Chosen = Partial<Record<SlotId, PublicPhoto | null>>

let chosen: Chosen = {}
let asked = false
/** Whether the page's note has been read: once, so the snapshot a component reads is the same object until something changes. */
let noted = false
const failed = new Set<string>()
const listeners = new Set<() => void>()
const tell = () => { for (const l of listeners) l() }

/** The photo the page's function already chose, from the note in the head. */
function readNote(): Chosen {
  if (typeof document === 'undefined') return {}
  try {
    const text = document.getElementById(SITE_PHOTO_NOTE_ID)?.textContent
    const raw = text ? (JSON.parse(text) as Record<string, unknown>) : {}
    const out: Chosen = {}
    for (const [slot, photo] of Object.entries(raw)) if (isSlotId(slot) && photo && typeof photo === 'object') out[slot] = photo as PublicPhoto
    return out
  } catch {
    return {}
  }
}

function ask(): void {
  if (asked || !FEATURES.sitePhotos || typeof fetch !== 'function') return
  asked = true
  fetch('/api/site-photos')
    .then((r) => (r.ok ? (r.json() as Promise<{ slots?: Record<string, PublicSlot | null> }>) : null))
    .then((answer) => {
      const next: Chosen = { ...chosen }
      for (const [slot, value] of Object.entries(answer?.slots ?? {})) {
        // A photo the page's function already chose stays: the browser has drawn it and preloaded it.
        if (!isSlotId(slot) || next[slot]) continue
        next[slot] = value ? pickPhoto(value.photos, value.randomOrder) : null
      }
      chosen = next
      tell()
    })
    .catch(() => undefined)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  ask()
  return () => listeners.delete(listener)
}

/** Marks a photo whose file would not load, so its place goes back to the built-in picture. */
export function sitePhotoFailed(id: string): void {
  failed.add(id)
  // A new object, so a component reading the snapshot draws again.
  chosen = { ...chosen }
  tell()
}

/** What the page's note already says, before the first draw, so a place draws its photo at once. */
const snapshot = () => {
  if (!noted && FEATURES.sitePhotos) {
    noted = true
    chosen = { ...readNote() }
  }
  return chosen
}

/** The photo chosen for a place, or null for the built-in picture: while it is not known, when none is chosen, and when its file fails. */
export function useSitePhoto(slot: SlotId): PublicPhoto | null {
  const all = useSyncExternalStore(subscribe, snapshot, () => ({}) as Chosen)
  const photo = FEATURES.sitePhotos ? (all[slot] ?? null) : null
  return photo && !failed.has(photo.id) ? photo : null
}

/** For a test: forget what was read. */
export function resetSitePhotos(): void {
  chosen = {}
  asked = false
  noted = false
  failed.clear()
  tell()
}

/** The navy cover over a photo, at the strength measured for it (a safe strength when there is none): a CSS colour. */
export function photoCover(scrim: unknown): string {
  return `rgba(13,19,34,${safeScrim(scrim)})`
}
