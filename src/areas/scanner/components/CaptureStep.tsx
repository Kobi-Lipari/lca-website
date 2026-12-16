// src/areas/scanner/components/CaptureStep.tsx
//
// Getting the photo (WS15 part 1, Scan-E). On a phone, the phone's own
// camera: one gold Take a photo button, which opens it from the tap itself
// through a file input with capture="environment" (WS15 draws no camera of
// its own, and some phones open the camera only inside the tap), with
// Choose a photo beside it for the photo library. Where the device has no
// camera, "Camera not available here, choose a photo instead." and Choose a
// photo alone. On a laptop, a drop zone with Choose a photo.
//
// Whatever comes in goes to onChoose; the page checks that it is a photo,
// and the corner check comes next.

import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CAPTURE_WORDS as W } from '../captureWords'
import { TARGET } from './reviewClasses'

export interface CaptureStepProps {
  onChoose: (file: File) => void
  /** A phone or tablet, where the camera opens from a file input. */
  phone: boolean
  /** Whether the device has a camera; null while unknown. */
  camera: boolean | null
  /** For a further page of the same sheet, which takes the next-page words. */
  nextPage?: boolean
  className?: string
}

export function CaptureStep({ onChoose, phone, camera, nextPage = false, className }: CaptureStepProps) {
  const cameraInput = useRef<HTMLInputElement>(null)
  const libraryInput = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  function handle(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still fires
    if (chosen) onChoose(chosen)
  }

  function drop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setOver(false)
    const dropped = e.dataTransfer?.files?.[0]
    if (dropped) onChoose(dropped)
  }

  const takeLabel = nextPage ? W.takeNextPage : W.takePhoto
  const chooseLabel = nextPage ? W.chooseNextPage : W.choosePhoto
  const noCamera = phone && camera === false

  const inputs = (
    <>
      {phone && !noCamera && (
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-slot="camera-input"
          onChange={handle}
        />
      )}
      <input ref={libraryInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" data-slot="library-input" onChange={handle} />
    </>
  )

  if (phone) {
    return (
      <div className={className} data-slot="capture-step">
        {noCamera && (
          <p role="status" className="mb-3 text-sm text-ink">
            {W.cameraUnavailable}
          </p>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          {!noCamera && (
            <Button type="button" variant="gold" className={TARGET} onClick={() => cameraInput.current?.click()}>
              <Camera className="size-4" aria-hidden="true" /> {takeLabel}
            </Button>
          )}
          <Button
            type="button"
            variant={noCamera ? 'gold' : 'outline'}
            className={TARGET}
            onClick={() => libraryInput.current?.click()}
          >
            <ImagePlus className="size-4" aria-hidden="true" /> {chooseLabel}
          </Button>
        </div>
        {inputs}
      </div>
    )
  }

  return (
    <div
      data-slot="capture-step"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        'rounded-xl border-2 border-dashed border-hairline p-6 text-center transition-colors',
        over && 'border-brand-navy bg-surface-2',
        className,
      )}
    >
      <p className="text-sm font-medium text-ink">{W.dropHere}</p>
      <Button type="button" variant="gold" className={cn('mt-3', TARGET)} onClick={() => libraryInput.current?.click()}>
        <ImagePlus className="size-4" aria-hidden="true" /> {chooseLabel}
      </Button>
      {inputs}
    </div>
  )
}
