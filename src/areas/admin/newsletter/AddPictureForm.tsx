// src/areas/admin/newsletter/AddPictureForm.tsx
//
// "A picture", from the Add menu while letterPictures is on, and "Change" on a
// picture in the letter: a small form on the page, under the tools, where the
// event form opens, with no part of the page made inert.
//
// - "Picture": a JPEG, PNG or WebP file from the device, at most 15 MB. The
//   page makes it a JPEG at most 600 pixels wide (shrinkPicture) and sends
//   it to the site's own storage, which answers its address there. To change
//   a picture, a new file is optional: without one the picture stays and only
//   its words change.
// - "Describe the picture": required, the words for people who cannot see
//   it and for a mail app that does not show pictures, in plain words.
// - "Caption (optional)": shown under the picture.
// Added, the picture goes in as a block of its own after the block that holds
// the caret (blockPlace.ts), as an event's line does; changed, it keeps its
// place. The letter then saves itself as for any typing.
//
// It takes the focus into its first field when it opens, and again each time
// it is opened while it is open. Escape and Cancel close it and give the
// focus back to the Add button, or to the letter after a change. A field it
// refuses says why in words beside it, tied to the field for a screen reader,
// and the focus goes to the first refused field, whose words are also said
// aloud. While the picture is sent, the button says so and a status line
// reads it out; a refusal from the site is said in words under the buttons.
// Every control is at least 44 pixels tall.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Editor } from '@tiptap/react'
import { LETTER_PICTURE_FILE_MAX_BYTES, LETTER_PICTURE_TYPES, altProblem, captionProblem } from '@domain/mail/letterPictures'
import { uploadLetterPicture } from '@/lib/api'
import { blockPlace } from './blockPlace'
import { shrinkPicture, type PictureChange } from './letterPicture'

const FIELD = 'h-11 rounded-lg border border-muted-foreground bg-background px-3 text-base font-normal text-ink outline-none focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-focus aria-invalid:border-destructive'
const LABEL = 'flex min-w-[min(100%,14rem)] flex-1 flex-col gap-1 text-sm font-semibold text-ink'
const HINT = 'text-[0.875rem] font-normal text-muted-foreground'
const WRONG = 'text-[0.9375rem] font-semibold text-destructive'

type Field = 'file' | 'alt' | 'caption'

/** Words for a file the page cannot take, or null. */
export function fileProblem(file: File | null, changing: boolean): string | null {
  if (file === null) return changing ? null : 'Choose a picture to add.'
  if (!LETTER_PICTURE_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP picture.'
  if (file.size > LETTER_PICTURE_FILE_MAX_BYTES) return 'This picture is larger than 15 MB. Choose a smaller one.'
  return null
}

export function AddPictureForm({ editor, id, change, opened, onClose }: {
  editor: Editor
  id: string
  /** The picture being changed, or null to add one. */
  change: PictureChange | null
  /** Counts each opening, so a second while the form is open still brings the focus in. */
  opened: number
  onClose: (to: 'add' | 'letter') => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [alt, setAlt] = useState(change?.attrs.alt ?? '')
  const [caption, setCaption] = useState(change?.attrs.caption ?? '')
  const [refused, setRefused] = useState<Partial<Record<Field, string>>>({})
  const [sayFirst, setSayFirst] = useState<Field | null>(null)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const altInput = useRef<HTMLInputElement>(null)
  const captionInput = useRef<HTMLInputElement>(null)
  const live = useRef(true)
  const base = useId()

  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  useEffect(() => {
    setAlt(change?.attrs.alt ?? '')
    setCaption(change?.attrs.caption ?? '')
    setFile(null)
    setRefused({})
    setFailed('')
    if (fileInput.current) fileInput.current.value = ''
    fileInput.current?.focus()
  }, [opened, change])

  const inputs: Record<Field, HTMLInputElement | null> = { file: fileInput.current, alt: altInput.current, caption: captionInput.current }

  async function add() {
    if (sending) return
    const refusals: [Field, string][] = []
    const wrongFile = fileProblem(file, change !== null)
    if (wrongFile) refusals.push(['file', wrongFile])
    const wrongAlt = altProblem(alt)
    if (wrongAlt) refusals.push(['alt', wrongAlt])
    const wrongCaption = captionProblem(caption)
    if (wrongCaption) refusals.push(['caption', wrongCaption])
    if (refusals.length > 0) {
      setRefused(Object.fromEntries(refusals))
      setSayFirst(refusals[0][0])
      inputs[refusals[0][0]]?.focus()
      return
    }
    setFailed('')
    let picture = change ? { src: change.attrs.src, width: change.attrs.width } : null
    if (file) {
      setSending(true)
      try {
        const answer = await uploadLetterPicture(await shrinkPicture(file))
        picture = { src: answer.src, width: answer.width }
      } catch (error) {
        if (!live.current) return
        setSending(false)
        const words = error instanceof Error && error.message.trim() !== '' && !/^Request failed/.test(error.message) ? error.message : ''
        setFailed(words || 'The picture could not be added. Check the connection and try again.')
        return
      }
      if (!live.current) return
      setSending(false)
    }
    if (!picture) return
    const attrs = { src: picture.src, width: picture.width, alt: alt.trim(), caption: caption.trim() }
    if (change) {
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          // The picture where it was when Change was pressed, or, if the letter has moved since, the picture it was.
          const isIt = (pos: number) => {
            const node = tr.doc.nodeAt(pos)
            return node?.type.name === 'letterPicture' && node.attrs.src === change.attrs.src
          }
          let at = change.pos < tr.doc.content.size && isIt(change.pos) ? change.pos : -1
          if (at === -1) {
            tr.doc.descendants((node, pos) => {
              if (at === -1 && node.type.name === 'letterPicture' && node.attrs.src === change.attrs.src) at = pos
              return at === -1
            })
          }
          if (at === -1) return false
          tr.setNodeMarkup(at, undefined, attrs)
          return true
        })
        .run()
    } else {
      // After the block that holds the caret, never over chosen words or inside a heading, as an event's line goes.
      editor.chain().focus().insertContentAt(blockPlace(editor.state.selection), [{ type: 'letterPicture', attrs }, { type: 'paragraph' }]).run()
    }
    onClose('letter')
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose(change ? 'letter' : 'add')
    }
  }

  const why = (field: Field) => refused[field]
  const describedBy = (field: Field, hint: boolean) => [hint ? `${base}-${field}-hint` : '', why(field) ? `${base}-${field}-why` : ''].filter(Boolean).join(' ') || undefined
  const wrong = (field: Field) =>
    why(field) ? (
      <p id={`${base}-${field}-why`} role={field === sayFirst ? 'alert' : undefined} className={WRONG}>
        {why(field)}
      </p>
    ) : null

  return (
    <div
      id={id}
      role="group"
      aria-label={change ? 'Change the picture' : 'Add a picture'}
      className="flex flex-wrap items-start gap-3 border-x border-b border-border bg-background px-3 py-3"
      onKeyDown={onKey}
    >
      <div className={LABEL}>
        <label htmlFor={`${base}-file`}>{change ? 'New picture (optional)' : 'Picture'}</label>
        <input
          ref={fileInput}
          id={`${base}-file`}
          type="file"
          accept={LETTER_PICTURE_TYPES.join(',')}
          aria-invalid={why('file') ? true : undefined}
          aria-describedby={describedBy('file', true)}
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null)
            setRefused((now) => ({ ...now, file: undefined }))
          }}
          className="min-h-11 text-base font-normal text-ink file:mr-3 file:min-h-11 file:rounded-lg file:border-[1.5px] file:border-muted-foreground file:bg-background file:px-3 file:font-semibold file:text-ink focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-focus"
        />
        <p id={`${base}-file-hint`} className={HINT}>
          A JPEG, PNG or WebP file. It is made 600 pixels wide at most.
        </p>
        {wrong('file')}
      </div>
      <div className={LABEL}>
        <label htmlFor={`${base}-alt`}>Describe the picture</label>
        <input
          ref={altInput}
          id={`${base}-alt`}
          type="text"
          autoComplete="off"
          required
          value={alt}
          aria-invalid={why('alt') ? true : undefined}
          aria-describedby={describedBy('alt', true)}
          onChange={(event) => {
            setAlt(event.target.value)
            setRefused((now) => ({ ...now, alt: undefined }))
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void add()
            }
          }}
          className={FIELD}
        />
        <p id={`${base}-alt-hint`} className={HINT}>
          Say what it shows, for people who cannot see it.
        </p>
        {wrong('alt')}
      </div>
      <div className={LABEL}>
        <label htmlFor={`${base}-caption`}>Caption (optional)</label>
        <input
          ref={captionInput}
          id={`${base}-caption`}
          type="text"
          autoComplete="off"
          value={caption}
          aria-invalid={why('caption') ? true : undefined}
          aria-describedby={describedBy('caption', false)}
          onChange={(event) => {
            setCaption(event.target.value)
            setRefused((now) => ({ ...now, caption: undefined }))
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void add()
            }
          }}
          className={FIELD}
        />
        {wrong('caption')}
      </div>
      <div className="flex basis-full flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void add()}
          aria-disabled={sending ? true : undefined}
          className="inline-flex h-11 items-center rounded-lg border border-transparent bg-brand-navy px-4 text-[0.90625rem] font-semibold text-white outline-none focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-focus"
        >
          {sending ? 'Adding the picture' : change ? 'Save the picture' : 'Add the picture'}
        </button>
        <button
          type="button"
          onClick={() => onClose(change ? 'letter' : 'add')}
          className="inline-flex h-11 items-center rounded-lg px-3 text-[0.90625rem] font-semibold text-ink underline underline-offset-3 outline-none focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-focus"
        >
          Cancel
        </button>
        <span role="status" className="text-[0.9375rem] text-ink">
          {sending ? 'Adding the picture.' : ''}
        </span>
      </div>
      {failed !== '' && (
        <p role="alert" className={`${WRONG} basis-full`}>
          {failed}
        </p>
      )}
    </div>
  )
}
