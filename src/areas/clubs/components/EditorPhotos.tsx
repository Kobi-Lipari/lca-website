// src/areas/clubs/components/EditorPhotos.tsx
//
// Cover and photos, a part of the one club editor (WS09 step 36), drawn only
// while photosOn() holds (clubPhotos with clubKeepers): up to six photos of
// the club, each with its description, which is the photo's alt text, in the
// order the page shows them. Photo 1 is marked as the club's cover and share
// picture; it is cut at its centre to each, and there is no crop to choose.
//
// Like the logo, each photo change is saved at once, without Save and
// publish: Add a photo (a picture and its description, both required, the
// picture made at most 1600 pixels wide in the browser before it is sent,
// and a picture the browser cannot open refused in words), Save description,
// Move up and Move down, and Remove, which asks first, naming the photo by
// its number and its description. Each makes one call
// in src/areas/clubs/api.ts and draws the photos the server answers, so the
// part always shows what is stored, and the editor's previews and checklist
// follow it. While a call runs the part's controls are marked shut, never
// disabled, so none drops the focus, and the status says what is happening
// in words; a refusal is said in words beside the part, in the server's own
// words, and keeps what the person typed. A description is checked by the
// server's own rule (domain/clubs/photos.ts) before anything is sent, and
// Enter in a box of this part never sends the editor's form. Each box is
// named for its photo for a screen reader ("Description of photo 2", "of the
// new photo"), and a row's error clears as the person types in its box.
//
// Where the focus goes: after a move, to the same button on the photo it
// moved, or the other one at an end of the list; after a removal, to the
// part's name; and after the sixth photo is added, when the Add a photo box
// leaves the part, to the new photo's description.
//
// No explaining sentence sits beside a control: what the part is for, that
// people need to OK their photo and that no child is named, and what a
// description should say are behind the marks beside the part's name and
// each description (EditorHelp.tsx). For an observer, the editor's shut
// fieldset disables every control here, as it does the rest of the form.
// The words say "your" only to the club's own rep.
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
// Through '@/lib/api', as the club editor reads the clubs calls.
import { addClubPhoto, removeClubPhoto, saveClubPhotos } from '@/lib/api'
import { downscaleToWidth } from '@/lib/resizeImage'
import { cn } from '@/lib/utils'
import { photoSrc } from '@/areas/clubs/clubPage'
import { EditorHelpMark } from '@/areas/clubs/components/EditorHelp'
import { CLUB_PHOTOS_MAX, CLUB_PHOTO_MAX_WIDTH, captionProblem } from '@domain/clubs/photos'
import type { ClubPhoto, ClubPhotosResponse } from '@domain/contracts'

/** What the part's status or alert says after a call. */
type Said = { ok: true; words: string } | { ok: false; words: string }

/** A refusal's words, ending as a sentence does. */
function wordsOf(err: unknown): string {
  const text = err instanceof Error && err.message.trim() ? err.message.trim() : 'The server did not answer'
  return /[.!?]$/.test(text) ? text : `${text}.`
}

/** Said when the browser cannot open the chosen picture. */
const UNREADABLE = 'That picture could not be opened. Choose a JPEG or PNG photo.'

/** The browser could not open the picture to make it smaller. */
class UnreadablePicture extends Error {}

/** A control of the part that a running call marks shut: drawn as shut, its press stopped, its focus kept. */
const SHUT = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-50'

/** The file box: 44px tall, its button drawn as the editor's others, a visible ring on focus. */
const FILE =
  'block min-h-11 w-full rounded-md text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-input file:bg-background file:px-3 file:text-sm file:font-medium file:text-ink focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50'

/** Enter in a box of this part never sends the editor's form. */
const keepEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === 'Enter') e.preventDefault()
}

export function EditorPhotos({
  clubId, own, photos, failed, onPhotos,
}: {
  clubId: string
  /** The club is the reader's own, as for its rep: only then do the words say "your". */
  own: boolean
  /** The club's photos as last answered, photo 1 first; null while they load. */
  photos: readonly ClubPhoto[] | null
  /** The photos could not be read. */
  failed: boolean
  /** The photos the server answered after a change. */
  onPhotos: (photos: ClubPhoto[]) => void
}) {
  // The description each photo's box holds, by the photo's id, while it differs from the stored one.
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [newCaption, setNewCaption] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<{ caption?: string; file?: string; rows?: Record<number, string> }>({})
  const [working, setWorking] = useState<string | null>(null)
  const workingNow = useRef(false)
  const [said, setSaid] = useState<Said | null>(null)
  const fileBox = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLSpanElement>(null)
  // What takes the focus once the answer's photos are drawn: the sixth photo's description as the Add a photo box
  // leaves, the heading if that row is missing; after a move, the button pressed on the photo it moved.
  const focusAfter = useRef<{ photo: number; target: string; orHeading: boolean } | null>(null)
  useEffect(() => {
    const next = focusAfter.current
    if (!next || !(photos ?? []).some((p) => p.id === next.photo)) return
    focusAfter.current = null
    const target = document.querySelector<HTMLElement>(next.target)
    ;(target ?? (next.orHeading ? heading.current : null))?.focus()
  }, [photos])

  const list = photos ?? []
  const full = list.length >= CLUB_PHOTOS_MAX

  /** Runs one call while no other runs, says what happened, and draws what the server answered. */
  async function run(doing: string, call: () => Promise<ClubPhotosResponse>, done: string, after?: (photos: ClubPhoto[]) => void) {
    if (workingNow.current) return
    workingNow.current = true
    setWorking(doing)
    setSaid(null)
    try {
      const answer = await call()
      onPhotos(answer.photos)
      setSaid({ ok: true, words: done })
      after?.(answer.photos)
    } catch (err) {
      if (err instanceof UnreadablePicture) {
        setErrors({ file: UNREADABLE })
        setSaid({ ok: false, words: `The photo was not added: ${UNREADABLE}` })
      } else {
        setSaid({ ok: false, words: `Nothing was changed: ${wordsOf(err)}` })
      }
    } finally {
      workingNow.current = false
      setWorking(null)
    }
  }

  function add() {
    const captionWrong = captionProblem(newCaption)
    const fileWrong = !file ? 'Choose a photo to add.' : !file.type.startsWith('image/') ? 'Choose a picture file, such as a JPEG.' : undefined
    if (captionWrong || fileWrong) {
      setErrors({ caption: captionWrong ?? undefined, file: fileWrong })
      setSaid({ ok: false, words: 'The photo was not added: one field needs a change.' })
      document.getElementById(fileWrong ? 'editor-photo-file' : 'editor-photo-new')?.focus()
      return
    }
    setErrors({})
    void run('Adding the photo. It is made smaller first, then saved.', async () => {
      let blob: Blob
      try {
        blob = await downscaleToWidth(file as File, CLUB_PHOTO_MAX_WIDTH, 0.85)
      } catch {
        throw new UnreadablePicture(UNREADABLE)
      }
      return addClubPhoto(clubId, blob, newCaption.trim())
    }, 'Photo added.', (stored) => {
      setNewCaption('')
      setFile(null)
      if (fileBox.current) fileBox.current.value = ''
      // With the sixth photo the Add a photo box leaves the part, so the focus goes to the new photo's description.
      if (stored.length >= CLUB_PHOTOS_MAX) {
        const added = stored[stored.length - 1]
        // Moved once the row is drawn, by the effect above; with no photo to name, the part's heading takes it now.
        if (added) focusAfter.current = { photo: added.id, target: `#editor-photo-${added.id}`, orHeading: true }
        else heading.current?.focus()
      }
    })
  }

  /** The body that saves the photos in the order given, each with its stored description unless a new one is given. */
  const bodyOf = (order: readonly ClubPhoto[], caption?: { id: number; words: string }) => ({
    photos: order.map((p) => ({ id: p.id, caption: caption && caption.id === p.id ? caption.words : p.caption })),
  })

  function saveCaption(photo: ClubPhoto) {
    const words = drafts[photo.id] ?? photo.caption
    const wrong = captionProblem(words, { added: true })
    if (wrong) {
      setErrors({ rows: { [photo.id]: wrong } })
      setSaid({ ok: false, words: 'The description was not saved: it needs a change.' })
      document.getElementById(`editor-photo-${photo.id}`)?.focus()
      return
    }
    setErrors({})
    void run('Saving the description.', () => saveClubPhotos(clubId, bodyOf(list, { id: photo.id, words: words.trim() })), 'Description saved.', () => {
      setDrafts((d) => {
        const rest = { ...d }
        delete rest[photo.id]
        return rest
      })
    })
  }

  function move(index: number, by: -1 | 1) {
    const to = index + by
    if (to < 0 || to >= list.length) return
    const order = [...list]
    const [moved] = order.splice(index, 1)
    order.splice(to, 0, moved)
    void run('Saving the order.', () => saveClubPhotos(clubId, bodyOf(order)), 'Photo order saved.', (stored) => {
      // The focus stays on the button pressed, on the photo it moved; at an end of the list, on the other button. It is
      // moved once the new order is drawn, by the effect above, so a row put back in its new place keeps it.
      const at = stored.findIndex((p) => p.id === moved.id)
      const way = (by < 0 && at > 0) || (by > 0 && at < stored.length - 1) ? (by < 0 ? 'up' : 'down') : (by < 0 ? 'down' : 'up')
      focusAfter.current = { photo: moved.id, target: `[data-photo-move="${moved.id}-${way}"]`, orHeading: false }
    })
  }

  function remove(photo: ClubPhoto, n: number) {
    if (!window.confirm(`Remove photo ${n}, "${photo.caption}", from ${own ? 'your' : 'the'} club's page? It will no longer show there.`)) return
    void run('Removing the photo.', () => removeClubPhoto(clubId, photo.id), 'Photo removed.', () => {
      setDrafts((d) => {
        const rest = { ...d }
        delete rest[photo.id]
        return rest
      })
      window.setTimeout(() => heading.current?.focus(), 0)
    })
  }

  /** A press of a control while a call runs does nothing. */
  function press(act: () => void) {
    if (workingNow.current) return
    act()
  }
  const shut = working !== null || undefined

  let body: ReactNode
  if (photos === null) {
    body = <p className="text-sm text-ink">{failed ? 'The photos did not load. Reload the page to try again.' : 'Loading the photos…'}</p>
  } else {
    body = (
      <>
        <p className="text-sm text-ink">{list.length === 0 ? 'No photos yet' : `${list.length} of ${CLUB_PHOTOS_MAX} photos`}</p>
        {list.length > 0 && (
          <ol className="space-y-4">
            {list.map((photo, i) => {
              const src = photoSrc(photo.url)
              const id = `editor-photo-${photo.id}`
              const error = errors.rows?.[photo.id]
              const draft = drafts[photo.id] ?? photo.caption
              return (
                <li key={photo.id} data-slot="editor-photo" className="space-y-3 rounded-md border border-hairline p-3">
                  <p className="text-sm font-medium text-ink">
                    {i === 0
                      ? <>Photo 1<span aria-hidden="true"> ·</span> {own ? 'Your' : 'The club\'s'} cover and share picture</>
                      : `Photo ${i + 1}`}
                  </p>
                  {src && (
                    <img src={src} alt={photo.caption} width={160} height={120} className="aspect-[4/3] h-auto w-40 rounded-md border border-hairline bg-surface-2 object-cover" />
                  )}
                  <div className="relative space-y-1.5">
                    <Label htmlFor={id} className="leading-snug">Description<span className="sr-only"> of photo {i + 1}</span></Label>
                    <EditorHelpMark part="photoCaption" tight />
                    <Input
                      id={id} value={draft} autoComplete="off" className="min-h-11 aria-invalid:border-destructive"
                      aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} readOnly={shut}
                      onKeyDown={keepEnter}
                      onChange={(e) => {
                        const value = e.target.value
                        setDrafts((d) => ({ ...d, [photo.id]: value }))
                        // The row's error, and its mark on the box, go as the person types.
                        setErrors((x) => {
                          if (!x.rows?.[photo.id]) return x
                          const rows = { ...x.rows }
                          delete rows[photo.id]
                          return { ...x, rows }
                        })
                      }}
                    />
                    {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" className={cn('min-h-11', SHUT)} aria-disabled={shut} onClick={() => press(() => saveCaption(photo))}>
                      Save description<span className="sr-only">: photo {i + 1}</span>
                    </Button>
                    <Button
                      type="button" variant="outline" className={cn('min-h-11', SHUT)} data-photo-move={`${photo.id}-up`}
                      aria-disabled={shut ?? (i === 0 || undefined)} onClick={() => press(() => move(i, -1))}
                    >
                      Move up<span className="sr-only">: photo {i + 1}</span>
                    </Button>
                    <Button
                      type="button" variant="outline" className={cn('min-h-11', SHUT)} data-photo-move={`${photo.id}-down`}
                      aria-disabled={shut ?? (i === list.length - 1 || undefined)} onClick={() => press(() => move(i, 1))}
                    >
                      Move down<span className="sr-only">: photo {i + 1}</span>
                    </Button>
                    <Button type="button" variant="outline" className={cn('min-h-11', SHUT)} aria-disabled={shut} onClick={() => press(() => remove(photo, i + 1))}>
                      Remove<span className="sr-only">: photo {i + 1}</span>
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
        {full ? (
          <p className="text-sm text-ink">{`${own ? 'Your club shows' : 'The club shows'} ${CLUB_PHOTOS_MAX} photos, the most it can. Remove one to add another.`}</p>
        ) : (
          <div className="space-y-3 rounded-md border border-dashed border-hairline p-3">
            <p className="text-sm font-medium text-ink">Add a photo</p>
            <div className="space-y-1.5">
              <Label htmlFor="editor-photo-file" className="leading-snug">Photo</Label>
              {/* Marked shut rather than disabled while a call runs, as the logo's box is, so it keeps the focus. */}
              <input
                ref={fileBox} id="editor-photo-file" type="file" accept="image/*" className={FILE} aria-disabled={shut}
                aria-invalid={errors.file ? true : undefined} aria-describedby={errors.file ? 'editor-photo-file-error' : undefined}
                onClick={(e) => { if (workingNow.current) e.preventDefault() }}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setFile(e.target.files?.[0] ?? null)
                  setErrors((x) => ({ ...x, file: undefined }))
                }}
              />
              {errors.file && <p id="editor-photo-file-error" className="text-sm text-destructive">{errors.file}</p>}
            </div>
            <div className="relative space-y-1.5">
              <Label htmlFor="editor-photo-new" className="leading-snug">Description<span className="sr-only"> of the new photo</span></Label>
              <EditorHelpMark part="photoCaption" tight />
              <Input
                id="editor-photo-new" value={newCaption} autoComplete="off" className="min-h-11 aria-invalid:border-destructive"
                aria-invalid={errors.caption ? true : undefined} aria-describedby={errors.caption ? 'editor-photo-new-error' : undefined} readOnly={shut}
                onKeyDown={keepEnter}
                onChange={(e) => {
                  setNewCaption(e.target.value)
                  setErrors((x) => ({ ...x, caption: undefined }))
                }}
              />
              {errors.caption && <p id="editor-photo-new-error" className="text-sm text-destructive">{errors.caption}</p>}
            </div>
            <Button type="button" variant="outline" className={cn('min-h-11', SHUT)} aria-disabled={shut} onClick={() => press(add)}>
              Add a photo
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <fieldset className="relative min-w-0 space-y-4 border-0 border-t border-hairline p-0 pt-6" aria-labelledby="editor-part-photos">
      <legend className="mb-3 text-sm font-medium leading-snug">
        <span id="editor-part-photos" ref={heading} tabIndex={-1} className="outline-none">Cover and photos</span>
        <EditorHelpMark part="photos" />
      </legend>
      {body}
      <div role="status" className="text-sm text-ink">
        {working && <p>{working}</p>}
        {said?.ok && <p>{said.words}</p>}
      </div>
      <div role="alert" className="text-sm text-destructive">
        {said && !said.ok && <p>{said.words}</p>}
      </div>
    </fieldset>
  )
}
