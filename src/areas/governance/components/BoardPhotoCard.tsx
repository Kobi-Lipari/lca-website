// src/areas/governance/components/BoardPhotoCard.tsx
//
// "Your photo on the Board page" on My Profile (decision 19, behind
// boardPhotosSelf): a person who holds a seat the Board page lists puts up or
// removes their own photo there. It reads the Board page's own seat list
// (GET /api/board/seats), so it is drawn exactly for the people that page
// shows as holders, and draws nothing for anyone else or when the list
// cannot be read. The photo is the person's, so one photo shows on every seat
// they hold. The picture is cut square in the browser, as an LCA admin's
// upload is, and its new address shows on the Board page at once. An LCA
// admin can still replace or remove it from the Board page.
//
// Below it, in a section of its own while boardBios is on, "Your bio on the Board page": the same
// person writes the short bio shown beside their photo (PUT on
// /api/board/my-seats), kept by the rule of domain/members/boardBio.ts, which
// an LCA admin's edit on the Board page keeps too. An empty box takes it down.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Camera } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError, getBoardSeats, removeMyBoardPhoto, setMyBoardBio, uploadMyBoardPhoto } from '@/lib/api'
import { BOARD_BIO_MAX, cleanBoardBio } from '@domain/members/boardBio'
import { FEATURES } from '@/lib/features'
import { cropToSquare } from '@/lib/resizeImage'
import { OfficerPhoto } from './OfficerPhoto'

/** "President", "President and Sample Seat", or "A, B and C". */
function seatList(titles: string[]): string {
  if (titles.length <= 1) return titles[0] ?? ''
  return `${titles.slice(0, -1).join(', ')} and ${titles[titles.length - 1]}`
}

/** The words for a refused or failed call: the server's own for a refusal it explains, plain words otherwise. */
function problemWords(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Your session has ended. Sign in again to change your photo.'
    if (err.status === 400 || err.status === 403 || err.status === 413) return err.message
  }
  return fallback
}

export function BoardPhotoCard({ memberId, memberName, onChanged, headingLevel = 2 }: {
  memberId: string
  memberName: string
  /** Called after the photo or the bio is saved or taken down, so a reminder above can read the list again. */
  onChanged?: () => void
  /** 3 on My LCA's roles tab, where the card sits under the Board heading; 2 everywhere else. */
  headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const [seats, setSeats] = useState<string[] | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [bio, setBio] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const question = useRef<HTMLParagraphElement>(null)
  const removeButton = useRef<HTMLButtonElement>(null)
  const uploadButton = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  // The control that takes the focus once a call ends and the controls are enabled again.
  const focusNext = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let cancelled = false
    getBoardSeats()
      .then((all) => {
        if (cancelled) return
        const mine = all.filter((s) => (s.holders ?? []).some((h) => h.member_id === memberId))
        setSeats(mine.map((s) => s.role))
        const me = mine.flatMap((s) => s.holders ?? []).find((h) => h.member_id === memberId)
        setPhotoUrl(me?.photo_url ?? null)
        setBio(me?.bio ?? null)
      })
      .catch(() => {
        if (!cancelled) setSeats([])
      })
    return () => {
      cancelled = true
    }
  }, [memberId])

  // The question is read out as soon as it opens.
  useEffect(() => {
    if (confirming) question.current?.focus()
  }, [confirming])

  useEffect(() => {
    if (busy || !focusNext.current) return
    focusNext.current.focus()
    focusNext.current = null
  }, [busy])

  if (!seats || seats.length === 0) return null

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setStatus('')
    setConfirming(false)
    if (!file) {
      setError('Choose a photo first.')
      uploadButton.current?.focus()
      return
    }
    // Whatever the outcome, Upload has the focus again when it ends.
    focusNext.current = uploadButton.current
    setBusy(true)
    setStatus('Uploading your photo…')
    try {
      let square: Blob
      try {
        square = await cropToSquare(file)
      } catch {
        setStatus('')
        setError('That file could not be read as a picture. Choose a JPEG or PNG.')
        return
      }
      const saved = await uploadMyBoardPhoto(square)
      setPhotoUrl(saved.photoUrl)
      setFile(null)
      if (input.current) input.current.value = ''
      setStatus('Your new photo is up. It shows on the Board page now.')
      onChanged?.()
    } catch (err) {
      setStatus('')
      setError(problemWords(err, 'Your photo could not be saved. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setError(null)
    setBusy(true)
    setStatus('Removing your photo…')
    try {
      await removeMyBoardPhoto()
      setPhotoUrl(null)
      setConfirming(false)
      setStatus('Your photo is removed. Your initials show on the Board page now.')
      onChanged?.()
      // The Remove button has gone with the photo, so the file field takes the focus once it is enabled again.
      focusNext.current = input.current
    } catch (err) {
      setStatus('')
      setError(problemWords(err, 'Your photo could not be removed. Try again.'))
      focusNext.current = confirmButton.current
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
    <section aria-labelledby="board-photo-heading" className="mt-6 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <Camera aria-hidden className="size-5 text-ink" />
        <Heading id="board-photo-heading" className="scroll-mt-24 text-lg font-bold text-ink">Your photo on the Board page</Heading>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        It shows beside your name on the Board page for {seatList(seats)}.
        {seats.length > 1 && ' The same photo shows for each seat.'}
      </p>
      <p className="mt-2 text-sm">
        <Link to="/governance/board" className="font-medium text-ink hover:underline">See the Board page</Link>
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <OfficerPhoto name={memberName} photoUrl={photoUrl} size={96} />
        <p className="text-sm text-ink">
          {photoUrl ? 'This is your photo on the Board page now.' : 'No photo yet. Your initials show in its place.'}
        </p>
      </div>

      <form onSubmit={upload} className="mt-4 max-w-sm space-y-3">
        <div className="space-y-2">
          <Label htmlFor="board-photo-file">Choose a photo</Label>
          <Input
            ref={input}
            id="board-photo-file"
            type="file"
            accept="image/*"
            aria-describedby="board-photo-hint"
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setError(null)
            }}
          />
          <p id="board-photo-hint" className="text-xs text-muted-foreground">
            A JPEG, PNG or other picture of you. It is cut to a square, keeping the upper part of a tall photo, before it is sent.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button ref={uploadButton} type="submit" className="min-h-11 px-4" disabled={busy}>
            Upload
          </Button>
          {photoUrl && (
            <Button
              ref={removeButton}
              type="button"
              variant="outline"
              className="min-h-11 px-4"
              disabled={busy}
              aria-expanded={confirming}
              onClick={() => {
                setError(null)
                setStatus('')
                setConfirming(true)
              }}
            >
              Remove
            </Button>
          )}
        </div>
      </form>

      {confirming && (
        <div className="mt-3 max-w-sm rounded-lg border p-3">
          <p ref={question} tabIndex={-1} className="text-sm text-ink">
            Remove your photo from the Board page? Your initials show in its place until you put up another.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button ref={confirmButton} type="button" variant="destructive" className="min-h-11 px-4" disabled={busy} onClick={remove}>
              Yes, remove it
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 px-4"
              disabled={busy}
              onClick={() => {
                setConfirming(false)
                removeButton.current?.focus()
              }}
            >
              Keep it
            </Button>
          </div>
        </div>
      )}

      <p role="status" className={status ? 'mt-3 text-sm text-ink' : 'sr-only'}>{status}</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
    {FEATURES.boardBios && <BoardBioSection headingLevel={headingLevel} bio={bio} onSaved={(b) => { setBio(b); onChanged?.() }} />}
    </>
  )
}

/** "Your bio on the Board page": the seat holder's own short bio, saved with its own button. */
function BoardBioSection({ bio, onSaved, headingLevel }: { bio: string | null; onSaved: (bio: string | null) => void; headingLevel: 2 | 3 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const id = useId()
  const [text, setText] = useState(bio ?? '')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)

  // The card draws nothing until the seat list has come, and the bio with it,
  // so the box starts from the bio as the Board page shows it.

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus('')
    const cleaned = cleanBoardBio(text)
    if ('problem' in cleaned) {
      setError(cleaned.problem)
      return
    }
    setError(null)
    setBusy(true)
    try {
      const saved = await setMyBoardBio(cleaned.bio)
      onSaved(saved.bio)
      setStatus(saved.bio ? 'Your bio is saved. It shows on the Board page now.' : 'Your bio is taken down.')
    } catch (err) {
      setError(problemWords(err, 'Your bio could not be saved. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="mt-6 rounded-xl border bg-card p-6 shadow-sm">
      <Heading id={`${id}-heading`} className="text-lg font-bold text-ink">Your bio on the Board page</Heading>
      <form onSubmit={save} className="mt-3 max-w-xl space-y-3">
        <div className="space-y-2">
          <Label htmlFor={`${id}-text`}>A few lines about you</Label>
          <textarea id={`${id}-text`} value={text} rows={4} disabled={busy} aria-describedby={`${id}-hint`}
            onChange={(e) => { setText(e.target.value); setError(null) }}
            className="block w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground" />
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            It shows beside your photo. Up to {BOARD_BIO_MAX} characters; {text.trim().length} so far. Leave it empty to take it down.
          </p>
        </div>
        <Button type="submit" className="min-h-11 px-4" disabled={busy}>Save bio</Button>
      </form>
      <p role="status" className={status ? 'mt-3 text-sm text-ink' : 'sr-only'}>{status}</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
  )
}
