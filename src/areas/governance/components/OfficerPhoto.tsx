// src/areas/governance/components/OfficerPhoto.tsx
//
// An officer's photo on a board card, or their initials until there is one.
// OfficerPortrait is the same picture filling a box the caller sizes (the
// Board page's featured officer and its grid). Admins get a small "photo"
// control to add, change or remove it, and BoardBioControl to write the
// short bio shown beside it.
import { useRef, useState, type SyntheticEvent } from 'react'
import { Camera } from 'lucide-react'

import { adminRemoveOfficerPhoto, adminSetBoardBio, adminUploadOfficerPhoto } from '@/lib/api'
import { BOARD_BIO_MAX, cleanBoardBio } from '@domain/members/boardBio'
import { cropToSquare } from '@/lib/resizeImage'
import { cn } from '@/lib/utils'

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?'

/**
 * The stand-in for a photo not yet put up: the brand's navy, which stays navy
 * in dark mode, with the initials in the light gold made for dark grounds and the
 * same thin gold ring a photo has, so a missing photo reads as part of the
 * page rather than an empty box (decision 119).
 */
const PLACEHOLDER = 'flex items-center justify-center bg-brand-navy font-semibold tracking-wide text-gold-on-dark-badge ring-2 ring-lca-gold/40'

export function OfficerPhoto({ name, photoUrl, size = 56, className }: {
  name: string
  photoUrl?: string | null
  size?: number
  className?: string
}) {
  const style = { width: size, height: size }
  if (photoUrl) {
    return (
      <img src={photoUrl} alt={name} width={size} height={size} loading="lazy" style={style}
        className={cn('flex-shrink-0 rounded-full object-cover ring-2 ring-lca-gold/40', className)} />
    )
  }
  return (
    <span aria-hidden style={style}
      className={cn(PLACEHOLDER, 'flex-shrink-0 rounded-full text-sm', className)}>
      {initials(name)}
    </span>
  )
}

/**
 * The photo filling a box whose width and shape the caller's className sets
 * (aspect-square, aspect-[4/5]), cut to fit and kept to its upper part, or the
 * initials in gold on navy until there is a photo. The name is beside it in words, so
 * the picture says nothing more to a screen reader.
 */
export function OfficerPortrait({ name, photoUrl, className, eager = false, capToPhoto = false }: {
  name: string
  photoUrl?: string | null
  className?: string
  /** For the picture at the top of the page, fetched at once rather than when it scrolls near. */
  eager?: boolean
  /**
   * For a picture shown large: once it has loaded, its box is never drawn
   * wider than half the photo's own width in pixels, so a screen with two
   * pixels to each of the page's (most phones and laptops) has a real pixel
   * of the photo for each of its own and the picture stays sharp rather than
   * stretched. A smaller photo makes a smaller picture, never a blurred one.
   */
  capToPhoto?: boolean
}) {
  const [photoWidth, setPhotoWidth] = useState<{ url: string; width: number } | null>(null)
  if (photoUrl) {
    const read = (event: SyntheticEvent<HTMLImageElement>) => {
      const width = event.currentTarget.naturalWidth
      if (width > 0) setPhotoWidth({ url: photoUrl, width })
    }
    const cap = capToPhoto && photoWidth?.url === photoUrl ? { maxWidth: `${Math.max(1, Math.floor(photoWidth.width / 2))}px` } : undefined
    return (
      <img src={photoUrl} alt="" loading={eager ? 'eager' : 'lazy'} onLoad={capToPhoto ? read : undefined} style={cap}
        data-photo-width={capToPhoto && photoWidth?.url === photoUrl ? photoWidth.width : undefined}
        className={cn('block bg-ink/10 object-cover object-[50%_20%]', className)} />
    )
  }
  return (
    <span aria-hidden className={cn(PLACEHOLDER, 'text-2xl', className)}>
      {initials(name)}
    </span>
  )
}

/** Admin control: pick a photo (cropped square in the browser), or remove it. */
export function OfficerPhotoControl({ target, hasPhoto, onChanged }: {
  target: { member?: string; seat?: string }
  hasPhoto: boolean
  onChanged: (photoUrl: string | null) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const { photoUrl } = await adminUploadOfficerPhoto(target, await cropToSquare(file))
      onChanged(photoUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await adminRemoveOfficerPhoto(target)
      onChanged(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-[11px]">
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()}
        className="inline-flex min-h-11 items-center gap-1 text-ink underline-offset-2 hover:underline disabled:opacity-50">
        <Camera className="size-3" /> {busy ? 'Saving…' : hasPhoto ? 'Change photo' : 'Add photo'}
      </button>
      {hasPhoto && !busy && (
        <button type="button" onClick={remove} className="inline-flex min-h-11 items-center text-muted-foreground hover:text-destructive">Remove</button>
      )}
      {error && <span className="text-destructive">{error}</span>}
    </span>
  )
}

/**
 * Admin control: the short bio shown on the Board page for a seat holder or
 * a seat with no member linked. Saved with its own button; an empty box takes
 * the bio down. The limit and its words are domain/members/boardBio.ts's.
 */
export function BoardBioControl({ seatId, target, bio, onSaved }: {
  /** The seat whose card holds the box, so a member on two seats has two boxes with ids of their own. */
  seatId: string
  target: { member?: string; seat?: string }
  bio: string | null | undefined
  onSaved: (bio: string | null) => void
}) {
  const id = `board-bio-${seatId}-${target.member ?? 'seat'}`
  const [text, setText] = useState(bio ?? '')
  const [shown, setShown] = useState(bio ?? null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)

  // A member on two seats has a box on each card: a bio saved on one comes
  // to the other's box too, so a later save there cannot put the old one back.
  if ((bio ?? null) !== shown) {
    setShown(bio ?? null)
    setText(bio ?? '')
  }

  async function save() {
    const cleaned = cleanBoardBio(text)
    if ('problem' in cleaned) {
      setError(cleaned.problem)
      return
    }
    setBusy(true)
    setError(null)
    setStatus('')
    try {
      const saved = await adminSetBoardBio(target, cleaned.bio)
      setText(saved.bio ?? '')
      onSaved(saved.bio)
      setStatus(saved.bio ? 'Bio saved.' : 'Bio taken down.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the bio')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[11px] font-medium text-ink">Short bio on the Board page</label>
      <textarea id={id} value={text} rows={3} disabled={busy} aria-describedby={`${id}-count`}
        onChange={(e) => { setText(e.target.value); setError(null); setStatus('') }}
        className="block w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <button type="button" disabled={busy} onClick={save}
          className="inline-flex min-h-11 items-center font-medium text-ink underline-offset-2 hover:underline disabled:opacity-50">
          {busy ? 'Saving…' : 'Save bio'}
        </button>
        <span id={`${id}-count`} className="text-muted-foreground">{text.trim().length} of {BOARD_BIO_MAX} characters</span>
        <span role="status" className={status ? 'text-ink' : 'sr-only'}>{status}</span>
        {error && <span role="alert" className="text-destructive">{error}</span>}
      </div>
    </div>
  )
}
