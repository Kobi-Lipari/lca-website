// src/areas/admin/mail/PeoplePicker.tsx
//
// Who a letter to chosen people goes to: the people picked so far, each with Remove, then one box that finds members by
// name and takes typed or pasted email addresses. Shared by Group email's "Specific people" step
// (src/pages/AdminEmailPage.tsx), drawn as that page has always drawn it (look 'today'), and the Email page's letter to
// chosen people (PeopleLetter.tsx), where it is the letter's "To" row with every control at least 44 pixels tall (look
// 'letter').
//
// Members are found by the server, by name alone (GET /api/admin/mail/people-search, searchMailPeople): a quarter of a
// second after the last key, from two characters, six at a time, with "Show more" while there are more. An answer that
// comes back after a newer search is dropped. The server answers ids and names, never an address, so the picker shows
// names alone, and a typed address is kept as a typed address, never matched to a member by it. Every sender the
// picker serves uses it, the Media manager seat's holder among them; the member directory (GET /api/admin/members) is
// left to the pages that list members.
//
// The parent keeps what is picked, what is typed and the box's words, so a step that closes and opens again keeps them.
// Typed addresses are offered only when `typedAllowed` is true: LCA admins and the President seat's holder
// (chosenPeopleRule in mailTabs.ts). Without it the box finds members by name alone and an address typed in adds nothing.

import { useEffect, useId, useRef, useState, type ClipboardEvent, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import { Search, UserPlus, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { searchMailPeople, type ApiCampaignRecipient, type ApiMailPerson } from '@/lib/api'
import { isTyped, refusalWords, sendList } from './peopleLetter'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** How long the box waits after the last key before it asks. */
export const SEARCH_PAUSE_MS = 250
/** How many members one answer holds, as the picker has always offered six. */
export const SEARCH_PAGE = 6
/** The fewest characters a search holds before it asks, as the server's own minimum. */
const SEARCH_MIN = 2

/** What the server answered for one search: its words, the members so far, and whether there are more. */
interface Found {
  words: string
  people: ApiMailPerson[]
  more: boolean
}

export interface PeoplePickerProps {
  /** 'today': Group email's own markup. 'letter': the Email page's "To" row, 44 pixels a control. */
  look: 'today' | 'letter'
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

export function PeoplePicker({ look, picked, setPicked, typed, setTyped, search, setSearch, typedAllowed, boxId }: PeoplePickerProps) {
  const ids = useId()
  const finalList = sendList(picked, typed)
  const finalIds = new Set(finalList.map((r) => r.id))
  const words = search.trim()
  const typedAddresses = typedAllowed ? search.split(/[\s,;]+/).filter((e) => EMAIL_RE.test(e.trim())) : []
  const searching = [...words].length >= SEARCH_MIN && typedAddresses.length === 0

  // The server's answers: the last one kept, with why the last ask failed, in its words, and "Show more" at work.
  const [found, setFound] = useState<Found | null>(null)
  const [failed, setFailed] = useState<{ words: string; why: string } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const asked = useRef(0)
  const firstNew = useRef<number | null>(null)

  // A quarter of a second after the last key, the server is asked; an answer to an older search is dropped.
  useEffect(() => {
    if (!searching) return
    const ask = ++asked.current
    const wait = window.setTimeout(() => {
      searchMailPeople(words, { limit: SEARCH_PAGE })
        .then((answer) => {
          if (ask !== asked.current) return
          setFailed(null)
          setFound({ words, people: answer.people, more: answer.more })
        })
        .catch((err: unknown) => {
          if (ask !== asked.current) return
          setFailed({ words, why: refusalWords(err, '') })
        })
    }, SEARCH_PAUSE_MS)
    return () => window.clearTimeout(wait)
  }, [searching, words])

  // After "Show more" has brought the last members, the focus goes to the first of them, since the button is gone.
  useEffect(() => {
    if (firstNew.current === null) return
    const at = firstNew.current
    firstNew.current = null
    document.getElementById(`${ids}-matches`)?.querySelectorAll<HTMLButtonElement>('button[data-match]')[at]?.focus()
  })

  const shown = searching && found?.words === words ? found : null
  const failedNow = searching && failed?.words === words ? failed : null
  const matches = shown ? shown.people.filter((m) => !finalIds.has(m.id)) : []

  async function showMore() {
    if (!shown || loadingMore) return
    const ask = asked.current
    setLoadingMore(true)
    try {
      const answer = await searchMailPeople(shown.words, { limit: SEARCH_PAGE, offset: shown.people.length })
      if (ask !== asked.current) return
      const before = matches.length
      setFound({ words: shown.words, people: [...shown.people, ...answer.people], more: answer.more })
      if (!answer.more) firstNew.current = before
    } catch (err) {
      if (ask === asked.current) setFailed({ words: shown.words, why: refusalWords(err, '') })
    } finally {
      setLoadingMore(false)
    }
  }

  function removeFromList(r: ApiCampaignRecipient) {
    if (isTyped(r)) setTyped((prev) => prev.filter((e) => e !== r.email))
    else setPicked((prev) => prev.filter((p) => p.id !== r.id))
  }
  function addExtra(raw: string) {
    if (!typedAllowed) return
    // Accepts one address or several pasted at once (commas, spaces, lines).
    const found = raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => EMAIL_RE.test(e))
    if (found.length === 0) return
    setTyped((prev) => [...new Set([...prev, ...found])])
    setSearch('')
  }
  function addManual(m: ApiMailPerson) {
    // The server answers no address: a member is sent to by id, and the server reads the address when it sends.
    setPicked((prev) => [...prev, { id: m.id, email: '', full_name: m.name }])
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
  const noMatch = shown !== null && matches.length === 0 && !shown.more
  const moreWords = loadingMore ? 'Loading...' : 'Show more'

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
                          {typedRow ? 'Typed address' : 'Added'}
                        </span>
                      )}
                    </p>
                    {!typedRow && r.email && <p className="truncate text-[11px] text-muted-foreground">{r.email}</p>}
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
              </span>
              <UserPlus className="size-3.5 flex-shrink-0 text-gold-ink" />
            </button>
          )}
          {searching && (
            failedNow ? (
              <p className="mt-1.5 text-[11px] text-muted-foreground">Failed to load members</p>
            ) : shown === null ? (
              <p role="status" className="mt-1.5 text-[11px] text-muted-foreground">Searching...</p>
            ) : noMatch ? (
              <p className="mt-1.5 text-[11px] text-muted-foreground">No members match "{words}".</p>
            ) : (
              <div id={`${ids}-matches`} className="mt-1.5 overflow-hidden rounded-lg border">
                {matches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-match=""
                    onClick={() => addManual(m)}
                    className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-muted/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{m.name}</p>
                    </div>
                    <UserPlus className="size-3.5 flex-shrink-0 text-gold-ink" />
                  </button>
                ))}
                {shown.more && (
                  <button
                    type="button"
                    aria-disabled={loadingMore || undefined}
                    onClick={() => void showMore()}
                    className="flex w-full items-center justify-center px-3 py-2 text-xs font-medium text-ink hover:bg-muted/50"
                  >
                    {moreWords}
                  </button>
                )}
              </div>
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
                  {typedRow && <span className="text-muted-foreground"> (typed address)</span>}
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
            </span>
            <UserPlus className="size-4 flex-none" aria-hidden="true" />
          </button>
        )}
        {searching && (
          failedNow ? (
            <p role="alert" className="mt-2 text-[15px] text-ink">
              The member list could not be searched.{failedNow.why ? ` ${failedNow.why}` : ' Try again.'}
            </p>
          ) : shown === null ? (
            <p role="status" className="mt-2 text-[15px] text-ink">Searching...</p>
          ) : noMatch ? (
            <p role="status" className="mt-2 text-[15px] text-ink">{`No members match "${words}".`}</p>
          ) : (
            <div className="mt-2">
              <ul id={`${ids}-matches`} className="overflow-hidden rounded-lg border border-border">
                {matches.map((m) => (
                  <li key={m.id} className="border-b border-border last:border-0">
                    <button
                      type="button"
                      data-match=""
                      onClick={() => addManual(m)}
                      className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-ink outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-focus"
                    >
                      <span className="min-w-0 text-[15px] font-semibold [overflow-wrap:anywhere]">{m.name}</span>
                      <UserPlus className="size-4 flex-none" aria-hidden="true" />
                      <span className="sr-only">Add</span>
                    </button>
                  </li>
                ))}
              </ul>
              {shown.more && (
                <button
                  type="button"
                  aria-disabled={loadingMore || undefined}
                  onClick={() => void showMore()}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
                >
                  {moreWords}
                </button>
              )}
            </div>
          )
        )}
      </div>
    </div>
  )
}
