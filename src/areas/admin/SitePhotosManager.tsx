// src/areas/admin/SitePhotosManager.tsx
//
// The places on Admin's Site photos page (sitePhotos): each shows its photos in their order, and for the chosen photo a
// focus point (a click on the picture, or two sliders), a description, the answers about the people in it and the right to
// use it, what is kept of the file, and a preview at a wide screen and at a phone with the dark cover and the reading check.
// A new photo is made into three sizes in the browser, with its privacy softening baked in, and measured from those sizes; they are
// held in memory, shown exactly as they will be stored, and sent only when the place is saved. The chosen file itself is never sent.
// Nothing changes on the site until Save. The server
// checks every field again (functions/api/admin/site-photos.ts); the form runs the same rules first (cleanPhoto) so a mistake
// is named beside the button.
import { PinnedNote } from '@/components/PinnedNote'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatDate, formatTime } from '@/lib/format'
import {
  adminGetSitePhotos, adminRemoveSitePhotoFiles, adminSaveSitePhotos, adminUploadSitePhotoFile, type AdminSlot,
} from '@/areas/admin/sitePhotosApi'
import { loadPixels, pixelsOfBlob, preparePhotoFile, type PreparedPhoto } from '@/areas/admin/sitePhotoFile'
import { lightestBehindWords, type Pixels } from '@/areas/admin/sitePhotoMeasure'
import {
  ALT_MAX, MIN_CONTRAST, NOTE_MAX, PHOTO_FILE_TARGET_BYTES, SOFTENING_WORDS, SOFTENINGS, coverFor, coverGradient, defaultSoftening, photoPath, readingRatio, type SitePhoto, type SlotId, type SlotValue, type Softening, cleanPhoto,
} from '@domain/settings/sitePhotos'
import { needsSecondStep } from '@/areas/admin/secondStep'
import { SecondStepNeeded } from '@/areas/admin/components/SecondStepNeeded'

const when = (stored: string): string => {
  const ms = Date.parse(/[zZ]$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? `${formatDate(ms)}, ${formatTime(ms)}` : stored
}

/** The heroPhoto look's side-to-side shade and the phone band's fade, as stops the cover is raised to. */
const WIDE_STOPS = [{ at: 0, alpha: 0.94 }, { at: 42, alpha: 0.86 }, { at: 100, alpha: 0.3 }]
const PHONE_STOPS = [{ at: 0, alpha: 0.12 }, { at: 15, alpha: 0.8 }, { at: 34, alpha: 0.8 }, { at: 50, alpha: 0.54 }, { at: 100, alpha: 0.54 }]

/** A photo not sent yet has no id of its own: this stands in for one while the form checks it. */
const PLACEHOLDER_ID = 'f'.repeat(32)

const blank = (made: PreparedPhoto, level: Softening): SitePhoto => ({
  id: PLACEHOLDER_ID, type: made.type, widths: made.files.map((f) => f.width), width: made.width, height: made.height, alt: '', focusX: 50, focusY: 50,
  peopleShown: false, peopleAgreed: false, rightsOk: false, softening: level, permissionNote: '', scrim: 0.75,
})

/** What a photo chosen in this visit holds until Save: the chosen file (kept in memory, never sent), the three softened sizes made from it, and the address of the one shown. */
interface Pending {
  file: File
  files: PreparedPhoto['files']
  previewUrl: string
  /** Counts each bake, so a measurement of an older one is never taken for the newest. */
  version: number
  /** Whether the admin chose the level themselves, so ticking and unticking the people box stops moving it. */
  touched: boolean
}

interface Item {
  key: string
  photo: SitePhoto
  pending?: Pending
}

const previewOf = (files: PreparedPhoto['files']): string => URL.createObjectURL((files.find((f) => f.width === 1024) ?? files[files.length - 1]).blob)

export function SitePhotosManager() {
  const [slots, setSlots] = useState<AdminSlot[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The server refused for want of the second sign-in step: the page says so, with the way to set it up.
  const [secondStep, setSecondStep] = useState(false)
  useEffect(() => {
    let cancelled = false
    adminGetSitePhotos()
      .then((d) => { if (!cancelled) setSlots(d.slots) })
      .catch((e: unknown) => { if (!cancelled) { if (needsSecondStep(e)) setSecondStep(true); else setError(e instanceof Error ? e.message : 'Could not load the photos.') } })
    return () => { cancelled = true }
  }, [])
  if (secondStep) return <SecondStepNeeded what="manage the site photos" />
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>
  if (!slots) return <p className="text-sm text-muted-foreground">Loading&hellip;</p>
  return (
    <div className="space-y-8">
      {slots.map((slot) => <SlotEditor key={slot.id} slot={slot} onSaved={setSlots} />)}
    </div>
  )
}

function SlotEditor({ slot, onSaved }: { slot: AdminSlot; onSaved: (slots: AdminSlot[]) => void }) {
  const slotId = slot.id as SlotId
  const headingId = useId()
  const [items, setItems] = useState<Item[]>(() => (slot.value?.photos ?? []).map((photo) => ({ key: photo.id, photo })))
  const [random, setRandom] = useState(slot.value?.randomOrder ?? false)
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [askBuiltIn, setAskBuiltIn] = useState(false)
  const counter = useRef(0)
  const pixels = useRef(new Map<string, Pixels>())
  const movedFocus = useRef(new Set<string>())
  const urls = useRef(new Set<string>())
  const [lightest, setLightest] = useState<Record<string, number>>({})
  const addInput = useRef<HTMLInputElement>(null)
  const replaceInput = useRef<HTMLInputElement>(null)

  // The pictures held in memory are let go when the place is left.
  useEffect(() => {
    const held = urls.current
    return () => { for (const u of held) URL.revokeObjectURL(u) }
  }, [])

  const saved = slot.value
  const photos = items.map((i) => i.photo)
  const dirty = items.some((i) => i.pending) || JSON.stringify({ randomOrder: random, photos }) !== JSON.stringify(saved ?? { randomOrder: false, photos: [] })
  const item: Item | undefined = items[Math.min(selected, items.length - 1)]
  const current = item?.photo
  const index = item ? items.indexOf(item) : -1
  const addressOf = (i: Item): string => i.pending?.previewUrl ?? photoPath(i.photo.id, i.photo.widths.includes(1024) ? 1024 : i.photo.widths[i.photo.widths.length - 1], i.photo.type)

  const problems = useMemo(() => items.flatMap((i, n) => {
    const p = i.photo
    // A photo already on the site was baked when it was added: it cannot be softened now, so the words say to replace it.
    if (!i.pending && p.peopleShown && p.softening === 'none') return [`Photo ${n + 1}: This photo was added without softening. Use Replace photo and choose Light or Medium, or untick the box if there are no people in it.`]
    const r = cleanPhoto({ ...p, id: i.pending ? PLACEHOLDER_ID : p.id })
    return 'error' in r ? [`Photo ${n + 1}: ${r.error}`] : []
  }), [items])

  // The lightest part of the chosen photo at its focus point, measured from the file that will be stored, for the reading check.
  const version = item?.pending?.version ?? 0
  const focusKey = item && current ? `${item.key}:${version}:${current.focusX}:${current.focusY}` : ''
  useEffect(() => {
    if (!item || !current) return
    let cancelled = false
    const target = item
    const p = target.photo
    void (async () => {
      try {
        const cacheKey = `${target.key}:${target.pending?.version ?? 0}`
        let px = pixels.current.get(cacheKey)
        if (!px) {
          px = target.pending ? await pixelsOfBlob(target.pending.files[0].blob) : await loadPixels(photoPath(p.id, p.widths[0], p.type))
          pixels.current.set(cacheKey, px)
        }
        if (cancelled) return
        const l = lightestBehindWords(slotId, px, p.focusX, p.focusY)
        setLightest((prev) => (prev[focusKey] === l ? prev : { ...prev, [focusKey]: l }))
        // A new photo, or one whose focus point moved, is measured again; a saved photo keeps its stored cover until then.
        if (target.pending || movedFocus.current.has(target.key)) {
          const cover = coverFor(l)
          setItems((list) => list.map((q) => (q.key === target.key && q.photo.scrim !== cover ? { ...q, photo: { ...q.photo, scrim: cover } } : q)))
        }
      } catch {
        // No measurement: the preview says so and the cover stays at what it is.
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, slotId])

  function update(key: string, patch: Partial<SitePhoto>) {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, photo: { ...i.photo, ...patch } } : i)))
    setMessage(null)
  }

  function release(i: Item) {
    if (!i.pending) return
    URL.revokeObjectURL(i.pending.previewUrl)
    urls.current.delete(i.pending.previewUrl)
  }

  /** Makes the three sizes of a chosen file at a level and holds them; nothing is sent. */
  async function bake(file: File, level: Softening) {
    const made = await preparePhotoFile(file, slot.minWidth, level)
    const previewUrl = previewOf(made.files)
    urls.current.add(previewUrl)
    return { made, previewUrl }
  }

  async function choose(file: File, replacing: boolean) {
    setBusy(true)
    setMessage(null)
    try {
      const { made, previewUrl } = await bake(file, defaultSoftening(false))
      counter.current += 1
      const added: Item = { key: `new-${counter.current}`, photo: blank(made, 'none'), pending: { file, files: made.files, previewUrl, version: 1, touched: false } }
      if (replacing && item) {
        release(item)
        setItems((list) => list.map((i) => (i.key === item.key ? added : i)))
      } else {
        setItems((list) => [...list, added])
        setSelected(items.length)
      }
      setMessage({ ok: true, text: 'The photo is ready. It is sent when you save. Describe it and answer the questions about it, then save.' })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That photo could not be added.' })
    } finally {
      setBusy(false)
    }
  }

  /** Bakes a new level into the held photo: its sizes are made again from the chosen file, the preview and the measurement follow. */
  async function soften(key: string, level: Softening, touched: boolean) {
    const target = items.find((i) => i.key === key)
    if (!target?.pending) return
    setBusy(true)
    setMessage(null)
    try {
      const { made, previewUrl } = await bake(target.pending.file, level)
      release(target)
      setItems((list) => list.map((i) => (i.key !== key || !i.pending ? i : {
        ...i,
        photo: { ...i.photo, softening: level, type: made.type, widths: made.files.map((f) => f.width), width: made.width, height: made.height },
        pending: { ...i.pending, files: made.files, previewUrl, version: i.pending.version + 1, touched: touched || i.pending.touched },
      })))
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That photo could not be softened.' })
    } finally {
      setBusy(false)
    }
  }

  function setPeople(key: string, shown: boolean) {
    const target = items.find((i) => i.key === key)
    if (!target) return
    update(key, { peopleShown: shown, peopleAgreed: shown ? target.photo.peopleAgreed : false })
    if (!target.pending) return
    // Light is the start whenever people are shown; it goes back to none only if nobody chose a level by hand.
    if (shown && target.photo.softening === 'none') void soften(key, 'light', false)
    if (!shown && !target.pending.touched && target.photo.softening === 'light') void soften(key, 'none', false)
  }

  function move(by: -1 | 1) {
    if (!item) return
    const to = index + by
    if (to < 0 || to >= items.length) return
    const next = [...items]
    ;[next[index], next[to]] = [next[to], next[index]]
    setItems(next)
    setSelected(to)
  }

  function remove() {
    if (!item) return
    release(item)
    setItems((list) => list.filter((i) => i.key !== item.key))
    setSelected((n) => Math.max(0, n - 1))
  }

  function discard() {
    for (const i of items) release(i)
    setItems((slot.value?.photos ?? []).map((photo) => ({ key: photo.id, photo })))
    setRandom(slot.value?.randomOrder ?? false)
    setSelected(0)
    setMessage(null)
  }

  /** Sends the held photos' softened sizes, then saves the place with their new ids. A failure takes back what was sent. */
  async function save(value: 'items' | null, done: string) {
    setBusy(true)
    setMessage(null)
    const sent: string[] = []
    try {
      let body: SlotValue | null = null
      if (value === 'items') {
        const out: SitePhoto[] = []
        for (const i of items) {
          if (!i.pending) { out.push(i.photo); continue }
          let id: string | undefined
          let type = i.photo.type
          for (const f of i.pending.files) {
            const answer = await adminUploadSitePhotoFile(slot.id, f.width, f.blob, id)
            id = answer.id
            type = answer.type
            if (!sent.includes(id)) sent.push(id)
          }
          out.push({ ...i.photo, id: id!, type })
        }
        body = out.length === 0 ? null : { randomOrder: random, photos: out }
      }
      const next = await adminSaveSitePhotos(slot.id, body)
      setAskBuiltIn(false)
      // What was saved is what the form holds now: the photos as the server keeps them, with nothing held in memory.
      for (const i of items) release(i)
      const kept = next.slots.find((q) => q.id === slot.id)?.value
      setItems((kept?.photos ?? []).map((photo) => ({ key: photo.id, photo })))
      setRandom(kept?.randomOrder ?? false)
      setSelected(0)
      onSaved(next.slots)
      setMessage({ ok: true, text: done })
    } catch (e) {
      for (const id of sent) { try { await adminRemoveSitePhotoFiles(id) } catch { /* A stray file is harmless. */ } }
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not save.' })
    } finally {
      setBusy(false)
    }
  }

  function onFocusClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (!item || !current) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = Math.round(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)))
    const y = Math.round(Math.min(100, Math.max(0, ((e.clientY - box.top) / box.height) * 100)))
    movedFocus.current.add(item.key)
    update(item.key, { focusX: x, focusY: y })
  }

  const ratio = current && lightest[focusKey] !== undefined ? readingRatio(lightest[focusKey], current.scrim) : null
  const url = item ? addressOf(item) : ''
  const lockedSoftening = !!item && !item.pending

  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-xl font-semibold text-ink">{slot.name}</h2>
        <p className="text-sm text-muted-foreground">
          {saved ? `${saved.photos.length === 1 ? '1 photo' : `${saved.photos.length} photos`} chosen${slot.changedAt ? `. Last changed ${when(slot.changedAt)}${slot.changedBy ? ` by ${slot.changedBy}` : ''}.` : '.'}` : 'No photo chosen: the site draws its built-in picture.'}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">{slot.where} {slot.decorative ? 'It is a picture behind words, so a screen reader skips it; the description is kept for admins.' : ''}</p>

      {message && <PinnedNote><p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{message.text}</p></PinnedNote>}

      <div>
        <p className="mb-2 text-sm font-semibold">Photos in this place</p>
        {items.length === 0 && <p className="mb-2 text-sm text-muted-foreground">None yet. Add a photo, or leave it to show the built-in picture.</p>}
        <ul className="flex flex-wrap gap-3">
          {items.map((i, n) => (
            <li key={i.key} className="w-40">
              <button
                type="button"
                aria-pressed={n === index}
                aria-label={`Photo ${n + 1}${i.photo.alt ? `: ${i.photo.alt}` : ' (not described yet)'}`}
                onClick={() => setSelected(n)}
                className={`relative block h-24 w-full overflow-hidden rounded-md border-2 bg-surface-2 ${n === index ? 'border-lca-gold ring-1 ring-brand-navy' : 'border-transparent'}`}
              >
                <img src={i.pending?.previewUrl ?? photoPath(i.photo.id, i.photo.widths[0], i.photo.type)} alt="" className="size-full object-cover" style={{ objectPosition: `${i.photo.focusX}% ${i.photo.focusY}%` }} />
                <span aria-hidden="true" className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-brand-navy text-xs font-bold text-white">{n + 1}</span>
              </button>
            </li>
          ))}
          {items.length < slot.maxPhotos && (
            <li className="w-40">
              <Button type="button" variant="outline" className="h-24 w-full whitespace-normal border-dashed" disabled={busy} onClick={() => addInput.current?.click()}>
                {busy ? 'Working…' : <>Add a photo<br />(up to {slot.maxPhotos})</>}
              </Button>
              <input ref={addInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={`Add a photo to ${slot.name}`}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f, false) }} />
            </li>
          )}
        </ul>
        <p className="mt-2 text-sm text-muted-foreground">{slot.recommended} Each photo is kept in three sizes of about {Math.round(PHOTO_FILE_TARGET_BYTES / 1024)} KB or less, and camera and location details are removed. The file you choose stays on your computer: only the three sizes are sent, and only when you save.</p>
      </div>

      {items.length > 1 && (
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-5 accent-brand-navy" checked={random} onChange={(e) => setRandom(e.target.checked)} />
          <span><b>Show in random order.</b> On: each page load shows a random photo. Off: the first photo in the list shows, and the order below says which. Nothing moves while a visitor is on the page.</span>
        </label>
      )}

      {item && current && (
        <div className="grid gap-6 border-t border-border pt-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <p className="text-sm font-semibold" id={`${headingId}-focus`}>Photo {index + 1}: choose what stays in view</p>
            <button
              type="button"
              onClick={onFocusClick}
              aria-labelledby={`${headingId}-focus`}
              aria-describedby={`${headingId}-focus-help`}
              className="relative block w-full cursor-crosshair overflow-hidden rounded-lg border border-border"
            >
              <img src={url} alt="" width={current.width} height={current.height} className="block h-auto w-full" />
              <span aria-hidden="true" className="absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-lca-gold ring-2 ring-brand-navy" style={{ left: `${current.focusX}%`, top: `${current.focusY}%` }} />
            </button>
            <p id={`${headingId}-focus-help`} className="text-sm text-muted-foreground">Click the picture to move the ring, or use the two sliders. The ring marks the part that stays in view on a wide screen and on a phone.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">Left to right: {current.focusX}%
                <input type="range" min={0} max={100} value={current.focusX} className="mt-1 block h-8 w-full accent-brand-navy"
                  onChange={(e) => { movedFocus.current.add(item.key); update(item.key, { focusX: Number(e.target.value) }) }} />
              </label>
              <label className="block text-sm">Up and down: {current.focusY}%
                <input type="range" min={0} max={100} value={current.focusY} className="mt-1 block h-8 w-full accent-brand-navy"
                  onChange={(e) => { movedFocus.current.add(item.key); update(item.key, { focusY: Number(e.target.value) }) }} />
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1">
              <label htmlFor={`${headingId}-alt`} className="text-sm font-semibold">Describe the photo in plain words (required)</label>
              <Textarea id={`${headingId}-alt`} value={current.alt} maxLength={ALT_MAX} rows={3} onChange={(e) => update(item.key, { alt: e.target.value })} aria-describedby={`${headingId}-alt-help`} />
              <p id={`${headingId}-alt-help`} className="text-sm text-muted-foreground">What a person using a screen reader would hear if the photo is shown as content. {[...current.alt].length} of {ALT_MAX} characters. Say what is in it, not &ldquo;photo of&rdquo;.</p>
            </div>

            <fieldset className="space-y-1">
              <legend className="text-sm font-semibold">People and rights (both required)</legend>
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1 size-5 accent-brand-navy" checked={current.peopleShown} disabled={busy} onChange={(e) => setPeople(item.key, e.target.checked)} />
                <span>This photo shows people</span>
              </label>
              {current.peopleShown && (
                <label className="ml-8 flex min-h-11 items-start gap-3 border-l-[3px] border-lca-gold pl-3 text-sm">
                  <input type="checkbox" className="mt-1 size-5 accent-brand-navy" checked={current.peopleAgreed} onChange={(e) => update(item.key, { peopleAgreed: e.target.checked })} />
                  <span><b>The people in this photo have agreed to its use</b> (for a child, a parent or guardian has agreed). Required to save.</span>
                </label>
              )}
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1 size-5 accent-brand-navy" checked={current.rightsOk} onChange={(e) => update(item.key, { rightsOk: e.target.checked })} />
                <span><b>We have the right to use this photo</b> (we took it, or we have permission from whoever did). Required to save.</span>
              </label>
              <div className="space-y-1 pt-1">
                <label htmlFor={`${headingId}-note`} className="text-sm font-semibold">Where the permission is kept (optional, never shown on the site)</label>
                <Input id={`${headingId}-note`} className="min-h-11" value={current.permissionNote} maxLength={NOTE_MAX} onChange={(e) => update(item.key, { permissionNote: e.target.value })} />
              </div>
            </fieldset>

            <div className="space-y-1">
              <label htmlFor={`${headingId}-soft`} className="text-sm font-semibold">Privacy softening</label>
              <select
                id={`${headingId}-soft`}
                className="block min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={current.softening}
                disabled={busy || lockedSoftening}
                aria-describedby={`${headingId}-soft-help`}
                onChange={(e) => void soften(item.key, e.target.value as Softening, true)}
              >
                {SOFTENINGS.map((level) => (
                  <option key={level} value={level} disabled={level === 'none' && current.peopleShown}>{SOFTENING_WORDS[level]}</option>
                ))}
              </select>
              <p id={`${headingId}-soft-help`} className="text-sm text-muted-foreground">
                {current.peopleShown
                  ? 'This photo shows people, so it is always softened at least a little (Light): faces are not shown sharp on the site, and nobody can turn that off. '
                  : 'None leaves the photo sharp. Light is a gentle blur and Medium takes away the features of a face. '}
                {lockedSoftening
                  ? 'This photo is already on the site with its softening; to change it, use Replace photo and choose it again. '
                  : 'The softening is applied here, before anything is sent: the sharp file you chose stays on your computer and is never sent. The preview shows exactly what will be kept.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => replaceInput.current?.click()}>Replace photo</Button>
              <input ref={replaceInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Replace this photo with another"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f, true) }} />
              <Button type="button" variant="outline" className="min-h-11" disabled={busy || index === 0} onClick={() => move(-1)}>Move earlier</Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={busy || index === items.length - 1} onClick={() => move(1)}>Move later</Button>
              <Button type="button" variant="outline" className="min-h-11 border-destructive text-destructive" disabled={busy} onClick={remove}>Remove photo</Button>
            </div>
          </div>
        </div>
      )}

      {item && current && (
        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-sm font-semibold">How it will look</p>
          <p className="text-sm text-muted-foreground">The same crop, softening and dark cover the site uses, drawn with example words. The cover is measured from the photo so the words stay readable.</p>
          <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.9fr)_minmax(0,0.62fr)]">
            <figure>
              <div className="relative overflow-hidden rounded-lg border border-border bg-brand-navy text-white" style={{ aspectRatio: `${slot.wide.width} / ${slot.wide.height}` }} data-slot="preview-wide">
                <img src={url} alt="" className="absolute inset-0 size-full object-cover" style={{ objectPosition: `${current.focusX}% ${current.focusY}%` }} />
                <div className="absolute inset-0" style={{ background: coverGradient(90, WIDE_STOPS, current.scrim) }} />
                <div className="absolute inset-y-0 left-0 flex w-[56%] flex-col justify-center px-[5%]">
                  <p className="font-serif text-[clamp(16px,2.4vw,27px)] font-semibold leading-tight">Find your next game in Louisiana.</p>
                  <p className="mt-2 text-[clamp(10px,1.3vw,14px)]" style={{ color: '#DFE4EF' }}>Tournaments, clubs and scholastic chess across Louisiana.</p>
                  <p className="mt-2 text-[clamp(9px,1vw,11px)] font-semibold uppercase tracking-wider" style={{ color: '#E2C873' }}>Next up</p>
                </div>
              </div>
              <figcaption className="mt-1 text-xs text-muted-foreground">Wide screen ({slot.wide.width} pixels)</figcaption>
            </figure>
            <figure>
              <div className="relative max-w-[240px] overflow-hidden rounded-lg border border-border bg-brand-navy text-white" style={{ aspectRatio: '390 / 560' }} data-slot="preview-phone">
                <img src={url} alt="" className="absolute inset-x-0 top-0 h-[59%] w-full object-cover" style={{ objectPosition: `${current.focusX}% ${current.focusY}%` }} />
                <div className="absolute inset-x-0 top-0 h-[59%]" style={{ background: coverGradient(180, PHONE_STOPS, current.scrim) }} />
                <div className="absolute inset-x-0 bottom-0 top-0 flex flex-col px-[7%] pt-[12%]">
                  <p className="font-serif text-[19px] font-semibold leading-tight">Find your next game in Louisiana.</p>
                </div>
              </div>
              <figcaption className="mt-1 text-xs text-muted-foreground">Phone ({slot.phone.width} pixels)</figcaption>
            </figure>
          </div>
          <p role="status" className={`rounded-md border px-3 py-2 text-sm ${ratio !== null && ratio >= MIN_CONTRAST ? 'border-ok/40 bg-ok/10' : 'border-border bg-surface-2'}`}>
            {ratio === null
              ? 'Measuring the photo…'
              : <><b>The words stay readable.</b> The lightest part of this photo behind the words is about {Math.round(lightest[focusKey] * 100)}% light, so the site adds a {Math.round(current.scrim * 100)}% dark cover. The faintest words on the page (the gold label) measure {ratio.toFixed(1)} to 1; the site needs {MIN_CONTRAST} to 1. A darker photo needs less cover and shows livelier.</>}
          </p>
        </div>
      )}

      {problems.length > 0 && dirty && (
        <ul className="space-y-1 text-sm text-destructive" aria-label="What is still needed before you can save">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button type="button" className="min-h-11" disabled={busy || !dirty || problems.length > 0} onClick={() => void save('items', items.length === 0 ? 'Saved. The site draws its built-in picture.' : 'Saved. The site shows it within a minute.')}>
          Save this place
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy || !dirty} onClick={discard}>Discard changes</Button>
        {saved && !askBuiltIn && <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setAskBuiltIn(true)}>Go back to the built-in picture</Button>}
        {askBuiltIn && (
          <span className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-1 text-sm" role="group" aria-label="Confirm going back to the built-in picture">
            Take every photo here down?
            <Button type="button" variant="destructive" className="min-h-11" disabled={busy} onClick={() => void save(null, 'Done. The site draws its built-in picture.')}>Yes, go back</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setAskBuiltIn(false)}>Keep the photos</Button>
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">Saving writes who, when and what changed to Admin activity. The photo itself is never copied there.</p>
    </section>
  )
}
