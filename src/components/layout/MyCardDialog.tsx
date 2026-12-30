// src/components/layout/MyCardDialog.tsx
//
// The membership card over the page, opened by "My card" on the phone header:
// the card of /dashboard/card (with its signed code while memberCardQr is on)
// and the way on to My LCA. The header fetches this file the first time the
// button is pressed.
import { Link } from 'react-router-dom'
import { LoadNotice } from '@/components/LoadNotice'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { cardFacts } from '@/areas/membership/memberCardModel'
import { useMyCard } from '@/areas/membership/useMyCard'
import { MemberCard } from '@/areas/membership/components/MemberCard'
import { MemberCardQr } from '@/areas/membership/components/MemberCardQr'

interface MyCardDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The control the focus goes back to as the card closes, or null to leave it, as when the page has changed. */
  returnFocus: () => HTMLElement | null
}

export function MyCardDialog({ open, onOpenChange, returnFocus }: MyCardDialogProps) {
  const { member, memberLoading, refreshMember } = useAuth()
  const qr = useMyCard(open && FEATURES.memberCardQr, member?.id ?? null)
  const facts = cardFacts(member)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-xl p-4"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()?.focus({ preventScroll: true })
        }}
      >
        <DialogTitle className="text-xl text-ink">My card</DialogTitle>
        <DialogDescription>Your LCA membership card.</DialogDescription>
        {facts ? <MemberCard facts={facts} headingLevel={3} />
          : memberLoading ? <p role="status" className="text-sm text-ink-muted">Loading your card…</p>
            : <LoadNotice alert words="Your card could not be loaded. Check your connection and try again." onRetry={() => void refreshMember()} />}
        {facts && FEATURES.memberCardQr && <MemberCardQr state={qr} />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/dashboard" onClick={() => onOpenChange(false)} className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">
            Go to My LCA
          </Link>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="min-h-11 px-6">Close</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}
