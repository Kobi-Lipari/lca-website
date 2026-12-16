// src/pages/AdminMailArchivePage.tsx
//
// /admin/mail-archive (mailArchive): every message that reached an @louisianachess.org address, kept by the lca-mail-archive
// Worker, so the volunteers who take over each year can read the history. A list, newest first, 25 to a page, with filters for
// the address, the sender, words in the subject or the first words of the text, and a range of days; and one message opened to
// show its headers and its plain text, with a link to download the original .eml file. Read only: nothing here changes or
// deletes a message. Only text is drawn, never a message's HTML, and attachments are only named: they are inside the original.
//
// For an LCA admin, the President seat's holder and the Treasurer seat's holder, each with the second sign-in step. The server
// decides who may read, writes every list, view and download to Admin activity, and answers 404 while the switch is off.
// The page's place in the address ( ?message=<id>, and the filters and page ) is its state, so Back returns to the same list.
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/lib/utils'
import { formatDate, formatTime } from '@/lib/format'
import { FORWARD_WORDS } from '@domain/mail/archive'
import {
  NO_FILTERS, downloadArchivedMessage, getArchivedMessage, getMailArchive, needsSecondStep,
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
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

/** The address's query for a set of filters and, when one is open, a message. */
function paramsFor(filters: MailArchiveFilters, message?: string): URLSearchParams {
  const params = new URLSearchParams()
  for (const name of TEXT_FILTERS) if (filters[name].trim()) params.set(name, filters[name].trim())
  if (filters.page > 1) params.set('page', String(filters.page))
  if (message) params.set('message', message)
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
const isFiltered = (f: MailArchiveFilters): boolean => TEXT_FILTERS.some((name) => f[name].trim() !== '')

function Filters({ value, addresses, onApply }: { value: MailArchiveFilters; addresses: string[]; onApply: (next: MailArchiveFilters) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  // The fields follow the address when it changes under them (Back, a link); a press of Search leaves them as typed.
  const valueKey = JSON.stringify(TEXT_FILTERS.map((name) => value[name]))
  const [seen, setSeen] = useState(valueKey)
  if (seen !== valueKey) { setSeen(valueKey); setDraft(value) }
  const listId = `${id}-addresses`
  const nothingToClear = !(isFiltered(draft) || isFiltered(value))
  const set = (name: keyof MailArchiveFilters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [name]: e.target.value }))
  const submit = (e: FormEvent) => { e.preventDefault(); onApply({ ...draft, page: 1 }) }
  return (
    <form role="search" aria-label="Filter the mail archive" onSubmit={submit} className="space-y-3 rounded-md border border-border p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-address`} className="text-sm font-semibold">Sent to this address</label>
          <Input id={`${id}-address`} className={FIELD} list={listId} value={draft.address} onChange={set('address')} autoComplete="off" placeholder="president@louisianachess.org" maxLength={200} />
          <datalist id={listId}>{addresses.map((a) => <option key={a} value={a} />)}</datalist>
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-from`} className="text-sm font-semibold">From (name or address)</label>
          <Input id={`${id}-from`} className={FIELD} value={draft.from} onChange={set('from')} autoComplete="off" maxLength={200} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-q`} className="text-sm font-semibold">Words in the subject or the first lines</label>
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
      {item.forward === 'failed' && <span className={`${chip} border-destructive text-destructive`}>Sent back to the sender</span>}
      {item.forward === 'partial' && <span className={chip}>Passed on to some</span>}
      {!item.hasFile && <span className={chip}>No original file</span>}
    </>
  )
}

function MessageRow({ item, to }: { item: MailArchiveItem; to: string }) {
  return (
    <li>
      <Link to={to} className="block min-h-11 space-y-1 p-3 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-semibold text-ink [overflow-wrap:anywhere]">{item.subject || '(no subject)'}</span>
          <span className="text-xs text-muted-foreground whitespace-nowrap">{when(item.receivedAt)}</span>
        </span>
        <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">From {item.from || 'unknown sender'} to {item.to || 'unknown address'}</span>
        {item.snippet && <span className="block text-sm text-ink [overflow-wrap:anywhere]">{item.snippet}</span>}
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{sizeWords(item.size)}</span>
          <Badges item={item} />
        </span>
      </Link>
    </li>
  )
}

function Routes({ routes }: { routes: MailArchiveListResponse['routes'] }) {
  return (
    <details className="rounded-md border border-border">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 font-semibold text-ink">Where each address is passed on to</summary>
      <div className="space-y-2 border-t border-border p-3 text-sm">
        <p className="text-muted-foreground">Every message is also passed on to the shared inbox. An address that is not listed goes to the shared inbox alone. The list is changed in the Cloudflare dashboard, not here.</p>
        {routes.length === 0 ? <p>No address has a route yet, so every message goes to the shared inbox alone.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/40"><tr><th scope="col" className="p-2 font-semibold">Address</th><th scope="col" className="p-2 font-semibold">Also passed on to</th></tr></thead>
              <tbody className="divide-y divide-border">
                {routes.map((r) => (
                  <tr key={r.address}><th scope="row" className="p-2 align-top font-normal break-all">{r.address}</th><td className="p-2 align-top break-all">{r.destinations.length ? r.destinations.join(', ') : 'No one else'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  )
}

function ListView({ filters, onApply, setParams }: { filters: MailArchiveFilters; onApply: (next: MailArchiveFilters) => void; setParams: (params: URLSearchParams) => void }) {
  const [data, setData] = useState<MailArchiveListResponse | null>(null)
  const [error, setError] = useState<unknown>(null)
  // The key of the filters the page last heard back for; it is busy while that is not the key now asked for.
  const [answeredKey, setAnsweredKey] = useState<string | null>(null)
  const key = JSON.stringify(filters)
  const busy = answeredKey !== key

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
  useEffect(() => { if (data && !busy && data.page !== filters.page) setParams(paramsFor({ ...filters, page: data.page })) }, [data, busy, filters, setParams])

  const filtered = isFiltered(filters)
  const status = data === null ? (error ? '' : 'Loading the mail archive.') : data.total === 0 ? 'No messages match.' : `${countWords(data.total, 'message', 'messages')}, page ${data.page} of ${data.pages}.`
  const open = (id: string) => `?${paramsFor(filters, id).toString()}`
  const go = (page: number) => onApply({ ...filters, page })

  return (
    <div className="space-y-4">
      <Filters value={filters} addresses={data?.addresses ?? []} onApply={onApply} />
      {error ? (needsSecondStep(error) ? <SecondStepNote /> : <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : 'The mail archive could not be loaded.'}</p>) : null}
      <p role="status" aria-busy={busy} className="text-sm text-muted-foreground">{status}</p>
      {data && data.messages.length > 0 && (
        <ul aria-label="Messages, newest first" className="divide-y divide-border rounded-md border border-border">
          {data.messages.map((m) => <MessageRow key={m.id} item={m} to={open(m.id)} />)}
        </ul>
      )}
      {data && data.total === 0 && !error && (
        <div className="rounded-md border border-dashed border-border p-6 text-sm">
          <p className="font-semibold text-ink">{filtered ? 'No message matches these filters.' : 'No mail has been kept yet.'}</p>
          <p className="mt-1 text-muted-foreground">{filtered ? 'Try fewer words or a wider range of days.' : 'Messages appear here once the mail archive Worker is receiving them.'}</p>
        </div>
      )}
      {data && data.pages > 1 && (
        <nav aria-label="Pages of messages" className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" className={cn('min-h-11', IDLE)} aria-disabled={data.page <= 1} onClick={() => { if (data.page > 1) go(data.page - 1) }}>Previous page</Button>
          <span className="text-sm text-muted-foreground">Page {data.page} of {data.pages}</span>
          <Button type="button" variant="outline" className={cn('min-h-11', IDLE)} aria-disabled={data.page >= data.pages} onClick={() => { if (data.page < data.pages) go(data.page + 1) }}>Next page</Button>
        </nav>
      )}
      {data && <Routes routes={data.routes} />}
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

function MessageView({ id, back }: { id: string; back: string }) {
  const [message, setMessage] = useState<Message | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getArchivedMessage(id)
      .then((answer) => { if (!cancelled) setMessage(answer.message) })
      .catch((e: unknown) => { if (!cancelled) setError(e) })
    return () => { cancelled = true }
  }, [id])

  const download = useCallback(async () => {
    setSaving(true)
    setSaveError(null)
    try {
      const { blob, filename } = await downloadArchivedMessage(id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'The file could not be downloaded.')
    } finally {
      setSaving(false)
    }
  }, [id])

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

  const names = message.attachments.map((a) => `${a.name} (${sizeWords(a.size)})`).join(', ')
  return (
    <article aria-labelledby="archived-subject" className="space-y-4">
      <p>{backLink}</p>
      <h2 id="archived-subject" className="text-xl font-semibold text-ink [overflow-wrap:anywhere]">{message.subject || '(no subject)'}</h2>
      <dl className="space-y-1.5 rounded-md border border-border p-4">
        <Header label="From">{message.from}</Header>
        <Header label="To">{message.headerTo}</Header>
        <Header label="Cc">{message.headerCc}</Header>
        <Header label="Reply to">{message.replyTo}</Header>
        <Header label="Sent">{message.date}</Header>
        <Header label="Received">{when(message.receivedAt)}</Header>
        <Header label="Arrived at">{message.to}</Header>
        <Header label="Return address">{message.envelopeFrom}</Header>
        <Header label="Size">{sizeWords(message.size)}</Header>
        <Header label="Passed on">{FORWARD_WORDS[message.forward]}</Header>
        <Header label="Message ID">{message.messageId}</Header>
      </dl>

      {message.hasAttachments && (
        <p className="text-sm [overflow-wrap:anywhere]">
          This message has attachments{names ? `: ${names}${message.attachmentsMore ? `, and ${message.attachmentsMore} more` : ''}` : ''}. They are only in the original file, which you can download below.
        </p>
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
          <Button type="button" variant="outline" className="min-h-11" disabled={saving} onClick={() => void download()}>
            <Download className="mr-1.5 size-4" aria-hidden="true" /> Download original (.eml)
          </Button>
        ) : <p className="text-sm text-muted-foreground">There is no original file to download.</p>}
        {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
        <p className="text-sm text-muted-foreground">The file opens in a mail program. Open it only if you trust the sender.</p>
      </div>
    </article>
  )
}

export function AdminMailArchivePage() {
  usePageTitle('Mail archive')
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => filtersFrom(params), [params])
  const message = params.get('message')
  const apply = useCallback((next: MailArchiveFilters) => setParams(paramsFor(next)), [setParams])
  const back = `?${paramsFor(filters).toString()}`

  return (
    <div data-slot="mail-archive" className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-ink">Mail archive</h1>
        <p className="text-sm text-muted-foreground">
          Every message sent to an LCA address, kept so the history stays when volunteers change. You can read and download messages here. Nothing can be changed or deleted from this page, and each time you look is written to Admin activity.
        </p>
        <p className="text-sm"><Link to="/admin" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to Admin</Link></p>
      </div>
      {message ? <MessageView key={message} id={message} back={back} /> : <ListView filters={filters} onApply={apply} setParams={setParams} />}
    </div>
  )
}
