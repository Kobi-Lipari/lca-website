// src/areas/live/components/TextSizeMenu.tsx
//
// The one "Aa" menu of the live pages: Small, Medium and Large, each shown in
// its own size, Medium by default, kept on this device (prefs.ts) and never
// sent to the server. The button is 44px square. It replaces any row of
// A / A+ / A++ buttons. The choice reaches the page through TextSizeContext.
import { useEffect, useId, useRef, useState } from 'react'
import { TEXT_SIZES, type TextSize } from '../prefs'
import { cn } from '@/lib/utils'

const LABEL: Record<TextSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' }
const PREVIEW: Record<TextSize, string> = { small: 'text-sm', medium: 'text-base', large: 'text-xl' }

export function TextSizeMenu({ size, onChange, className }: { size: TextSize; onChange: (size: TextSize) => void; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={root} className={cn('relative print:hidden', className)} data-testid="text-size-menu">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Text size: ${LABEL[size]}`}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex size-11 items-center justify-center rounded-md border border-border bg-card font-semibold text-foreground"
      >
        <span aria-hidden="true">Aa</span>
      </button>
      {open && (
        <fieldset id={id} className="absolute right-0 z-30 mt-1 min-w-40 rounded-md border border-border bg-card p-1 shadow-lg">
          <legend className="sr-only">Text size</legend>
          {TEXT_SIZES.map((s) => (
            <label key={s} className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded px-3 text-foreground has-[:checked]:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', PREVIEW[s])}>
              <input type="radio" name={`${id}-size`} value={s} checked={size === s} onChange={() => { onChange(s); setOpen(false) }} className="size-4" />
              {LABEL[s]}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  )
}
