// src/areas/scanner/components/PageStrip.tsx
//
// The chosen pages of one scoresheet, side by side and numbered, each
// removable before it is sent: moved from today's scanner page
// (src/areas/scanner/legacy/TodayScanner.tsx) as it was, for that page and
// the new one. One page shows on its own, larger. With `roomy` (the new
// scanner) the remove button is a 44 pixel target with the shared focus
// ring; today's page draws it as it always has.

import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FOCUS_RING, TARGET } from './reviewClasses'

/** The chosen pages side by side, numbered, each removable before scanning. */
export function PageStrip({
  urls,
  dimmed,
  onRemove,
  roomy,
}: {
  urls: string[]
  dimmed?: boolean
  onRemove?: (index: number) => void
  roomy?: boolean
}) {
  if (urls.length === 1) return <PhotoPreview url={urls[0]!} dimmed={dimmed} />
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {urls.map((url, i) => (
        <li key={url} className="relative">
          <img
            src={url}
            alt={`Page ${i + 1} of your scoresheet`}
            className={cn('aspect-[3/4] w-full rounded-lg border object-cover transition-opacity', dimmed && 'opacity-60')}
          />
          <span className="absolute left-2 top-2 rounded-full bg-brand-navy px-2 py-0.5 text-xs font-semibold text-white">
            Page {i + 1}
          </span>
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(i)}
              aria-label={`Remove page ${i + 1}`}
              className={cn(
                'absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-surface/90 text-foreground shadow hover:bg-surface',
                roomy && cn('right-1 top-1 size-11', TARGET, FOCUS_RING),
              )}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}

export function PhotoPreview({ url, dimmed }: { url: string; dimmed?: boolean }) {
  return (
    <img
      src={url}
      alt="Your scoresheet"
      className={cn(
        'mx-auto max-h-[420px] w-auto rounded-lg border object-contain transition-opacity',
        dimmed && 'opacity-60',
      )}
    />
  )
}
