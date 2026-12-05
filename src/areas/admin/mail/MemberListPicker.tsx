// src/areas/admin/mail/MemberListPicker.tsx
//
// Group email's people picker as it has always been (src/pages/AdminEmailPage.tsx, "Specific people"), drawn while
// mailOnePage is off (peopleSearchOn in mailTabs.ts): the whole member list read once by the page, searched here by
// name or email, six matches with each one's address, a typed address that is a member's own added as that member,
// and a typed address of no member marked "No account". Moved here unchanged from AdminEmailPage.tsx, so the page
// draws exactly what it drew. With mailOnePage on, the page draws the names-only search picker (PeoplePicker.tsx).

import type { ClipboardEvent, Dispatch, KeyboardEvent, SetStateAction } from 'react'
import { Search, UserPlus, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { ApiAdminMember, ApiCampaignRecipient } from '@/lib/api'
import { isTyped, sendList } from './peopleLetter'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface MemberListPickerProps {
  /** Every member the page read (GET /api/admin/members). */
  memberPool: readonly ApiAdminMember[]
  /** The member list could not be read: said where the search answers. */
  memberPoolFailed: boolean
  picked: ApiCampaignRecipient[]
  setPicked: Dispatch<SetStateAction<ApiCampaignRecipient[]>>
  typed: string[]
  setTyped: Dispatch<SetStateAction<string[]>>
  /** The box's words. */
  search: string
  setSearch: (text: string) => void
}

export function MemberListPicker({ memberPool, memberPoolFailed, picked, setPicked, typed, setTyped, search, setSearch }: MemberListPickerProps) {
  const finalList = sendList(picked, typed)
  const finalIds = new Set(finalList.map((r) => r.id))
  const addQuery = search.trim().toLowerCase()
  const typedAddresses = search.split(/[\s,;]+/).filter((e) => EMAIL_RE.test(e.trim()))
  const addMatches = addQuery.length >= 2
    ? memberPool
        .filter((m) => !finalIds.has(m.id))
        .filter((m) => m.full_name.toLowerCase().includes(addQuery) || m.email.toLowerCase().includes(addQuery))
        .slice(0, 6)
    : []

  function removeFromList(r: ApiCampaignRecipient) {
    if (isTyped(r)) setTyped((prev) => prev.filter((e) => e !== r.email))
    else setPicked((prev) => prev.filter((p) => p.id !== r.id))
  }
  function addExtra(raw: string) {
    // Accepts one address or several pasted at once (commas, spaces, lines).
    const found = raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => EMAIL_RE.test(e))
    if (found.length === 0) return
    // Someone typed a member's address: add the member instead.
    const byEmail = new Map(memberPool.map((m) => [m.email.toLowerCase(), m]))
    const members = found.map((e) => byEmail.get(e)).filter((m): m is ApiAdminMember => !!m)
    if (members.length) {
      setPicked((prev) => [
        ...prev,
        ...members.filter((m) => !prev.some((p) => p.id === m.id)).map((m) => ({ id: m.id, email: m.email, full_name: m.full_name })),
      ])
    }
    const outsiders = found.filter((e) => !byEmail.has(e))
    setTyped((prev) => [...new Set([...prev, ...outsiders])])
    setSearch('')
  }
  function addManual(m: ApiAdminMember) {
    setPicked((prev) => [...prev, { id: m.id, email: m.email, full_name: m.full_name }])
    setSearch('')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && typedAddresses.length > 0) { e.preventDefault(); addExtra(search) }
  }
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    if (/[\s,;]/.test(text.trim()) && EMAIL_RE.test(text.split(/[\s,;]+/)[0] ?? '')) {
      e.preventDefault()
      addExtra(text)
    }
  }
  const noAccount = typedAddresses.every((e) => !memberPool.some((m) => m.email.toLowerCase() === e.trim().toLowerCase()))

  return (
    <>
      {/* ── Reviewable list ── */}
      <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border bg-card">
        {finalList.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-muted-foreground">
            Nobody yet. Search for a member or type an email address below.
          </p>
        ) : (
          finalList.map((r) => {
            const typedRow = isTyped(r)
            const isManual = typedRow
            return (
              <div key={r.id} className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 last:border-0">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {r.full_name}
                    {isManual && (
                      <span className="ml-1.5 rounded-full bg-lca-gold/15 px-1.5 py-0.5 text-[9px] font-medium text-gold-ink-badge">
                        {typedRow ? 'No account' : 'Added'}
                      </span>
                    )}
                  </p>
                  {!typedRow && <p className="truncate text-[11px] text-muted-foreground">{r.email}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => removeFromList(r)}
                  className="flex-shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${r.full_name}`}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )
          })
        )}
      </div>

      {/* ── Add specific people ── */}
      <div className="relative mt-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 pl-8 text-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder="Add a member by name, or type / paste email addresses…"
          />
        </div>
        {typedAddresses.length > 0 && (
          <button type="button" onClick={() => addExtra(search)}
            className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left hover:bg-muted/50">
            <span className="min-w-0 truncate text-xs">
              Add <span className="font-medium">{typedAddresses.join(', ')}</span>
              {noAccount && (
                <span className="text-muted-foreground"> (no account)</span>
              )}
            </span>
            <UserPlus className="size-3.5 flex-shrink-0 text-gold-ink" />
          </button>
        )}
        {addQuery.length >= 2 && typedAddresses.length === 0 && (
          addMatches.length > 0 ? (
            <div className="mt-1.5 overflow-hidden rounded-lg border">
              {addMatches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => addManual(m)}
                  className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{m.full_name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{m.email}</p>
                  </div>
                  <UserPlus className="size-3.5 flex-shrink-0 text-gold-ink" />
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-muted-foreground">{memberPoolFailed ? 'Failed to load members' : <>No members match "{search.trim()}".</>}</p>
          )
        )}
      </div>
    </>
  )
}
