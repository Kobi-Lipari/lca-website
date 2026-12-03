// src/areas/admin/newsletter/WhoGetsIt.tsx
//
// "Who gets it" (decision 86, with mailSendWiden on): the window "Add people" on the count card opens, apart from the
// Send. It holds the list's line, the tick box for past members, the box for extra addresses (an LCA admin or the
// president's seat only, as the server allows), the number as the server reads it for the choice, and one "Done". It
// never sends. Done and Escape close it and keep the choice, which the page holds; Done waits while the number is read,
// while it could not be read, and while addresses are typed but not added. The focus goes in as it opens and back to
// "Add people" as it closes.

import { useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { countWords } from '@/areas/admin/newsletter/countLine'
import { HoldRootInert, WidenControls, type SendChoice } from '@/areas/admin/newsletter/SendQuestion'
import { useKindWords } from '@/areas/admin/newsletter/kindWords'

export interface WhoGetsItProps {
  open: boolean
  /** The choice, held by the page while it is open and cleared after a send or on a fresh letter. */
  choice: SendChoice
  /** The LCA newsletter list alone. */
  listCount: number
  /** The number for the choice as the server read it, or null while it is read or could not be. */
  total: number | null
  /** The number for the choice is being read; Done waits. */
  reading: boolean
  /** The number could not be read, in words; Done waits, and Count again is beside it. */
  error?: string | null
  /** This person may add extra addresses; false draws the tick box alone. */
  extras: boolean
  /**
   * Sending later (decision 91): typed addresses kept with the letter that this person is not shown, by count, said in a
   * line of their own; they go with the letter, and only an LCA admin or the president may change them.
   */
  kept?: number
  /** Each change of the choice, and Count again: the page reads the number again. */
  onChange: (choice: SendChoice) => void
  /** Done or Escape: the window closes and the choice is kept. */
  onDone: () => void
  /** Where the focus goes as it closes: "Add people". */
  returnTo: () => HTMLElement | null
}

export function WhoGetsIt({ open, choice, listCount, total, reading, error, extras, kept = 0, onChange, onDone, returnTo }: WhoGetsItProps) {
  const words = useKindWords()
  // Text in the box that Add has not taken yet: Done waits, so pasted addresses are never left out without a word.
  const [typed, setTypedText] = useState('')
  const [leftInBox, setLeftInBox] = useState(false)
  const setTyped = (text: string) => {
    setTypedText(text)
    setLeftInBox(false)
  }
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) {
      setTypedText('')
      setLeftInBox(false)
    }
  }
  const boxHasText = extras && typed.trim() !== ''
  const held = reading || Boolean(error) || boxHasText
  const people = `${listCount.toLocaleString('en-US')} ${listCount === 1 ? 'person' : 'people'}`
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onDone()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="who-scrim"
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-brand-navy/55 px-4 pb-3 pt-[calc(var(--header-h,4rem)+0.75rem)]"
        >
          <HoldRootInert />
          <DialogPrimitive.Content
            aria-modal="true"
            data-slot="who-gets-it"
            // As Done does, Escape waits while addresses are typed but not added, and says why. A press outside never
            // closes it, as with Send's question.
            onEscapeKeyDown={(event) => {
              if (!boxHasText) return
              event.preventDefault()
              setLeftInBox(true)
            }}
            onPointerDownOutside={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const to = returnTo()
              if (to?.isConnected) to.focus()
            }}
            onFocus={(event) => {
              if (event.target !== event.currentTarget) event.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
            }}
            className="my-auto w-[min(28rem,100%)] rounded-xl border border-border bg-background p-5 text-ink shadow-xl outline-none"
          >
            <DialogPrimitive.Title className="text-lg font-bold">Who gets it</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-[15px] text-ink">{words.kind === 'newsletter' ? <>The LCA newsletter list: {people}</> : `${words.List}: ${people}`}</DialogPrimitive.Description>
            <WidenControls
              choice={choice}
              // The page holds the choice: each change goes to it, and comes back drawn.
              setChoice={() => undefined}
              widen={{ reading, error, extras, onChange }}
              typed={typed}
              setTyped={setTyped}
              leftInBox={leftInBox}
            />
            {kept > 0 && (
              <p className="mt-3 text-[15px] text-ink" data-slot="who-kept">
                Also {kept === 1 ? '1 typed address' : `${kept.toLocaleString('en-US')} typed addresses`}, kept with this letter. Only an LCA admin or the president can change them.
              </p>
            )}
            {/* The number for the choice, said once as it changes. */}
            <p className="mt-4 text-[17px] font-bold leading-snug text-ink" aria-live="polite">
              {reading ? 'Counting...' : total !== null && !error ? countWords(total) : ''}
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                aria-disabled={held || undefined}
                onClick={() => {
                  if (!held) onDone()
                  else if (boxHasText && !reading) setLeftInBox(true)
                }}
                className="inline-flex min-h-12 md:min-h-11 items-center rounded-lg border border-transparent bg-brand-navy px-4 text-[15px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus"
              >
                {reading ? 'Counting...' : 'Done'}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
