// src/pages/AdminMailArchivePage.tsx
//
// /admin/mail-archive (mailArchive): every message that reached an @louisianachess.org address, kept by the lca-mail-archive
// Worker, so the volunteers who take over each year can read the history. Two tabs: "Messages" (a list, newest first, 25 to a
// page, in a scroll region so a long page stays short, with filters for the address, the sender, words in the subject or the
// first 2,000 characters of the text, a range of days and a box to hide likely junk) and "Forwarding addresses"
// (src/areas/admin/ForwardingAddresses.tsx). One message opens in place of both tabs and shows who it is from and to and when,
// its technical details folded away, a button for each attachment, its plain text, a link to download the original .eml file
// and, for an LCA admin alone, "Remove with a reason". Only text is drawn, never a message's HTML.
//
// For an LCA admin, the President seat's holder and the Secretary-Treasurer seat's holder, the seats with the second sign-in step only while the authenticator switch is on. The server
// decides who may read and who may remove, writes every list, view, download and removal to Admin activity, and answers 404
// while the switch is off. The page's place in the address ( ?tab=forwarding, ?message=<id>, and the filters and page ) is its
// state, so Back returns to the same list.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ForwardingAddresses } from '@/areas/admin/ForwardingAddresses'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageHelp } from '@/areas/admin/components/PageHelp'
import { cn } from '@/lib/utils'
import { formatDate, formatTime } from '@/lib/format'
import { FORWARD_HELP, FORWARD_WORDS, REMOVE_REASON_MAX, REMOVE_REASON_MIN } from '@domain/mail/archive'
import {
  NO_FILTERS, downloadArchivedAttachment, downloadArchivedMessage, getArchivedMessage, getMailArchive, needsSecondStep, removeArchivedMessage, routeProblemWords,
  type MailArchiveFilters, type MailArchiveItem, type MailArchiveListResponse, type MailArchiveMessageResponse,
} from '@/areas/admin/mailArchiveApi'

type Message = MailArchiveMessageResponse['message']

const TEXT_FILTERS = ['address', 'from', 'q', 'start', 'end'] as const

/** A stored UTC time ("2026-12-12 15:00:00") as a date and a time in words, Central time. */
function when(stored: string): string {
  const ms = Date.parse(/[zZ]$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? `${formatDate(ms)}, ${formatTime(ms)}` : stored
}

/** A size in bytes in words: "812 bytes", "14 KB", "2.3 MB". */
function sizeWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const countWords = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** The filters the address of the page holds. */
function filtersFrom(params: URLSearchParams): MailArchiveFilters {
  const page = Number(params.get('page') ?? 1)
  return {
    address: params.get('address') ?? '',
    from: params.get('from') ?? '',
    q: params.get('q') ?? '',
    start: params.get('start') ?? '',
    end: params.get('end') ?? '',
    hideJunk: params.get('junk') === 'hide',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

type TabId = 'messages' | 'forwarding'

const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'messages', label: 'Messages' },
  { id: 'forwarding', label: 'Forwarding addresses' },
]

/** The tab the address names: ?tab=forwarding, and Messages for anything else. */
const tabFrom = (params: URLSearchParams): TabId => (params.get('tab') === 'forwarding' ? 'forwarding' : 'messages')

/** The address's query for a set of filters and, when one is open, a message, and the Forwarding addresses tab when it is the one shown. */
function paramsFor(filters: MailArchiveFilters, place: { message?: string; tab?: TabId } = {}): URLSearchParams {
  const params = new URLSearchParams()
  for (const name of TEXT_FILTERS) if (filters[name].trim()) params.set(name, filters[name].trim())
  if (filters.hideJunk) params.set('junk', 'hide')
  if (filters.page > 1) params.set('page', String(filters.page))
  if (place.tab === 'forwarding') params.set('tab', 'forwarding')
  if (place.message) params.set('message', place.message)
  return params
}

const FIELD = 'min-h-11 w-full'

/** A control that has nothing to do right now looks dimmed but keeps the keyboard's place: it is aria-disabled, never disabled, so focus is not lost when it turns idle. */
const IDLE = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-50'

function SecondStepNote() {
  return (
    <p role="alert" className="rounded-md border-2 border-destructive p-4 text-sm">
      <span className="font-semibold text-destructive">Two-factor sign-in is needed to read the mail archive.</span>{' '}
      <Link to="/account/security" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Set it up in your account security settings</Link>, then come back.
    </p>
  )
}

/** Whether any filter is in use (the page number is not one). */
const isFiltered = (f: MailArchiveFilters): boolean => f.hideJunk || TEXT_FILTERS.some((name) => f[name].trim() !== '')

function Filters({ value, addresses, onApply }: { value: MailArchiveFilters; addresses: string[]; onApply: (next: MailArchiveFilters) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  // The fields follow the address when it changes under them (Back, a link); a press of Search leaves them as typed.
  const valueKey = JSON.stringify([...TEXT_FILTERS.map((name) => value[name]), value.hideJunk])
  const [seen, setSeen] = useState(valueKey)
  if (seen !== valueKey) { setSeen(valueKey); setDraft(value) }
  const listId = `${id}-addresses`
  const nothingToClear = !(isFiltered(draft) || isFiltered(value))
  const set = (name: keyof MailArchiveFilters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [name]: e.target.value }))
  const submit = (e: FormEvent) => { e.preventDefault(); onApply({ ...draft, page: 1 }) }
  return (
    <form role="search" aria-label="Filter the mail archive" onSubmit={submit} className="space-y-3 rounded-md border border-border p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1 lg:col-span-2">
          <label htmlFor={`${id}-address`} className="text-sm font-semibold">Sent to this address</label>
          <Input id={`${id}-address`} className={FIELD} list={listId} value={draft.address} onChange={set('address')} autoComplete="off" placeholder="president@louisianachess.org" maxLength={200} />
          <datalist id={listId}>{addresses.map((a) => <option key={a} value={a} />)}</datalist>
        </div>
        <div className="space-y-1 lg:col-span-2">
          <label htmlFor={`${id}-from`} className="text-sm font-semibold">From (name or address)</label>
          <Input id={`${id}-from`} className={FIELD} value={draft.from} onChange={set('from')} autoComplete="off" maxLength={200} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-q`} className="text-sm font-semibold">Words in the subject or the text</label>
          <Input id={`${id}-q`} className={FIELD} value={draft.q} onChange={set('q')} autoComplete="off" maxLength={200} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-start`} className="text-sm font-semibold">From this day</label>
          <Input id={`${id}-start`} className={FIELD} type="date" value={draft.start} onChange={set('start')} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-end`} className="text-sm font-semibold">Until this day</label>
          <Input id={`${id}-end`} className={FIELD} type="date" value={draft.end} onChange={set('end')} />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-junk`} className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
          <input id={`${id}-junk`} type="checkbox" className="size-5 shrink-0 accent-ink" checked={draft.hideJunk} onChange={(e) => setDraft((d) => ({ ...d, hideJunk: e.target.checked }))} aria-describedby={`${id}-junk-note`} />
          Hide likely junk
        </label>
        <p id={`${id}-junk-note`} className="text-sm text-muted-foreground">Leaves out messages that failed the sender checks and messages with no subject, no words and no attachment. Nothing is deleted. Press Search to apply it.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11">Search</Button>
        <Button type="button" variant="outline" className={cn('min-h-11', IDLE)} aria-disabled={nothingToClear} onClick={() => { if (nothingToClear) return; setDraft(NO_FILTERS); onApply(NO_FILTERS) }}>Clear filters</Button>
      </div>
    </form>
  )
}

function Badges({ item }: { item: MailArchiveItem }) {
  const chip = 'inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs font-semibold text-ink'
  return (
    <>
      {item.hasAttachments && <span className={chip}>Has attachments</span>}
      {item.likelyJunk && <span className={chip}>Likely junk</span>}
      {item.forward === 'failed' && <span className={`${chip} border-destructive text-destructive`}>Sent back to the sender</span>}
      {item.forward === 'partial' && <span className={chip}>Passed on to some</span>}
      {!item.hasFile && <span className={chip}>No original file</span>}
    </>
  )
}

/** One row: on a phone the sender, subject and first words, then the date, size and chips below; on a wide screen two columns, the sender and subject on the left and the date and chips on the right. */
function MessageRow({ item, to }: { item: MailArchiveItem; to: string }) {
  return (
    <li>
      <Link to={to} className="block min-h-11 space-y-1 p-3 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:flex lg:items-start lg:justify-between lg:gap-6 lg:space-y-0">
        <span className="block min-w-0 space-y-1 lg:flex-1">
          <span className="block font-semibold text-ink [overflow-wrap:anywhere]">{item.subject || '(no subject)'}</span>
          <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">From {item.from || 'unknown sender'} to {item.to || 'unknown address'}</span>
          {item.snippet && <span className="block text-sm text-ink [overflow-wrap:anywhere]">{item.snippet}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:w-64 lg:shrink-0 lg:flex-col lg:items-end lg:text-right">
          <span className="text-xs text-muted-foreground whitespace-nowrap">{when(item.receivedAt)}</span>
          <span className="text-xs text-muted-foreground">{sizeWords(item.size)}</span>
          <span className="flex flex-wrap items-center gap-2 lg:justify-end"><Badges item={item} /></span>
        </span>
      </Link>
    </li>
  )
}

/**
 * The two tabs. The tab shown is in the address (?tab=forwarding), so a link, a reload and Back all return to it. The arrow
 * keys, Home and End move between the tabs and show the one they land on; only the shown tab is a tab stop, as the pattern asks.
 */
function ArchiveTabs({ baseId, active, onSelect }: { baseId: string; active: TabId; onSelect: (tab: TabId) => void }) {
  const refs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({})
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const last = TABS.length - 1
    const to = e.key === 'ArrowRight' ? (at === last ? 0 : at + 1) : e.key === 'ArrowLeft' ? (at === 0 ? last : at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (to < 0) return
    e.preventDefault()
    onSelect(TABS[to].id)
    refs.current[TABS[to].id]?.focus()
  }
  return (
    <div role="tablist" aria-label="Mail archive sections" className="flex flex-wrap gap-x-1 border-b border-border">
      {TABS.map((tab, at) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            ref={(el) => { refs.current[tab.id] = el }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => onKey(e, at)}
            className={cn(
              '-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              selected ? 'border-ink text-ink' : 'border-transparent text-muted-foreground hover:text-ink',
            )}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

function ListView({ filters, tab, notice, onApply, onTab, setParams }: {
  filters: MailArchiveFilters
  tab: TabId
  notice: string | null
  onApply: (next: MailArchiveFilters) => void
  onTab: (tab: TabId) => void
  setParams: (params: URLSearchParams) => void
}) {
  const baseId = useId()
  const [data, setData] = useState<MailArchiveListResponse | null>(null)
  const [error, setError] = useState<unknown>(null)
  // The key of the filters the page last heard back for; it is busy while that is not the key now asked for.
  const [answeredKey, setAnsweredKey] = useState<string | null>(null)
  const key = JSON.stringify(filters)
  const busy = answeredKey !== key
  // The tab shown is chosen in the page's own state, the moment a key or a click picks it, and follows the address after that. The
  // address is router state, which React draws as a transition, a beat after the key: with the focus already on the new tab, a Tab
  // pressed in that beat would go into the panel still shown and the panel would then be hidden under the focus. Drawing the panel
  // with the key keeps the focus order true.
  const [shown, setShown] = useState(tab)
  const [addressTab, setAddressTab] = useState(tab)
  if (tab !== addressTab) { setAddressTab(tab); setShown(tab) }
  const chooseTab = (next: TabId) => { setShown(next); onTab(next) }
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    getMailArchive(JSON.parse(key) as MailArchiveFilters)
      .then((answer) => { if (!cancelled) { setData(answer); setError(null) } })
      .catch((e: unknown) => { if (!cancelled) setError(e) })
      .finally(() => { if (!cancelled) setAnsweredKey(key) })
    return () => { cancelled = true }
  }, [key])

  // A page past the last is answered as the last: keep the address in step with what is drawn.
  // Only once the answer is for the filters now asked for: while the next page is on its way, the old answer's page is not the address's.
  useEffect(() => { if (data && !busy && data.page !== filters.page) setParams(paramsFor({ ...filters, page: data.page }, { tab })) }, [data, busy, filters, setParams, tab])

  // A new page of messages starts at the top of the scroll region.
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0 }, [data])

  const filtered = isFiltered(filters)
  const status = data === null ? (error ? '' : 'Loading the mail archive.') : data.total === 0 ? 'No messages match.' : `${countWords(data.total, 'message', 'messages')}, page ${data.page} of ${data.pages}.`
  const open = (id: string) => `?${paramsFor(filters, { message: id }).toString()}`
  const go = (page: number) => onApply({ ...filters, page })

  return (
    <div className="space-y-4">
      {notice && <p role="status" className="rounded-md border border-border p-3 text-sm font-semibold text-ink">{notice}</p>}
      {error ? (needsSecondStep(error) ? <SecondStepNote /> : <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : 'The mail archive could not be loaded.'}</p>) : null}
      <ArchiveTabs baseId={baseId} active={shown} onSelect={chooseTab} />

      <div role="tabpanel" id={`${baseId}-panel-messages`} aria-labelledby={`${baseId}-tab-messages`} hidden={shown !== 'messages'} className="space-y-4">
        <Filters value={filters} addresses={data?.addresses ?? []} onApply={onApply} />
        <p role="status" aria-busy={busy} className="text-sm text-muted-foreground">{status}</p>
        {data && data.messages.length > 0 && (
          <div ref={scroller} role="region" aria-label="Message list" tabIndex={0} className="max-h-[70vh] overflow-auto rounded-md border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ul aria-label="Messages, newest first" className="divide-y divide-border">
              {data.messages.map((m) => <MessageRow key={m.id} item={m} to={open(m.id)} />)}
            </ul>
          </div>
        )}
        {data && data.total === 0 && !error && (
          <div className="rounded-md border border-dashed border-border p-6 text-sm">
            <p className="font-semibold text-ink">{filtered ? 'No message matches these filters.' : 'No mail has been kept yet.'}</p>
            <p className="mt-1 text-muted-foreground">{filtered ? 'Try fewer words, a wider range of days, or show the likely junk again.' : 'Messages appear here once the mail archive Worker is receiving them.'}</p>
          </div>
        )}
        {data && data.pages > 1 && (
          <nav aria-label="Pages of messages" className="flex items-center justify-between gap-3">
            <Button type="button" variant="outline" className={cn('min-h-11', IDLE)} aria-disabled={data.page <= 1} onClick={() => { if (data.page > 1) go(data.page - 1) }}>Previous page</Button>
            <span className="text-sm text-muted-foreground">Page {data.page} of {data.pages}</span>
            <Button type="button" variant="outline" className={cn('min-h-11', IDLE)} aria-disabled={data.page >= data.pages} onClick={() => { if (data.page < data.pages) go(data.page + 1) }}>Next page</Button>
          </nav>
        )}
      </div>

      <div role="tabpanel" id={`${baseId}-panel-forwarding`} aria-labelledby={`${baseId}-tab-forwarding`} hidden={shown !== 'forwarding'} tabIndex={data && data.canEdit ? undefined : 0}>
        {data ? <ForwardingAddresses routes={data.routes} canEdit={data.canEdit} onRoutes={(routes) => setData((d) => (d ? { ...d, routes } : d))} /> : !error && <p role="status" className="text-sm text-muted-foreground">Loading the forwarding addresses.</p>}
      </div>
    </div>
  )
}

function Header({ label, children }: { label: string; children: string | null }) {
  if (!children) return null
  return (
    <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[9rem_1fr]">
      <dt className="text-sm font-semibold text-ink">{label}</dt>
      <dd className="text-sm [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

/** The question before a message is removed: the reason (at least REMOVE_REASON_MIN characters) and a button that says what it does. */
function RemoveDialog({ open, onClose, onReturn, onRemove }: { open: boolean; onClose: () => void; onReturn: () => void; onRemove: (reason: string) => Promise<void> }) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const typed = reason.trim().length

  async function confirm() {
    if (busy) return
    if (typed < REMOVE_REASON_MIN) { setProblem(`Write why the message is being removed, at least ${REMOVE_REASON_MIN} characters. You have written ${typed}.`); return }
    setBusy(true)
    setProblem(null)
    try {
      await onRemove(reason.trim())
    } catch (e) {
      setProblem(routeProblemWords(e))
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) { setProblem(null); setReason(''); onClose() } }}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); onReturn() }}>
        <DialogHeader>
          <DialogTitle>Remove this message for good?</DialogTitle>
          <DialogDescription className="text-ink">
            This deletes the message and its original file, with its attachments, and it cannot be undone. Your name and your reason are written to Admin activity. Nothing the message says is.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <label htmlFor={`${id}-reason`} className="text-sm font-semibold">Why is it being removed? (at least {REMOVE_REASON_MIN} characters)</label>
          <Textarea id={`${id}-reason`} className="min-h-24 w-full" rows={3} value={reason} maxLength={REMOVE_REASON_MAX} onChange={(e) => setReason(e.target.value)} autoComplete="off" aria-describedby={problem ? `${id}-problem` : undefined} aria-invalid={problem ? true : undefined} />
          <p className="text-xs text-muted-foreground">{typed} of {REMOVE_REASON_MAX} characters</p>
        </div>
        {problem && <p id={`${id}-problem`} role="alert" className="text-sm text-destructive">{problem}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => { setProblem(null); setReason(''); onClose() }}>Cancel</Button>
          <Button type="button" variant="destructive" className={cn('min-h-11', IDLE)} aria-disabled={busy || typed < REMOVE_REASON_MIN} onClick={() => void confirm()}>Remove the message</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MessageView({ id, back }: { id: string; back: string }) {
  const navigate = useNavigate()
  const [message, setMessage] = useState<Message | null>(null)
  const [error, setError] = useState<unknown>(null)
  // What is being saved ('original' or the place of an attachment), so only that button is held while it is on its way.
  const [saving, setSaving] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const removeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    getArchivedMessage(id)
      .then((answer) => { if (!cancelled) setMessage(answer.message) })
      .catch((e: unknown) => { if (!cancelled) setError(e) })
    return () => { cancelled = true }
  }, [id])

  const save = useCallback(async (what: string, fetchFile: () => Promise<{ blob: Blob; filename: string }>) => {
    setSaving(what)
    setSaveError(null)
    try {
      const { blob, filename } = await fetchFile()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'The file could not be downloaded.')
    } finally {
      setSaving(null)
    }
  }, [])

  const remove = useCallback(async (reason: string) => {
    await removeArchivedMessage(id, reason)
    navigate(back, { state: { removed: true } })
  }, [id, back, navigate])

  const backLink = <Link to={back} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to the list</Link>

  if (error) {
    return (
      <div className="space-y-3">
        {needsSecondStep(error) ? <SecondStepNote /> : <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : 'The message could not be loaded.'}</p>}
        <p>{backLink}</p>
      </div>
    )
  }
  if (!message) return <p role="status" className="text-sm text-muted-foreground">Loading the message.</p>

  return (
    <article aria-labelledby="archived-subject" className="space-y-4">
      <p>{backLink}</p>
      <h2 id="archived-subject" className="text-xl font-semibold text-ink [overflow-wrap:anywhere]">{message.subject || '(no subject)'}</h2>
      {message.likelyJunk && <p className="text-sm text-muted-foreground">The archive flagged this message as likely junk: it failed the sender checks, or it has no subject, no words and no attachment.</p>}
      <dl className="space-y-1.5 rounded-md border border-border p-4">
        <Header label="From">{message.from}</Header>
        <Header label="To">{message.headerTo}</Header>
        <Header label="Cc">{message.headerCc}</Header>
        <Header label="Sent">{message.date}</Header>
        <Header label="Received">{when(message.receivedAt)}</Header>
        <Header label="Passed on">{FORWARD_WORDS[message.forward]}</Header>
      </dl>
      {FORWARD_HELP[message.forward] && <p role="note" className="rounded-md border border-border p-3 text-sm text-ink">{FORWARD_HELP[message.forward]}</p>}

      <details className="group rounded-md border border-border">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
          Technical details
        </summary>
        <dl className="space-y-1.5 border-t border-border p-4">
          <Header label="Reply to">{message.replyTo}</Header>
          <Header label="Arrived at">{message.to}</Header>
          <Header label="Return address">{message.envelopeFrom}</Header>
          <Header label="Size">{sizeWords(message.size)}</Header>
          <Header label="Message ID">{message.messageId}</Header>
        </dl>
      </details>

      {message.hasAttachments && (
        <section aria-labelledby="archived-files" className="space-y-2">
          <h3 id="archived-files" className="text-base font-semibold text-ink">Attachments</h3>
          {message.attachments.length > 0 ? (
            <>
              <p className="text-sm text-muted-foreground">Open an attachment only if you trust the sender. A file in a message can carry a virus or a scam, and your computer will not check it for you.</p>
              <ul aria-label="Attachments" className="space-y-2">
                {message.attachments.map((a) => (
                  <li key={a.index}>
                    <Button
                      type="button"
                      variant="outline"
                      className={cn('h-auto min-h-11 max-w-full justify-start py-2 text-left whitespace-normal [overflow-wrap:anywhere]', IDLE)}
                      aria-disabled={saving === `file-${a.index}`}
                      onClick={() => { if (saving !== `file-${a.index}`) void save(`file-${a.index}`, () => downloadArchivedAttachment(id, a.index)) }}
                    >
                      <Download className="mr-1.5 size-4" aria-hidden="true" /> Download {a.name} ({sizeWords(a.size)})
                    </Button>
                  </li>
                ))}
              </ul>
              {message.attachmentsMore > 0 && <p className="text-sm text-muted-foreground">And {message.attachmentsMore} more, which are only in the original file below.</p>}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">This message has attachments, but they could not be listed. They are in the original file, which you can download below.</p>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-base font-semibold text-ink">Message text</h3>
        {!message.fileRead && <p className="text-sm text-muted-foreground">{message.hasFile ? 'The original file could not be read, so only the saved summary is shown.' : 'The original file was not kept for this message, so only the saved summary is shown.'}</p>}
        {message.fromHtml && <p className="text-sm text-muted-foreground">This message has no plain text, so its words are shown here without the formatting.</p>}
        <div role="region" aria-label="Message text" tabIndex={0} className="max-h-[32rem] overflow-auto rounded-md border border-border p-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
          {message.fileRead ? (message.text || 'This message has no text.') : (message.snippet || 'No summary was saved.')}
        </div>
        {message.textCut && <p className="text-sm text-muted-foreground">Only the first part of the text is shown. The original file has the rest.</p>}
      </section>

      <div className="space-y-2">
        {message.hasFile ? (
          <Button type="button" variant="outline" className={cn('min-h-11', IDLE)} aria-disabled={saving === 'original'} onClick={() => { if (saving !== 'original') void save('original', () => downloadArchivedMessage(id)) }}>
            <Download className="mr-1.5 size-4" aria-hidden="true" /> Download original (.eml)
          </Button>
        ) : <p className="text-sm text-muted-foreground">There is no original file to download.</p>}
        {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
        <p className="text-sm text-muted-foreground">The file opens in a mail program. Open it only if you trust the sender.</p>
      </div>

      {message.canRemove && (
        <section aria-labelledby="archived-remove" className="space-y-2 border-t border-border pt-4">
          <h3 id="archived-remove" className="text-base font-semibold text-ink">Remove this message</h3>
          <p className="text-sm text-muted-foreground">For a legal or privacy reason only. It deletes the message and its original file for good. You will be asked for a reason, which is written to Admin activity.</p>
          <Button ref={removeButton} type="button" variant="outline" className="min-h-11 text-destructive" onClick={() => setAsking(true)}>Remove with a reason</Button>
        </section>
      )}
      <RemoveDialog open={asking} onClose={() => setAsking(false)} onReturn={() => removeButton.current?.focus()} onRemove={remove} />
    </article>
  )
}

export function AdminMailArchivePage() {
  usePageTitle('Mail archive')
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const filters = useMemo(() => filtersFrom(params), [params])
  const message = params.get('message')
  const tab = tabFrom(params)
  const apply = useCallback((next: MailArchiveFilters) => setParams(paramsFor(next)), [setParams])
  const selectTab = useCallback((next: TabId) => setParams(paramsFor(filters, { tab: next })), [setParams, filters])
  const back = `?${paramsFor(filters).toString()}`
  const removed = (location.state as { removed?: boolean } | null)?.removed === true

  return (
    <div data-slot="mail-archive" className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-ink">Mail archive</h1>
        {!message && (
          <>
            <p className="text-sm text-muted-foreground">
              Every message sent to an LCA address, kept so the history stays when volunteers change. You can read and download messages here. Only an LCA admin can remove one, and only with a reason. Each time you look, each download, each removal and each change to a forwarding address is written to Admin activity.
            </p>
            <PageHelp id="mail-archive" moreOnly />
            <p className="text-sm"><Link to="/admin" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to Admin</Link></p>
          </>
        )}
      </div>
      {message ? <MessageView key={message} id={message} back={back} /> : <ListView filters={filters} tab={tab} notice={removed ? 'The message was removed.' : null} onApply={apply} onTab={selectTab} setParams={setParams} />}
    </div>
  )
}
