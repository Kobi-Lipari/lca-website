// src/components/search/SearchPanel.tsx
//
// The search panel (WS02 step 10): what the header's Search button and
// Ctrl K / ⌘K open. A modal dialog named Search, near the top of the window
// on a light surface (the look's popover; the navy of dark mode), with the
// one SearchCombobox in it and its results scrolling inside the panel
// (ScrollPanel, D16), a 44-pixel Close button, and Escape to close. The
// focus goes to the input as it opens and back to the control that opened
// it (or the page, when the shortcut did) as it closes. Following a row
// closes the panel. data-ring-ground="light" gives its controls the look's
// own ring inside the navy header (src/index.css).
//
// Loaded on demand: the header draws the Search button, and the panel's
// code (this file, the combobox and the results) arrives the first time the
// button or the shortcut asks for it.
import { Dialog as DialogPrimitive } from 'radix-ui'
import { X } from 'lucide-react'
import { useRef } from 'react'
import { SearchCombobox } from '@/components/search/SearchCombobox'
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogTitle } from '@/components/ui/dialog'

const PanelContent = DialogPrimitive.Content

export interface SearchPanelProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The control the focus goes back to; null sends it to wherever the browser puts it. */
  readonly returnFocus: () => HTMLElement | null
}

export function SearchPanel({ open, onOpenChange, returnFocus }: SearchPanelProps) {
  const input = useRef<HTMLInputElement | null>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay data-slot="search-scrim" className="bg-black/50" />
        <PanelContent
          data-slot="search-panel"
          data-ring-ground="light"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            input.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(event) => {
            const to = returnFocus()
            if (!to || !to.isConnected) return
            event.preventDefault()
            to.focus({ preventScroll: true })
          }}
          className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 flex-col rounded-2xl border border-hairline bg-popover text-popover-foreground shadow-2xl outline-none sm:top-[12vh]"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="flex items-start gap-2 p-3">
            <SearchCombobox variant="inline" inputRef={input} onDone={() => onOpenChange(false)} className="min-w-0 flex-1" />
            <DialogClose
              data-slot="search-close"
              className="inline-flex size-11 flex-none items-center justify-center rounded-xl text-ink hover:bg-muted"
            >
              <X aria-hidden="true" className="size-5" />
              <span className="sr-only">Close search</span>
            </DialogClose>
          </div>
        </PanelContent>
      </DialogPortal>
    </Dialog>
  )
}
