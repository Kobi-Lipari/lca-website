// src/areas/admin/components/MemberLookup.tsx
// The Workspace's Member lookup: check one person at a time, by name. The
// auditor, a club's rep and the tournament_director role are not sent the
// member list; the server answers the few who match, with their US Chess ID
// and membership, and no address. Children are never answered.
import { useEffect, useState } from 'react'

import { Input } from '@/components/ui/input'
import { adminLookUpByName, type ApiMemberFound } from '@/lib/api'
import { MEMBER_SEARCH_MAX, MEMBER_SEARCH_WAIT_MS } from '@/areas/admin/useMemberSearch'
import { formatDate } from '@/lib/format'

/** The fewest letters a lookup takes: the page's own copy of MEMBERS_FIND_MIN, held equal by test/unit/workspace-member-lookup.test.tsx. */
export const MEMBER_FIND_MIN = 3

interface Answer { words: string; members: ApiMemberFound[]; more: boolean; error: string | null }

const STATUS_WORDS: Record<string, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-ok-100 text-ok' },
  expired: { label: 'Expired', className: 'bg-destructive/10 text-destructive' },
  none: { label: 'No membership', className: 'bg-muted text-muted-foreground' },
}

export function MemberLookup() {
  const [typed, setTyped] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const words = typed.trim().slice(0, MEMBER_SEARCH_MAX)
  const asks = words.length >= MEMBER_FIND_MIN

  useEffect(() => {
    if (!asks) return
    let current = true
    const timer = setTimeout(() => {
      adminLookUpByName(words)
        .then((found) => { if (current) setAnswer({ words, members: found.members, more: found.more, error: null }) })
        .catch((err: unknown) => {
          if (current) setAnswer({ words, members: [], more: false, error: err instanceof Error ? err.message : 'The search could not be answered. Try again.' })
        })
    }, MEMBER_SEARCH_WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [asks, words])

  // An answer to other words is not drawn under these ones.
  const shown = asks && answer?.words === words ? answer : null

  return (
    <div>
      <label htmlFor="member-lookup" className="block text-sm font-semibold text-ink">Look up a member by name</label>
      <p id="member-lookup-note" className="mt-1 text-sm text-muted-foreground">
        Type at least {MEMBER_FIND_MIN} letters. Children are not listed, and no email addresses are shown.
      </p>
      <Input
        id="member-lookup"
        type="search"
        autoComplete="off"
        aria-describedby="member-lookup-note"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className="mt-2 h-11 max-w-sm"
      />
      <div role="status" className="mt-4">
        {shown?.error && <p className="text-sm text-destructive">{shown.error}</p>}
        {shown && !shown.error && shown.members.length === 0 && <p className="text-sm text-muted-foreground">No members match "{words}".</p>}
        {shown && shown.members.length > 0 && (
          <>
            <ul className="divide-y rounded-xl border">
              {shown.members.map((m) => {
                const status = STATUS_WORDS[m.membership_status] ?? { label: m.membership_status, className: 'bg-muted text-muted-foreground' }
                return (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium [overflow-wrap:anywhere]">{m.full_name}</p>
                      <p className="text-xs text-muted-foreground">{m.uscf_id ? `US Chess ID ${m.uscf_id}` : 'No US Chess ID'}</p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {m.membership_expiry && <span>Expires {formatDate(m.membership_expiry, { year: true })}</span>}
                      <span className={`rounded-full px-2.5 py-0.5 font-medium ${status.className}`}>{status.label}</span>
                    </div>
                  </li>
                )
              })}
            </ul>
            {shown.more && <p className="mt-2 text-sm text-muted-foreground">More people match. Type more of the name.</p>}
          </>
        )}
      </div>
    </div>
  )
}
