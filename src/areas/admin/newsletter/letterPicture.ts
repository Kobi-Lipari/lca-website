// src/areas/admin/newsletter/letterPicture.ts
//
// A picture in the letter's editor (domain/mail/letterPictures.ts holds the
// rules), while letterPictures is on:
// - LetterPicture, the editor's own block for one picture. It is read from
//   and written as the cleaner's form, a paragraph of its own holding the
//   picture, with its caption after a line break in italics:
//   <p><img src="..." width="N" alt="..."><br><em>Caption</em></p>. Only a
//   picture served from the site's own picture path is read as one; any
//   other picture a person pastes is left out, as the cleaner would.
// - PictureView (./PictureView.tsx), how the block shows in the letter.
// - fileProblem, what the form says of a file it cannot take.
// - shrinkPicture, which makes a chosen JPEG, PNG or WebP file a JPEG at
//   most 600 pixels wide on white, turned the way the camera held it, and
//   small enough for the server to take.

import { Node, ReactNodeViewRenderer } from '@tiptap/react'
import {
  LETTER_PICTURE_FILE_MAX_BYTES,
  LETTER_PICTURE_MAX_BYTES,
  LETTER_PICTURE_MAX_HEIGHT,
  LETTER_PICTURE_MAX_WIDTH,
  LETTER_PICTURE_PATH,
  LETTER_PICTURE_TYPES,
  isPictureName,
} from '@domain/mail/letterPictures'
import { PictureView } from './PictureView'

/** One picture as the letter holds it. */
export interface PictureAttrs {
  src: string
  width: number
  alt: string
  caption: string
}

/** Whether an address is a picture served from the site's own picture path, whatever site it names. */
export function isLetterPictureSrc(src: string): boolean {
  try {
    const url = new URL(src)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
    if (url.search !== '' || url.hash !== '' || !url.pathname.startsWith(LETTER_PICTURE_PATH)) return false
    return isPictureName(url.pathname.slice(LETTER_PICTURE_PATH.length))
  } catch {
    return false
  }
}

/** A paragraph read as a picture: one whose first child is a picture from the site's picture path, or null. */
export function pictureFromParagraph(element: HTMLElement): PictureAttrs | null {
  const image = element.firstElementChild
  if (!image || image.tagName !== 'IMG' || element.firstChild !== image) return null
  const src = image.getAttribute('src') ?? ''
  const width = Number(image.getAttribute('width') ?? '')
  if (!isLetterPictureSrc(src) || !Number.isInteger(width) || width < 1 || width > LETTER_PICTURE_MAX_WIDTH) return null
  const caption = element.querySelector('em')?.textContent ?? ''
  return { src, width, alt: image.getAttribute('alt') ?? '', caption }
}

/** What the editor tells the page about a picture: its place in the letter and what it holds, to change it. */
export interface PictureChange {
  pos: number
  attrs: PictureAttrs
}

export interface LetterPictureOptions {
  /** "Change" was pressed on a picture. */
  onChange: (change: PictureChange) => void
}

/** The picture's block in the letter, as the cleaner keeps it. */
export const LetterPicture = Node.create<LetterPictureOptions>({
  name: 'letterPicture',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { onChange: () => undefined }
  },

  addAttributes() {
    return {
      src: { default: '', rendered: false },
      width: { default: LETTER_PICTURE_MAX_WIDTH, rendered: false },
      alt: { default: '', rendered: false },
      caption: { default: '', rendered: false },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'p',
        // Before a paragraph's own rule, so a picture's paragraph is read as the picture.
        priority: 60,
        getAttrs: (element) => {
          const picture = pictureFromParagraph(element as HTMLElement)
          return picture ? { ...picture } : false
        },
      },
    ]
  },

  renderHTML({ node }) {
    const { src, width, alt, caption } = node.attrs as PictureAttrs
    const image = ['img', { src, width: String(width), alt }] as const
    return caption.trim() !== '' ? ['p', image, ['br'], ['em', caption.trim()]] : ['p', image]
  },

  addNodeView() {
    return ReactNodeViewRenderer(PictureView)
  },
})

/** The JPEG qualities tried in turn, until the picture is small enough for the server. */
const QUALITIES = [0.85, 0.75, 0.6]

/**
 * A chosen file made a JPEG the newsletter can use: at most 600 pixels wide and 2,400 tall, its shape kept, never made
 * larger, turned the way the camera held it, on white where it was see-through, and under the server's 1 MB, trying a
 * lower quality when it is not. Throws when the browser cannot read the file or make the JPEG.
 */
export async function shrinkPicture(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(LETTER_PICTURE_MAX_WIDTH / bitmap.width, LETTER_PICTURE_MAX_HEIGHT / bitmap.height, 1)
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas not supported')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) throw new Error('Failed to encode image')
    if (blob.size <= LETTER_PICTURE_MAX_BYTES || quality === QUALITIES[QUALITIES.length - 1]) return blob
  }
  throw new Error('Failed to encode image')
}

/** Words for a file the page cannot take, or null: none chosen when adding, another kind of file, or over 15 MB. */
export function fileProblem(file: File | null, changing: boolean): string | null {
  if (file === null) return changing ? null : 'Choose a picture to add.'
  if (!LETTER_PICTURE_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP picture.'
  if (file.size > LETTER_PICTURE_FILE_MAX_BYTES) return 'This picture is larger than 15 MB. Choose a smaller one.'
  return null
}
