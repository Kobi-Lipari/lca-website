// src/areas/admin/newsletter/PictureView.tsx
//
// How a picture's block (LetterPicture in ./letterPicture.ts) shows in the
// letter: the picture at its own width, no wider than the letter, with its
// alt text, its caption under it, and two buttons, "Change" (the picture, its
// description or its caption, in the form the Add menu opens) and "Remove".
// Both say which picture they are for.

import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import type { LetterPictureOptions, PictureAttrs } from './letterPicture'

const BUTTON =
  'inline-flex min-h-11 items-center rounded-lg border-[1.5px] border-muted-foreground bg-background px-3 font-sans text-[0.90625rem] font-semibold text-ink outline-none focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-focus'

/** The picture in the letter, with its caption, and Change and Remove. */
export function PictureView({ node, getPos, deleteNode, extension }: NodeViewProps) {
  const { src, width, alt, caption } = node.attrs as PictureAttrs
  const options = extension.options as LetterPictureOptions
  const named = alt.trim() !== '' ? `: ${alt.trim()}` : ''
  return (
    <NodeViewWrapper as="figure" data-letter-picture="" contentEditable={false} className="my-5">
      <img src={src} alt={alt} width={width} className="block h-auto max-w-full" />
      {caption.trim() !== '' && <figcaption className="mt-2 text-[0.9375rem] italic">{caption}</figcaption>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className={BUTTON}
          aria-label={`Change the picture${named}`}
          onClick={() => {
            const pos = typeof getPos === 'function' ? getPos() : undefined
            if (typeof pos === 'number') options.onChange({ pos, attrs: { src, width, alt, caption } })
          }}
        >
          Change
        </button>
        <button type="button" className={BUTTON} aria-label={`Remove the picture${named}`} onClick={() => deleteNode()}>
          Remove
        </button>
      </div>
    </NodeViewWrapper>
  )
}

