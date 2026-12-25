// src/areas/admin/mail/PeoplePicker.tsx
//
// Who a letter to chosen people goes to: the people picked so far, each with Remove, then one box that finds members by
// name and takes typed or pasted email addresses. Drawn only while mailOnePage is on (peopleSearchOn in mailTabs.ts):
// on Group email's "Specific people" step (src/pages/AdminEmailPage.tsx, look 'today') and as the Email page's letter's
// "To" row (PeopleLetter.tsx, look 'letter'). With the switch off, Group email keeps its own picker, in its page
// (src/pages/AdminEmailPage.tsx), exactly as it ships.
//
// Members are found by the server, by name alone (GET /api/admin/mail/people-search, searchMailPeople): a quarter of a
// second after the last key, from two characters, six at a time, with "Show more" while there are more. Words with an
// @ in them are never sent: no member is found by an address. An answer that comes back after a newer search is
// dropped; a page that repeats a member already shown adds them once. The server answers ids and names, and for a name
// two or more members share, a hint, the start of each one's address before its @ then "•••", or "Same email as another
// member", shown quietly under the name to tell them apart; never an address or a domain, so a typed address is kept as a typed address, and the server links it to the
// member whose address it is when it sends.
//
// One polite status line, always on the page, says where the search stands: "Searching...", how many were found, that
// more were added, or that nobody matches. A refusal of the first page is said in its place; a refusal of "Show more"
// keeps the members already shown, says why under them, and leaves "Show more" to try again. When every member found
// so far is already picked, no empty list is drawn: a line says so beside "Show more". After the last page the focus
// goes to the first new member, or to the box when the page added none to show.
//
// The parent keeps what is picked, what is typed and the box's words, so a step that closes and opens again keeps them.
// Typed addresses are offered only when `typedAllowed` is true: LCA admins and the President seat's holder
// (chosenPeopleRule in mailTabs.ts). Without it the box finds members by name alone and an address typed in adds nothing.

import { useEffect, useId, useRef, useState, type ClipboardEvent, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import { Search, UserPlus, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { searchMailPeople, type ApiCampaignRecipient, type ApiMailPerson } from '@/lib/api'
import { cn } from '@/lib/utils'
import { TWICE_ONCE, isTyped, refusalWords, sendList, whoWords } from './peopleLetter'
import { pastedAddresses } from '@domain/mail/pastedAddresses'

/** How long the box waits after the last key before it asks. */
export const SEARCH_PAUSE_MS = 250
/** How many members one answer holds, as the picker has always offered six. */
export const SEARCH_PAGE = 6
/** The fewest characters a search holds before it asks, as the server's own minimum. */
const SEARCH_MIN = 2

/** Said when every member found so far is already picked, beside "Show more". */
export const ALL_PICKED = 'Everyone found so far is already in To.'

/** What the server answered for one search: its words, the members so far, and whether there are more. */
interface Found {
  words: string
  people: ApiMailPerson[]
  more: boolean
  /** The last "Show more" added members: the status line says so. */
  added: boolean
}

export interface PeoplePickerProps {
  /** 'today': Group email's "Specific people" step. 'letter': the Email page's "To" row, 44 pixels a control. */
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

/** Said after Add when words typed with the addresses are no address: the addresses were added, these were left out. */
function leftOutWords(leftOut: readonly string[]): string {
  const shown = leftOut.slice(0, 3).join(', ')
  const more = leftOut.length > 3 ? ` and ${(leftOut.length - 3).toLocaleString('en-US')} more` : ''
  return `Added the addresses. Left out what is not an email address: ${shown}${more}`
}

/** Members once each, in the order first seen. */
function once(people: readonly ApiMailPerson[]): ApiMailPerson[] {
  const seen = new Set<string>()
  return people.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export function PeoplePicker({ look, picked, setPicked, typed, setTyped, search, setSearch, typedAllowed, boxId }: PeoplePickerProps) {
  const ids = useId()
  const box = boxId ?? `${ids}-box`
  const finalList = sendList(picked, typed)
  const finalIds = new Set(finalList.map((r) => r.id))
  const words = search.trim()
  const typedAddresses = typedAllowed ? pastedAddresses(search).addresses : []
  const longEnough = [...words].length >= SEARCH_MIN && typedAddresses.length === 0
  // Words with an @ are never sent: no member is found by an address, so they find no one here.
  const atWords = longEnough && words.includes('@')
  const searching = longEnough && !atWords

  // The server's answers: the last one kept; why the first page failed; why "Show more" failed; "Show more" at work.
  const [found, setFound] = useState<Found | null>(null)
  const [failed, setFailed] = useState<{ words: string; why: string } | null>(null)
  const [moreFailed, setMoreFailed] = useState<{ words: string; why: string } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const asked = useRef(0)
  /** Where the focus goes once the last page is in: the first new member by its place among those shown, or the box. */
  const focusAfter = useRef<number | 'box' | null>(null)
  // Said after typed addresses are added when words among them were no address.
  const [leftOut, setLeftOut] = useState<string | null>(null)
  /** Puts the focus back in the box after a person is added or removed: the pressed button is gone by then. */
  const refocus = () => {
    queueMicrotask(() => document.getElementById(box)?.focus())
  }

  // A quarter of a second after the last key, the server is asked; an answer to an older search is dropped.
  useEffect(() => {
    if (!searching) return
    const ask = ++asked.current
    const wait = window.setTimeout(() => {
      searchMailPeople(words, { limit: SEARCH_PAGE })
        .then((answer) => {
          if (ask !== asked.current) return
          setFailed(null)
          setMoreFailed(null)
          setFound({ words, people: once(answer.people), more: answer.more, added: false })
        })
        .catch((err: unknown) => {
          if (ask !== asked.current) return
          setFailed({ words, why: refusalWords(err, '') })
        })
    }, SEARCH_PAUSE_MS)
    return () => window.clearTimeout(wait)
  }, [searching, words])

  // After the last page, the focus goes where focusAfter says, once the page is drawn.
  useEffect(() => {
    const to = focusAfter.current
    if (to === null) return
    focusAfter.current = null
    if (to === 'box') document.getElementById(box)?.focus()
    else document.getElementById(`${ids}-matches`)?.querySelectorAll<HTMLButtonElement>('button[data-match]')[to]?.focus()
  })

  const shown = searching && found?.words === words ? found : null
  const failedNow = searching && failed?.words === words ? failed : null
  const moreFailedNow = shown && moreFailed?.words === words ? moreFailed : null
  const matches = shown ? shown.people.filter((m) => !finalIds.has(m.id)) : []
  const allPicked = shown !== null && matches.length === 0 && shown.more
  const noMatch = atWords || (shown !== null && matches.length === 0 && !shown.more)

  async function showMore() {
    if (!shown || loadingMore) return
    const ask = asked.current
    setLoadingMore(true)
    setMoreFailed(null)
    try {
      const answer = await searchMailPeople(shown.words, { limit: SEARCH_PAGE, offset: shown.people.length })
      if (ask !== asked.current) return
      const known = new Set(shown.people.map((p) => p.id))
      const fresh = answer.people.filter((p) => !known.has(p.id) && !finalIds.has(p.id))
      const before = matches.length
      setFound({ words: shown.words, people: once([...shown.people, ...answer.people]), more: answer.more, added: fresh.length > 0 })
      // While more remain, the focus stays on "Show more"; after the last page, on the first new member, or the box.
      if (!answer.more) focusAfter.current = fresh.length > 0 ? before : 'box'
    } catch (err) {
      if (ask === asked.current) setMoreFailed({ words: shown.words, why: refusalWords(err, '') })
    } finally {
      setLoadingMore(false)
    }
  }

  function removeFromList(r: ApiCampaignRecipient) {
    if (isTyped(r)) setTyped((prev) => prev.filter((e) => e !== r.email))
    else setPicked((prev) => prev.filter((p) => p.id !== r.id))
    // The pressed Remove is gone: the next person's Remove takes the focus (the one before for the last), or the box.
    const at = finalList.findIndex((x) => x.id === r.id)
    queueMicrotask(() => {
      const left = [...(document.getElementById(`${ids}-picked`)?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      ;(left[at] ?? left[at - 1] ?? document.getElementById(box))?.focus()
    })
  }
  function addExtra(raw: string) {
    if (!typedAllowed) return
    // Accepts one address or several pasted at once (commas, spaces, lines).
    const read = pastedAddresses(raw)
    if (read.addresses.length === 0) return
    setTyped((prev) => [...new Set([...prev, ...read.addresses])])
    setSearch('')
    // What was typed with the addresses and is no address is said, never dropped in silence.
    setLeftOut(read.leftOut.length > 0 ? leftOutWords(read.leftOut) : null)
    refocus()
  }
  function addManual(m: ApiMailPerson) {
    // The server answers no address: a member is sent to by id, and the server reads the address when it sends.
    setPicked((prev) => [...prev, { id: m.id, email: '', full_name: m.name, ...(m.hint ? { hint: m.hint } : {}) }])
    setSearch('')
    setLeftOut(null)
    refocus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && typedAddresses.length > 0) { e.preventDefault(); addExtra(search) }
  }
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (!typedAllowed) return
    const text = e.clipboardData.getData('text')
    if (/[\s,;]/.test(text.trim()) && pastedAddresses(text).addresses.length > 0) {
      e.preventDefault()
      addExtra(text)
    }
  }

  const today = look === 'today'
  // The one status line's words, as the search stands now.
  const said = !longEnough
    ? ''
    : noMatch
      ? `No members match "${words}".`
      : failedNow
        ? (today ? 'Failed to load members' : '')
        : shown === null
          ? 'Searching...'
          : allPicked
            ? ALL_PICKED
            : shown.added
              ? 'More members added.'
              : `${count(matches.length, 'member', 'members')} found.`
  const moreButton = shown?.more ? (
    <button
      type="button"
      aria-disabled={loadingMore || undefined}
      onClick={() => void showMore()}
      className={cn(
        'mt-2 inline-flex min-h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus',
        today ? 'text-xs' : 'text-[15px]',
      )}
    >
      {loadingMore ? 'Loading...' : 'Show more'}
    </button>
  ) : null
  const moreFailedLine = moreFailedNow ? (
    <p role="alert" className={cn('mt-2 text-ink', today ? 'text-xs' : 'text-[15px]')}>
      More members could not be loaded.{moreFailedNow.why ? ` ${moreFailedNow.why}` : ''} Press Show more to try again.
    </p>
  ) : null
  const leftOutLine = leftOut && search.trim() === '' ? (
    <p role="alert" className={cn('text-ink', today ? 'mt-1.5 text-[11px]' : 'mt-2 text-[15px]')} data-slot="people-left-out">
      {leftOut}
    </p>
  ) : null
  const status = (
    <p role="status" aria-atomic="true" className={cn('text-ink empty:hidden', today ? 'mt-1.5 text-[11px]' : 'mt-2 text-[15px]')} data-slot="people-search-said">
      {said}
    </p>
  )
  const hintLine = (hint: string | undefined, className: string) => (hint ? <span className={cn('block text-muted-foreground', className)}>{hint}</span> : null)
  const matchList = shown && matches.length > 0 ? (
    <ul id={`${ids}-matches`} className={cn('overflow-hidden rounded-lg border border-border', today ? 'mt-1.5' : 'mt-2')}>
      {matches.map((m) => (
        <li key={m.id} className="border-b border-border last:border-0">
          <button
            type="button"
            data-match=""
            onClick={() => addManual(m)}
            className={cn(
              'flex w-full items-center justify-between gap-2 px-3 text-left text-ink outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-focus',
              today ? 'py-2' : 'min-h-11 py-1.5',
            )}
          >
            <span className="min-w-0">
              <span className={cn('block font-semibold [overflow-wrap:anywhere]', today ? 'text-xs' : 'text-[15px]')}>{m.name}</span>
              {hintLine(m.hint, today ? 'text-[11px]' : 'text-sm')}
            </span>
            <UserPlus className={cn('flex-none', today ? 'size-3.5' : 'size-4')} aria-hidden="true" />
            <span className="sr-only">Add</span>
          </button>
        </li>
      ))}
    </ul>
  ) : null
  const results = searching ? (
    failedNow ? (
      today ? null : (
        <p role="alert" className="mt-2 text-[15px] text-ink">
          The member list could not be searched.{failedNow.why ? ` ${failedNow.why}` : ' Try again.'}
        </p>
      )
    ) : (
      <>
        {matchList}
        {moreFailedLine}
        {moreButton}
      </>
    )
  ) : null

  if (today) {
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
              return (
                <div key={r.id} className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 last:border-0">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">
                      {r.full_name}
                      {typedRow && (
                        <span className="ml-1.5 rounded-full border border-border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-ink">
                          Typed address
                        </span>
                      )}
                    </p>
                    {!typedRow && r.hint && <p className="truncate text-[11px] text-muted-foreground">{r.hint}</p>}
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
              id={box}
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
              <UserPlus className="size-3.5 flex-shrink-0 text-ink" aria-hidden="true" />
            </button>
          )}
          {leftOutLine}
          {status}
          {results}
        </div>
      </>
    )
  }

  // The letter's "To" row: the people picked as a list, each with Remove, then the box, its label in words above it.
  const listCount = finalList.length
  const typedCount = finalList.filter(isTyped).length
  const boxLabel = typedAllowed ? 'Add a member by name, or type email addresses' : 'Add a member by name'
  return (
    <div data-slot="people-to" className="rounded-xl border border-border bg-background p-3 shadow-sm sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={`${ids}-to`} className="text-[17px] font-bold text-ink">To</h3>
        {/* Who, in words, never an exact number: the page cannot tell whether a typed address is a member's. */}
        <p role="status" className="text-[15px] text-ink">{whoWords(listCount - typedCount, typedCount)}</p>
      </div>
      {typedCount > 0 && <p className="mt-1 text-[15px] text-ink">{TWICE_ONCE}</p>}
      {listCount === 0 ? (
        <p className="mt-1 text-[15px] text-ink">
          {typedAllowed ? 'Find members by name below, or type their email addresses.' : 'Find members by name below.'}
        </p>
      ) : (
        <ul id={`${ids}-picked`} aria-labelledby={`${ids}-to`} className="mt-2 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
          {finalList.map((r) => {
            const typedRow = isTyped(r)
            return (
              <li key={r.id} className="flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-border bg-card pl-3">
                <span className="min-w-0 py-1.5 text-[15px] leading-snug text-ink [overflow-wrap:anywhere]">
                  <span className="font-semibold">{r.full_name}</span>
                  {typedRow && <span className="text-muted-foreground"> (typed address)</span>}
                  {!typedRow && hintLine(r.hint, 'text-sm')}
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
        <label htmlFor={box} className="block text-[15px] font-semibold text-ink">{boxLabel}</label>
        <div className="relative mt-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id={box}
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
        {leftOutLine}
        {status}
        {results}
      </div>
    </div>
  )
}
