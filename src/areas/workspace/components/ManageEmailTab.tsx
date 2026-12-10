// src/areas/workspace/components/ManageEmailTab.tsx
//
// The Email tab of the manage page: one message to every active entrant.
// Moved whole from src/pages/TournamentManagePage.tsx, which now passes its
// state in; nothing about what it draws or does has changed.
import { Mail } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ApiManageRosterPlayer } from '@/lib/api'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

export function ManageEmailTab({ roster, announce, onAnnounce, announceResult, lastAnnouncement, announceSending, onSend }: {
  roster: ApiManageRosterPlayer[]
  announce: { subject: string; body: string }
  onAnnounce: (next: (prev: { subject: string; body: string }) => { subject: string; body: string }) => void
  announceResult: string | null
  lastAnnouncement: string | null
  announceSending: boolean
  onSend: () => void
}) {
  return (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Mail className="size-5 text-gold-ink" />
          <h2 className="text-lg font-bold text-ink">Email all entrants</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Will send to {roster.filter((p) => !p.withdrawn_at && !p.member_id.startsWith('guest-')).length} active
          entrants. Walk-ins and withdrawn players are not emailed.
        </p>
        <div className="mt-4 space-y-3">
          <div className="space-y-2">
            <Label htmlFor="announce-subject">Subject</Label>
            <Input
              id="announce-subject"
              value={announce.subject}
              placeholder="e.g. Round 3 moved to 3:00 PM"
              onChange={(e) => onAnnounce((p) => ({ ...p, subject: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="announce-body">Message</Label>
            <textarea
              id="announce-body"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[120px]"
              value={announce.body}
              onChange={(e) => onAnnounce((p) => ({ ...p, body: e.target.value }))}
            />
          </div>
          <div role="status" aria-live="polite">
            {announceResult ? (
              <p className="text-sm font-medium text-ink">{announceResult}</p>
            ) : lastAnnouncement ? (
              <p className="text-sm text-muted-foreground">{lastAnnouncement}</p>
            ) : null}
          </div>
          <Button
            type="button"
            className={goldButtonClass}
            disabled={announceSending || !announce.subject.trim() || !announce.body.trim()}
            onClick={onSend}
          >
            {announceSending ? 'Sending…' : 'Send announcement'}
          </Button>
        </div>
      </div>
  )
}
