// src/areas/admin/components/UscfNamesPanel.tsx
//
// Admin → Members → "US Chess names", for an LCA admin who is not view-only. It lists the members whose name and the name
// US Chess has for the ID saved on their profile do not go together, side by side, with a link to the player's US Chess
// page. "This one is fine" takes a row off the list for good while the member keeps that ID; a row also leaves by itself
// once the name or the ID is put right. Nothing here changes a profile.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ExternalLink, X } from 'lucide-react'
import type { UscfNameMember, UscfNamesResponse } from '@domain/contracts'
import { Button } from '@/components/ui/button'
import { listUscfNames, markUscfNameFine } from '@/areas/admin/selfServeApi'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

const words = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export function UscfNamesPanel({ onClose }: { onClose: () => void }) {
  const ids = useId()
  const [data, setData] = useState<UscfNamesResponse | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [rowError, setRowError] = useState<{ id: string; words: string } | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const statusLine = useRef<HTMLParagraphElement>(null)

  const load = useCallback(async () => {
    try {
      setData(await listUscfNames())
      setLoadError(null)
    } catch (err) {
      setLoadError(words(err, 'The list could not be loaded. Try again.'))
    }
  }, [])
  useEffect(() => {
    heading.current?.focus()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the list is read as the panel opens
    void load()
  }, [load])

  async function fine(member: UscfNameMember) {
    setRowError(null)
    setSavingId(member.id)
    try {
      await markUscfNameFine(member.id, member.uscfId)
      const left = (data?.members ?? []).filter((m) => m.id !== member.id)
      setData((before) => (before ? { total: Math.max(0, before.total - 1), members: left } : before))
      setStatus(`${member.fullName} is marked as fine.`)
      if (left.length === 0 && (data?.total ?? 0) > 1) await load()
      requestAnimationFrame(() => statusLine.current?.focus())
    } catch (err) {
      setRowError({ id: member.id, words: words(err, 'That could not be saved. Try again.') })
    } finally {
      setSavingId(null)
    }
  }

  const members = data?.members ?? []
  return (
    <section aria-labelledby={`${ids}-title`} className="mb-6 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`${ids}-title`} ref={heading} tabIndex={-1} className="text-lg font-semibold text-ink">US Chess names</h3>
        <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>
          <X className="mr-1.5 size-4" aria-hidden="true" /> Close
        </Button>
      </div>
      <p className="mt-2 max-w-prose text-sm text-ink">
        When someone saves a US Chess ID, the site compares their name with the name US Chess has for it. The ones that
        look different are listed here. Nicknames and middle names are allowed for. If the ID is wrong, ask the member to
        change it on My Profile.
      </p>

      {loadError && <p role="alert" className="mt-3 text-sm text-destructive">{loadError}</p>}
      {!data && !loadError && <p role="status" className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {data && (
        <p className="mt-3 text-sm text-ink">
          {data.total === 0 ? 'No names to look at.' : data.total === 1 ? '1 name to look at.' : `${data.total} names to look at.`}
          {data.total > members.length && members.length > 0 ? ` Showing the latest ${members.length}.` : ''}
        </p>
      )}
      <p ref={statusLine} tabIndex={-1} role="status" className={cn('text-sm text-ink outline-none', status && 'mt-3')}>{status}</p>

      {members.length > 0 && (
        <ul className="mt-4 divide-y rounded-lg border">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0 space-y-0.5 text-sm">
                <p className="font-medium text-ink">{m.fullName}</p>
                <p className="text-ink">{m.uscfName ? <>US Chess has: <span className="font-medium">{m.uscfName}</span></> : 'US Chess has no player with this ID.'}</p>
                <p className="break-words text-muted-foreground">
                  ID {m.uscfId}, saved {formatDate(m.savedAt, { year: true, stored: 'utc' })}. {m.guardian ? `On ${m.guardian}'s account. ` : ''}{m.email}
                </p>
                {rowError?.id === m.id && <p role="alert" className="text-destructive">{rowError.words}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {m.uscfName && (
                  <Button asChild variant="outline" className="min-h-11">
                    <a href={`https://www.uschess.org/msa/MbrDtlMain.php?${encodeURIComponent(m.uscfId)}`} target="_blank" rel="noreferrer" aria-label={`Open ${m.uscfName} on US Chess (opens in a new tab)`}>
                      US Chess <ExternalLink className="ml-1.5 size-4" aria-hidden="true" />
                    </a>
                  </Button>
                )}
                <Button type="button" variant="outline" className="min-h-11" disabled={savingId === m.id} aria-label={`${m.fullName}: this one is fine`} onClick={() => void fine(m)}>
                  This one is fine
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
