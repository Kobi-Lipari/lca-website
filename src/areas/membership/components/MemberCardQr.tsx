// src/areas/membership/components/MemberCardQr.tsx
//
// The member card's signed QR (memberCardQr): a 160 px code on a white plate
// under the card, and "Show my card", which opens the same code at 240 px on
// a white screen of its own, black on white in light and dark alike, for a
// scanner to read in sun or a dark hall. Focus moves into the screen when it
// opens (to its Close button) and Escape closes it. The code is drawn in the
// browser from the card's signed token, which holds the member's id and an
// expiry and nothing else. With no signal the last good copy is drawn, with
// the time it is from in words; once its own 24 hours are up it says to
// connect and open the card again.
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { QrCode } from '@/areas/live'
import type { MyCardState } from '../useMyCard'

/** "10:42 AM" for an instant, in the member's own zone. */
const clock = (at: number) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export function MemberCardQr({ state }: { state: MyCardState }) {
  if (state.kind === 'loading') return <p role="status" className="mt-4 text-sm text-ink-muted">Getting your code…</p>
  if (state.kind === 'failed') return <p role="status" className="mt-4 text-sm text-ink-muted">Your code could not load. Check your connection and open this page again.</p>
  const { card } = state
  const label = `Check-in code for ${card.name}`
  const note = state.expired
    ? 'This code has expired. Connect to the internet and open this page again.'
    : state.stale ? `No connection. Showing the code from ${clock(state.asOf)}.` : null
  return (
    <div data-slot="member-card-qr" className="mt-4 max-w-md space-y-3">
      {note && <p role="status" className="text-sm font-semibold text-ink">{note}</p>}
      <Dialog>
        <div className="inline-block rounded-xl border-2 border-line-on-navy p-3" style={{ backgroundColor: '#ffffff' }}>
          <QrCode value={card.token} label={label} size={160} />
        </div>
        <div>
          <DialogTrigger asChild>
            <Button type="button" className="min-h-11">Show my card</Button>
          </DialogTrigger>
        </div>
        <DialogContent hideClose style={{ backgroundColor: '#ffffff' }} className="inset-0 left-0 top-0 flex h-full max-w-none translate-x-0 translate-y-0 flex-col items-center justify-center gap-6 rounded-none border-0 p-6 text-black data-[state=closed]:slide-out-to-left-0 data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-top-0 sm:rounded-none">
          <DialogTitle className="text-center text-2xl font-extrabold text-black">{card.name}</DialogTitle>
          <DialogDescription className="text-center text-base font-semibold text-black">
            {note ?? 'Hold this screen up to the scanner at check-in.'}
          </DialogDescription>
          <div className="rounded-xl p-3 ring-2 ring-black" style={{ backgroundColor: '#ffffff' }}>
            <QrCode value={card.token} label={label} size={240} />
          </div>
          <DialogClose asChild>
            <Button type="button" className="min-h-11 bg-black px-8 text-white hover:bg-black/90">Close</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  )
}
