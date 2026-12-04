// src/areas/admin/mail/PeoplePicker.tsx
//
// Who a letter to chosen people goes to: the people picked so far, each with Remove, then one box that finds members by
// name and takes typed or pasted email addresses. Shared by Group email's "Specific people" step
// (src/pages/AdminEmailPage.tsx), where it is drawn exactly as that page has always drawn it (look 'today'), and the
// Email page's letter to chosen people (PeopleLetter.tsx), where it is the letter's "To" row with every control at least
// 44 pixels tall (look 'letter').
//
// The parent keeps what is picked, what is typed and the box's words, so a step that closes and opens again keeps them.
// Typed addresses are offered only when `typedAllowed` is true: LCA admins and the President seat's holder
// (chosenPeopleRule in mailTabs.ts). Without it the box finds members by name alone and an address typed in adds nothing.

import { useId, type ClipboardEvent, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import { Search, UserPlus, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { ApiAdminMember, ApiCampaignRecipient } from '@/lib/api'
import { isTyped, sendList } from './peopleLetter'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface PeoplePickerProps {
  /** 'today': Group email's own markup, unchanged. 'letter': the Email page's "To" row, 44 pixels a control. */
  look: 'today' | 'letter'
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
  /** Whether addresses may be typed in: LCA admins and the President seat's holder only. */
  typedAllowed: boolean
  /** The id of the box, for a label or a control that sends the focus there. */
  boxId?: string
}

export function PeoplePicker({ look, memberPool, memberPoolFailed, picked, setPicked, typed, setTyped, search, setSearch, typedAllowed, boxId }: PeoplePickerProps) {
  const ids = useId()
  const finalList = sendList(picked, typed)
  const finalIds = new Set(finalList.map((r) => r.id))
  const addQuery = search.trim().toLowerCase()
  const typedAddresses = typedAllowed ? search.split(/[\s,;]+/).filter((e) => EMAIL_RE.test(e.trim())) : []
  const addMatches = addQuery.length >= 2
    ? memberPool
        .filter((m) => !finalIds.has(m.id))
        .filter((m) => m.full_name.toLowerCase().includes(addQuery) || (typedAllowed && m.email.toLowerCase().includes(addQuery)))
        .slice(0, 6)
    : []

  function removeFromList(r: ApiCampaignRecipient) {
    if (isTyped(r)) setTyped((prev) => prev.filter((e) => e !== r.email))
    else setPicked((prev) => prev.filter((p) => p.id !== r.id))
  }
  function addExtra(raw: string) {
    if (!typedAllowed) return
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
    if (!typedAllowed) return
    const text = e.clipboardData.getData('text')
    if (/[\s,;]/.test(text.trim()) && EMAIL_RE.test(text.split(/[\s,;]+/)[0] ?? '')) {
      e.preventDefault()
      addExtra(text)
    }
  }
  const noAccount = typedAddresses.every((e) => !memberPool.some((m) => m.email.toLowerCase() === e.trim().toLowerCase()))

  if (look === 'today') {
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

  // The letter's "To" row: the people picked as a list, each with Remove, then the box, its label in words above it.
  const count = finalList.length
  const boxLabel = typedAllowed ? 'Add a member by name, or type email addresses' : 'Add a member by name'
  return (
    <div data-slot="people-to" className="rounded-xl border border-border bg-background p-3 shadow-sm sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={`${ids}-to`} className="text-[17px] font-bold text-ink">To</h3>
        <p role="status" className="text-[15px] text-ink">
          {count === 0 ? 'Nobody yet' : `${count.toLocaleString('en-US')} ${count === 1 ? 'person' : 'people'}`}
        </p>
      </div>
      {count === 0 ? (
        <p className="mt-1 text-[15px] text-ink">
          {typedAllowed ? 'Find members by name below, or type their email addresses.' : 'Find members by name below.'}
        </p>
      ) : (
        <ul aria-labelledby={`${ids}-to`} className="mt-2 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
          {finalList.map((r) => {
            const typedRow = isTyped(r)
            return (
              <li key={r.id} className="flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-border bg-card pl-3">
                <span className="min-w-0 py-1.5 text-[15px] leading-snug text-ink [overflow-wrap:anywhere]">
                  <span className="font-semibold">{r.full_name}</span>
                  {typedRow && <span className="text-muted-foreground"> (no account)</span>}
                </span>
                <button
                  type="button"
                  onClick={() => removeFromList(r)}
                  className="inline-flex size-11 flex-none items-center justify-center rounded-lg text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus"
                  aria-label={`Remove ${r.full_name}`}
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-3">
        <label htmlFor={boxId ?? `${ids}-box`} className="block text-[15px] font-semibold text-ink">{boxLabel}</label>
        <div className="relative mt-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id={boxId ?? `${ids}-box`}
            className="min-h-11 pl-9 text-base"
            value={search}
            autoComplete="off"
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
          />
        </div>
        {typedAddresses.length > 0 && (
          <button
            type="button"
            onClick={() => addExtra(search)}
            className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-border px-3 text-left text-[15px] text-ink outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-focus"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              Add <span className="font-semibold">{typedAddresses.join(', ')}</span>
              {noAccount && ' (no account)'}
            </span>
            <UserPlus className="size-4 flex-none" aria-hidden="true" />
          </button>
        )}
        {addQuery.length >= 2 && typedAddresses.length === 0 && (
          addMatches.length > 0 ? (
            <ul className="mt-2 overflow-hidden rounded-lg border border-border">
              {addMatches.map((m) => (
                <li key={m.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    onClick={() => addManual(m)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-ink outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-focus"
                  >
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold [overflow-wrap:anywhere]">{m.full_name}</span>
                      {typedAllowed && m.email && <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">{m.email}</span>}
                    </span>
                    <UserPlus className="size-4 flex-none" aria-hidden="true" />
                    <span className="sr-only">Add</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[15px] text-ink">{memberPoolFailed ? 'The member list could not be loaded.' : `No members match "${search.trim()}".`}</p>
          )
        )}
      </div>
    </div>
  )
}
