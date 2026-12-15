// src/pages/AdminEmailPage.tsx
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Mail, Send, Users, CheckCircle2, XCircle, Clock,
  Eye, EyeOff, FlaskConical, X, UserPlus, Search, CircleHelp, ChevronDown,
} from 'lucide-react'
import { PageHero } from '@/components/PageHero'
import { RichTextEditor } from '@/areas/governance/components/RichTextEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { NotDeliveredPanel } from '@/areas/admin/components/NotDeliveredPanel'
import { mediaManagerMayCall } from '@/areas/admin/roles'
import { PeoplePicker } from '@/areas/admin/mail/PeoplePicker'
import { peopleSearchOn } from '@/areas/admin/mail/mailTabs'
import { TWICE_ONCE, isTyped as isTypedRow, whoWords } from '@/areas/admin/mail/peopleLetter'
import { MEMBER_EMAILS_MAX, MEMBER_SEARCH_WAIT_MS, useMemberSearch } from '@/areas/admin/useMemberSearch'
import { formatDate, formatTime } from '@/lib/format'
import { ADMIN_SCROLL, LCA, GOLD_BUTTON as GOLD } from '@/lib/brand'
import { LIST_FOOTER_WORDS, PREFERENCES_LABEL, type ListFooterWords } from '@domain/mail/footer'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'
import { scheduledForWords } from '@domain/mail/sendLater'
import { ALREADY_SENDING, WAITS_FOR_SES } from '@domain/mail/newsletterWords'
import { groupStopWords } from '@domain/mail/groupSendWords'
import { safeHtml } from '@/lib/safeHtml'
import {
  getCampaigns,
  createCampaign,
  sendTestCampaignEmail,
  adminFindMembers,
  getNewsletter,
  sendNewsletter,
  sendNewsletterTest,
  stopNewsletter,
  stopCampaign,
  type ApiCampaign,
  type ApiCampaignRecipient,
  type ApiAdminMember,
  type ApiNewsletter,
} from '@/lib/api'
import { EMAIL_ADDRESS } from '@domain/format/emailAddress'

// ── The LCA newsletter list (WS16 step 5), drawn only with mailLists on ──
// With the switch off the page has Specific people alone. With it on the page
// opens on the newsletter tab, beside Specific people. No member groups are
// offered (decision 107): the server refuses a send that is not to people
// picked by hand.
// The words that only explain sit behind Help (decisions 40 and 43),
// which opens by itself the first time a person opens the tab in a browser;
// the words that say how things stand stay on the page. The newsletter's
// count, its From line and its refusals are the server's, shown as given.

/** Which recipients the page is writing to. */
type Mode = 'people' | 'newsletter'

const TODAY_TABS: ReadonlyArray<readonly [Mode, string]> = [['people', 'Specific people']]
const NEWSLETTER_TABS: ReadonlyArray<readonly [Mode, string]> = [['newsletter', 'The LCA newsletter list'], ['people', 'Specific people']]
/** The media manager's one tab (WS16 step 6): Specific people is not theirs. */
const MEDIA_MANAGER_TABS: ReadonlyArray<readonly [Mode, string]> = [['newsletter', 'The LCA newsletter list']]

const NEWSLETTER_SUBTITLE = 'Send the LCA newsletter, or a note to specific people.'
const MEDIA_MANAGER_SUBTITLE = 'Send the LCA newsletter.'
/** The subtitle with mailLists off: Specific people alone (decision 107). */
const PEOPLE_SUBTITLE = 'Send an email to specific people: members by name, or any email address.'
/** The heading over the newsletter's recent sends under the media manager's form, and the words while there are none. */
const RECENT_NEWSLETTERS = 'Recent newsletters'
const NO_NEWSLETTER_YET = 'No newsletter sent yet.'
/** The note under the test box with mailLists on, on both tabs: today's words made two sentences, without a dash.
 *  With the switch off the page keeps today's line, where it was. */
const TEST_NOTE = 'Test emails are marked [TEST] in the subject. They do not count toward send history and do not appear in it.'
/** In place of the send buttons for a sender asked for a second factor (only while a constant is set), linked to where it is set up. */
const SECOND_FACTOR_LINE = 'Set up two-factor sign-in to send group email.'
/** the guardrails for an issue (decision 23) and the simple way of writing one (decision 24), behind Help. */
const GUARDRAILS = "Name the newsletter in the subject, put member news first, and paste links by hand, a tournament's King Registration link included. A renewal reminder is a separate email."
const BOTH_LINKS = 'Each email carries an unsubscribe link and an email preferences link.'
/** What Specific people is for while the newsletter is on (Q45), behind Help. */
const SPECIFIC_PEOPLE_LINE = "For a note about a person's own membership, entry or request. News goes to the LCA newsletter list, which honors each person's choices."
// Beside the send button, drawn off, while Resend still sends: the newsletter goes out through Amazon SES alone (Q41).
// The words are the server's own, WAITS_FOR_SES, read from the one copy both write (checkpoint M's review).

/** The one key this page keeps in the browser, with mailLists on: that the newsletter tab's Help has opened by itself once. */
const HELP_SHOWN_KEY = 'lca-newsletter-help'

/** Whether Help has opened by itself in this browser before; a browser that refuses storage reads as yes, so Help starts closed. */
function helpShownBefore(): boolean {
  try {
    return window.localStorage.getItem(HELP_SHOWN_KEY) !== null
  } catch {
    return true
  }
}

function rememberHelpShown(): void {
  try {
    window.localStorage.setItem(HELP_SHOWN_KEY, 'shown')
  } catch {
    // A browser that refuses storage opens Help from its button alone.
  }
}

/** A button that opens and closes the part it names, with a visible ring and room for a finger: 44px tall, words of 14px. */
const OPENER = 'inline-flex min-h-11 min-w-6 items-center gap-1 rounded-md px-1.5 text-sm font-medium text-ink outline-none hover:underline focus-visible:ring-3 focus-visible:ring-focus'

/** A control of the newsletter's tab on a phone: at least 44px tall, so a finger finds it (checkpoint M's review). */
const PHONE_TALL = 'max-sm:min-h-11'

// Relative: the preview is served from the same origin as the logo, so this
// is correct wherever the site is deployed — including the dev server, where
// an absolute production URL was the one asset that had to reach the
// internet to render. The 280-pixel file real emails draw (19 KB), not the
// 2.4 MB source picture: drawn 120 pixels wide, it is sharp up to twice that.
const LOGO_URL = '/email-logo.jpg'

// The footer shows what RECIPIENTS will see, which is the server's SITE_URL,
// not whatever host an admin happens to be previewing from. Falls back to the
// same default functions/utils/site.ts uses.
const SITE_URL_DISPLAY = (
  import.meta.env.VITE_SITE_URL ?? 'https://www.louisianachess.org'
).replace(/^https?:\/\//, '')

/** Visual mirror of functions/utils/admin/campaigns.ts → wrapBrandedEmail().
 *  Preview only — the actual email HTML is generated server-side. If you
 *  change the backend template's colors/spacing, update this one too. */

function BrandedEmailPreview({ subject, bodyHtml, listFooter }: { subject: string; bodyHtml: string; listFooter?: ListFooterWords }) {
  return (
    <div className="overflow-hidden rounded-xl border shadow-sm" style={{ background: LCA.cream }}>
      <div style={{ maxWidth: 480, margin: '0 auto', background: '#fff', borderRadius: 12, overflow: 'hidden', border: '1px solid #e0ddd5' }}>
        {/* Header */}
        <div style={{ background: LCA.navy, padding: '24px 28px', textAlign: 'center' }}>
          <img src={LOGO_URL} alt="Louisiana Chess Association" width={120} style={{ display: 'block', margin: '0 auto', borderRadius: 8 }} />
        </div>
        {/* Gold bar */}
        <div style={{ background: LCA.gold, height: 4, fontSize: 0, lineHeight: 0 }}>&nbsp;</div>
        {/* Body */}
        <div style={{ padding: '24px 28px 20px' }}>
          <h1 style={{ margin: '0 0 12px', fontSize: 18, color: LCA.navy, fontFamily: 'Georgia, serif' }}>
            {subject || 'Your subject line will appear here'}
          </h1>
          {bodyHtml ? (
            <div
              className="prose prose-sm max-w-none"
              style={{ color: '#444', fontSize: 13, lineHeight: 1.6, minHeight: 60 }}
              dangerouslySetInnerHTML={{ __html: safeHtml(bodyHtml) }}
            />
          ) : (
            <div className="prose prose-sm max-w-none" style={{ color: '#444', fontSize: 13, lineHeight: 1.6, minHeight: 60 }}>
              <p style={{ color: '#aaa', fontStyle: 'italic' }}>Your message will appear here as you type.</p>
            </div>
          )}
        </div>
        {/* Footer */}
        <div style={{ background: LCA.cream, borderTop: '1px solid #e0ddd5', padding: '16px 28px', textAlign: 'center' }}>
          <p style={{ margin: '0 0 4px', fontSize: 12, color: '#3a3f4b' }}>Questions? Just reply to this email and it will reach us.</p>
          {/* A list's footer, from the words the email's own footer is built from (domain/mail/footer.ts); no postal address. */}
          {listFooter && (
            <>
              <p style={{ margin: '0 0 6px', fontSize: 13, color: '#3a3f4b' }}>{listFooter.reason}</p>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: '#3a3f4b' }}>
                <span style={{ color: LCA.navy, textDecoration: 'underline' }}>{listFooter.unsubscribeLabel}</span>
                {' · '}
                <span style={{ color: LCA.navy, textDecoration: 'underline' }}>{PREFERENCES_LABEL}</span>
              </p>
            </>
          )}
          <p style={{ margin: 0, fontSize: 11, color: '#999' }}>
            Louisiana Chess Association · <span style={{ color: LCA.navy }}>{SITE_URL_DISPLAY}</span>
          </p>
        </div>
      </div>
    </div>
  )
}

const STATUS_META: Record<string, { label: string; icon: typeof Clock; className: string }> = {
  sending: { label: 'Sending…', icon: Clock, className: 'bg-lca-gold/15 text-gold-ink-badge' },
  completed: { label: 'Completed', icon: CheckCircle2, className: 'bg-ok-100 text-ok' },
  failed: { label: 'Failed', icon: XCircle, className: 'bg-bad-100 text-bad-700' },
  // A letter to chosen people waiting for its time, and one held: each its mark and its word, whatever mailLater says,
  // so a letter given a time before it was turned off never reads as sending. With mailLater on, its time or its reason
  // in words follows on the row's own line (scheduledLine, heldLine), never the color alone.
  scheduled: { label: 'Scheduled', icon: Clock, className: 'bg-info-100 text-info-800' },
  held: { label: 'Not sent', icon: XCircle, className: 'bg-bad-100 text-bad-700' },
}
/** A sending newsletter the server says waits, in its own row, with mailLists on: in words, with the clock mark. */
const WAITING_META = { ...STATUS_META.sending, label: 'Waiting' }

/**
 * When a send was made, in a row of the history or of the newsletter's recent sends. With mailLists on, as the site
 * writes a stored time: the day with its weekday and year and the time on the 12-hour clock, in Louisiana, read as
 * the UTC that datetime('now') wrote ("Tue, Nov 3, 2026 · 9:00 AM"). With it off, today's words.
 */
function sentAt(createdAt: string): string {
  if (!FEATURES.mailLists) return new Date(createdAt).toLocaleString()
  return `${formatDate(createdAt, { stored: 'utc', year: true })} · ${formatTime(createdAt, { stored: 'utc' })}`
}

/** A large row's line clips what falls before its left edge, where a piece that starts a line keeps its separator. */
const ROW_CLIP = 'overflow-hidden'

/**
 * The pieces of a large row's line, with mailLists on: a wrapping row in which each piece after the first carries its
 * " · " before it, in the gap between pieces. The row starts one gap to the left of the line, which ROW_CLIP clips, so a
 * piece that starts a line has its separator in the clipped gap and shows none, and no line ends on one; a piece never
 * breaks inside itself ("112 recipients", "2 failed"). Each piece is its own element and the separators are hidden from
 * a screen reader. No script and no measuring.
 */
function RowPieces({ pieces }: { pieces: Array<{ words: string; className?: string }> }) {
  return (
    <span className="-ml-2.5 flex flex-wrap">
      {pieces.map((piece, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className={cn(i > 0 && 'relative', 'ml-2.5 whitespace-nowrap', piece.className)}>
            {i > 0 && <span aria-hidden="true" className="absolute right-full w-2.5 text-center">·</span>}
            {i > 0 && ' '}
            {piece.words}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

/**
 * One send in the history's style. With mailLists on its count keeps its number with its noun, and a newsletter's row
 * can carry `extra`, why it waits, beside its own counts, and `large` draws its words at 14px; with the switch off it is today's row.
 * A `large` row never starts or ends a line on its separator: its pieces, the date, the time and the count, and the
 * sent count, the failed count and the share, wrap as whole pieces (see RowPieces), so a line breaks only between them.
 * `waiting`, which the tab gives the sending newsletter while the server says it waits, reads "Waiting" in place of
 * "Sending…".
 */
function CampaignRow({ c, extra, large, waiting }: { c: ApiCampaign; extra?: ReactNode; large?: boolean; waiting?: boolean }) {
  const meta = waiting ? WAITING_META : STATUS_META[c.status] ?? STATUS_META.sending
  const Icon = meta.icon
  // With mailLater on: a waiting letter's time in words, and why a held one was not sent, each a plain line.
  const scheduledLine = FEATURES.mailLater && c.status === 'scheduled' && c.send_at ? scheduledForWords(c.send_at) : null
  const heldLine = FEATURES.mailLater && c.status === 'held' && c.held_reason ? c.held_reason : null
  const pct = c.total_recipients > 0
    ? Math.round(((c.sent_count + c.failed_count) / c.total_recipients) * 100)
    : 0

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{c.subject}</p>
          <p className={cn('mt-0.5', large ? 'text-sm' : 'text-xs', 'text-muted-foreground', large && ROW_CLIP)}>
            {large ? (
              <RowPieces pieces={[
                { words: formatDate(c.created_at, { stored: 'utc', year: true }) },
                { words: formatTime(c.created_at, { stored: 'utc' }) },
                { words: `${c.total_recipients} recipients` },
              ]} />
            ) : (
              <>{sentAt(c.created_at)} · {FEATURES.mailLists ? <span className="whitespace-nowrap">{c.total_recipients} recipients</span> : <>{c.total_recipients} recipients</>}</>
            )}
          </p>
        </div>
        <span className={cn('flex flex-shrink-0 items-center gap-1 rounded-full px-2 py-0.5', large ? 'text-sm' : 'text-[11px]', 'font-medium', meta.className)}>
          <Icon className="size-3" /> {meta.label}
        </span>
      </div>
      <div className="mt-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-lca-gold transition-all" style={{ width: `${pct}%` }} />
        </div>
        {large ? (
          <p className={cn('mt-1 text-sm text-muted-foreground', ROW_CLIP)}>
            <RowPieces pieces={[
              { words: `${c.sent_count} sent` },
              ...(c.failed_count > 0 ? [{ words: `${c.failed_count} failed`, className: 'text-bad' }] : []),
              { words: `${pct}%` },
            ]} />
          </p>
        ) : (
          <p className="mt-1 text-[11px] text-muted-foreground">
            {c.sent_count} sent
            {c.failed_count > 0 && <span className="text-bad"> · {c.failed_count} failed</span>}
            {' '}· {pct}%
          </p>
        )}
        {scheduledLine && <p className={cn('mt-1 text-ink', large ? 'text-sm' : 'text-xs')}>{scheduledLine}</p>}
        {heldLine && <p className={cn('mt-1 text-ink', large ? 'text-sm' : 'text-xs')}>{heldLine}</p>}
        {extra}
      </div>
    </div>
  )
}

/** A newsletter send as the history's rows draw a campaign, so the newsletter tab's recent sends are in the history's style. */
function asCampaign(send: ApiNewsletter['summary']['recent'][number]): ApiCampaign {
  return {
    id: send.id,
    subject: send.subject,
    total_recipients: send.totalRecipients,
    sent_count: send.sentCount,
    failed_count: send.failedCount,
    status: send.status,
    created_at: send.createdAt,
    completed_at: send.completedAt,
  }
}

/**
 * The box an LCA admin ticks to send the newsletter's test through Amazon SES while Resend still sends, so the stored
 * key can be proved from the site before the cutover; drawn for no one else. The server reads it from WS16 step 7 on.
 */
function SesTestChoice({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  const { role } = useAuth()
  if (role !== 'lca_admin') return null
  return (
    <label className={cn('mt-2 flex min-h-6 items-center gap-2 text-sm text-ink', PHONE_TALL)}>
      <input type="checkbox" className="size-4 accent-ink" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Send the test through Amazon SES
    </label>
  )
}

/** The members whose address is one of these, as the server finds them, MEMBER_EMAILS_MAX addresses at a time; none it could not read. */
async function membersByEmail(emails: readonly string[]): Promise<ApiAdminMember[]> {
  const found: ApiAdminMember[] = []
  for (let at = 0; at < emails.length; at += MEMBER_EMAILS_MAX) {
    try {
      found.push(...(await adminFindMembers({ emails: emails.slice(at, at + MEMBER_EMAILS_MAX), limit: 200 })).members)
    } catch {
      return found
    }
  }
  return found
}

/**
 * `embedded` renders it as a section of the admin panel: no page hero or
 * outer page padding, and the panel sets the tab title. `mediaManager`, which
 * the admin panel gives with mailLists on for the media manager alone (WS16
 * step 6), draws their form of the page: the newsletter's tab alone, with no
 * Specific people and no Send history column; no call but the newsletter's
 * own, so nothing of today's history, members or clubs is asked for; and,
 * while mediaManagerMayCall says no (its constant set, no second factor), one
 * line linked to where it is set up in place of the send buttons.
 */
export function AdminEmailPage({ embedded = false, mediaManager, noSecondFactor = false }: { embedded?: boolean; mediaManager?: { secondFactor: boolean }; noSecondFactor?: boolean } = {}) {
  usePageTitle(embedded ? 'Admin · Group email' : 'Group Email')
  const forMediaManager = FEATURES.mailLists && mediaManager !== undefined
  // noSecondFactor: the president whom presidentMayCall refuses, or an LCA admin seat holder without a second factor.
  const canSend = !noSecondFactor && (!forMediaManager || mediaManagerMayCall(mediaManager?.secondFactor === true))
  // The media manager's test goes to their own account's address alone, which the page shows whole, as the dashboard
  // and the support page show a person their own address (checkpoint M's review).
  const { member, user } = useAuth()
  const ownEmail = member?.email || user?.email || ''

  const [campaigns, setCampaigns] = useState<ApiCampaign[]>([])
  const [loadingHistory, setLoadingHistory] = useState(!noSecondFactor)
  // A typed or pasted address being looked up before it joins the list.
  const [adding, setAdding] = useState(false)
  // The typed addresses that belong to a member, as the server last answered for the addresses typed now.
  const [typedKnown, setTypedKnown] = useState<{ typed: string; known: ReadonlySet<string> } | null>(null)

  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')

  const [confirming, setConfirming] = useState(false)
  const [manuallyAdded, setManuallyAdded] = useState<ApiCampaignRecipient[]>([])
  // 'people' = start from nobody and add names or typed-in addresses.
  // 'newsletter' = the LCA newsletter list, with mailLists on, where the page opens.
  const [mode, setMode] = useState<Mode>(FEATURES.mailLists ? 'newsletter' : 'people')
  // Addresses with no account behind them.
  const [extraEmails, setExtraEmails] = useState<string[]>([])
  const [addSearch, setAddSearch] = useState('')
  // Which picker Specific people draws, decided once (peopleSearchOn): with the one Email page on, the names-only search
  // picker shared with the letter to chosen people; with it off, as it ships, this page's own picker below, unchanged.
  const [searchPicker] = useState(peopleSearchOn)

  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPreview, setShowPreview] = useState(false)

  const [testEmail, setTestEmail] = useState('')
  const [testSending, setTestSending] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)

  // The newsletter tab, with mailLists on: the server's answer, the test through Amazon SES, the stop's words, and the
  // two parts that open, Help (open by itself the first time in this browser) and Who gets it (closed when the tab opens).
  const [newsletter, setNewsletter] = useState<ApiNewsletter | null>(null)
  const [newsletterFailed, setNewsletterFailed] = useState(false)
  const [sesTest, setSesTest] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [stopped, setStopped] = useState<string | null>(null)
  // Group email's own Stop, with groupEmailStop on: the campaign being stopped, and the words the history's status line shows.
  const [stoppingCampaign, setStoppingCampaign] = useState<string | null>(null)
  const [campaignStopped, setCampaignStopped] = useState<string | null>(null)
  // The history's status line, where focus goes after a stop, since the Stop button is gone once its row has closed.
  const stopLineRef = useRef<HTMLDivElement>(null)
  const [helpOpen, setHelpOpen] = useState(() => FEATURES.mailLists && !helpShownBefore())
  const [whoOpen, setWhoOpen] = useState(false)
  const helpId = useId()
  const whoId = useId()

  async function loadHistory() {
    try {
      setCampaigns(await getCampaigns())
    } catch { /* keep prior list on transient failure */ }
  }

  /** The newsletter's count, sender and recent sends read again; a failure keeps what the tab shows. */
  async function loadNewsletter() {
    try {
      setNewsletter(await getNewsletter())
    } catch { /* keep what the tab shows on a transient failure, as the history does */ }
  }

  useEffect(() => {
    // The media manager's page asks for none of Group email's own lists: no members and no history.
    if (forMediaManager) return
    let cancelled = false
    // The president marked noSecondFactor is refused the history, so it is not asked for (and never shown loading).
    if (!noSecondFactor) {
      getCampaigns()
        .then((c) => { if (!cancelled) setCampaigns(c) })
        .catch(() => { /* keep prior list on transient failure */ })
        .finally(() => { if (!cancelled) setLoadingHistory(false) })
    }
    return () => { cancelled = true }
  }, [forMediaManager, noSecondFactor])

  // With mailLists on the page opens on the newsletter tab: its answer is read, and Help, open by itself, is remembered
  // as shown. With the switch off nothing here runs, so no key is read or written. The media manager whom
  // mediaManagerMayCall refuses is refused the newsletter's calls, so the page asks nothing, as it opens or on a click.
  useEffect(() => {
    if (!FEATURES.mailLists) return
    let cancelled = false
    rememberHelpShown()
    if (!canSend) return
    getNewsletter()
      .then((n) => { if (!cancelled) setNewsletter(n) })
      .catch((err: unknown) => {
        if (cancelled) return
        setNewsletterFailed(true)
        if (err instanceof Error) setError(err.message)
      })
    return () => { cancelled = true }
  }, [canSend])

  // Poll while any campaign is still sending, and with mailLists on while a newsletter is; the media manager's page
  // reads the newsletter alone.
  const newsletterSending = newsletter?.summary.recent.some((s) => s.status === 'sending') ?? false
  useEffect(() => {
    if (!campaigns.some((c) => c.status === 'sending') && !newsletterSending) return
    // The president marked noSecondFactor reads neither, so nothing is polled for them.
    if (noSecondFactor) return
    const timer = setInterval(() => {
      if (!forMediaManager) void loadHistory()
      if (FEATURES.mailLists) void loadNewsletter()
    }, 3000)
    return () => clearInterval(timer)
  }, [campaigns, newsletterSending, forMediaManager, noSecondFactor])

  // The send list: the members picked by name, one for each address, then the typed addresses that are not theirs.
  // A child's profile carries its parent's address, and the server sends one copy for each address (keeping the
  // parent's own row: onePickedPerAddress in functions/utils/admin/campaigns.ts), so the count here is one per
  // address too, the first picked standing for the household. A member found by the names-only search (PeoplePicker.tsx,
  // with the one Email page on) comes with no address, so is kept by id, and the server makes the household's one copy.
  const finalList = useMemo(() => {
    const seen = new Set<string>()
    const members = manuallyAdded.filter((r) => {
      const key = r.email.trim().toLowerCase() || `id:${r.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const onList = new Set(members.map((r) => r.email.trim().toLowerCase()))
    const typed = extraEmails
      .filter((e) => !onList.has(e))
      .map((e) => ({ id: `ext:${e}`, email: e, full_name: e }))
    return [...members, ...typed]
  }, [manuallyAdded, extraEmails])

  function handlePreview() {
    setConfirming(true)
  }

  function removeManual(id: string) {
    setManuallyAdded((prev) => prev.filter((p) => p.id !== id))
  }
  function removeExtra(email: string) {
    setExtraEmails((prev) => prev.filter((e) => e !== email))
  }
  async function addExtra(raw: string) {
    // Accepts one address or several pasted at once (commas, spaces, lines).
    const found = raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => EMAIL_ADDRESS.test(e))
    if (found.length === 0 || adding) return
    // Someone typed a member's address: add the member instead. The server is asked who they are; a lookup that
    // fails adds every address as typed, as when the member list could not be read. Until it answers, Confirm & send
    // stays off, so nothing is sent without them, and the words typed stay in the box.
    setAdding(true)
    let byEmail: Map<string, ApiAdminMember>
    try {
      byEmail = new Map((await membersByEmail(found)).map((m) => [m.email.toLowerCase(), m]))
    } finally {
      setAdding(false)
    }
    setAddSearch((now) => (now === raw ? '' : now))
    const members = found.map((e) => byEmail.get(e)).filter((m): m is ApiAdminMember => !!m)
    if (members.length) {
      setManuallyAdded((prev) => [
        ...prev,
        ...members.filter((m) => !prev.some((p) => p.id === m.id)).map((m) => ({ id: m.id, email: m.email, full_name: m.full_name })),
      ])
    }
    const outsiders = found.filter((e) => !byEmail.has(e))
    setExtraEmails((prev) => [...new Set([...prev, ...outsiders])])
  }
  function removeFromList(r: ApiCampaignRecipient) {
    if (r.id.startsWith('ext:')) removeExtra(r.email)
    else removeManual(r.id)
  }
  function addManual(m: ApiAdminMember) {
    setManuallyAdded((prev) => [...prev, { id: m.id, email: m.email, full_name: m.full_name }])
    setAddSearch('')
  }

  async function handleSend() {
    setSending(true)
    setError(null)
    try {
      await createCampaign({
        subject: subject.trim(),
        bodyHtml: body,
        includeMemberIds: manuallyAdded.map((m) => m.id),
        onlySelected: true,
        extraEmails,
      })
      setSubject('')
      setBody('')
      setConfirming(false)
      setManuallyAdded([])
      setExtraEmails([])
      await loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start campaign')
    } finally {
      setSending(false)
    }
  }

  /** The newsletter's send, after its one confirm step; a refusal's words, as the server gives them, go in the error line. */
  async function handleSendNewsletter() {
    if (!window.confirm(`Send to the LCA newsletter list (${newsletter?.summary.willGet ?? 0} addresses)?`)) return
    setSending(true)
    setError(null)
    setStopped(null)
    try {
      await sendNewsletter({ subject: subject.trim(), bodyHtml: body })
      setSubject('')
      setBody('')
      await Promise.all([loadNewsletter(), forMediaManager ? null : loadHistory()])
    } catch (err) {
      if (err instanceof Error) setError(err.message)
    } finally {
      setSending(false)
    }
  }

  /** The stop, after its own question: its words go in the newsletter's status region, and a refusal's in the error line. */
  async function handleStop() {
    if (!window.confirm("Stop the newsletter? Addresses not yet reached won't get it.")) return
    setStopping(true)
    setError(null)
    try {
      const { stopped: count } = await stopNewsletter()
      setStopped(`Stopped. ${count} addresses were not sent it.`)
      await Promise.all([loadNewsletter(), forMediaManager ? null : loadHistory()])
    } catch (err) {
      if (err instanceof Error) setError(err.message)
    } finally {
      setStopping(false)
    }
  }

  /**
   * Group email's Stop for one campaign that is sending, after a question that names it: the counts, or a refusal's words
   * as the server gives them, go in the history's status line, the history is read again either way, and focus moves to
   * the status line, so a keyboard or screen reader user is not left on a button that is gone.
   */
  async function handleStopCampaign(c: ApiCampaign) {
    if (!window.confirm(`Stop sending \u201c${c.subject}\u201d? People it has not reached yet will not get it.`)) return
    setStoppingCampaign(c.id)
    setCampaignStopped(null)
    try {
      setCampaignStopped(groupStopWords(await stopCampaign(c.id)))
    } catch (err) {
      setCampaignStopped(err instanceof Error ? err.message : 'The email could not be stopped. Try again.')
    } finally {
      setStoppingCampaign(null)
      await loadHistory()
      stopLineRef.current?.focus()
    }
  }

  async function handleSendTest() {
    const testTo = forMediaManager ? ownEmail : testEmail.trim()
    setTestSending(true)
    setTestResult(null)
    try {
      if (mode === 'newsletter') {
        // The newsletter's own test, with the real footer and links for this address, through Amazon SES when asked.
        const service = sesTest && newsletter?.sendsThrough === 'resend' ? { service: 'ses' as const } : {}
        await sendNewsletterTest({ to: testTo, subject: subject.trim(), bodyHtml: body, ...service })
      } else {
        await sendTestCampaignEmail({ email: testTo, subject: subject.trim(), bodyHtml: body })
      }
      setTestResult({ ok: true, message: `Test email sent to ${testTo}.` })
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof Error ? err.message : 'Failed to send test email' })
    } finally {
      setTestSending(false)
    }
  }

  const canPreview = subject.trim().length > 0 && body.trim().length > 0
  const canTest = canPreview && EMAIL_ADDRESS.test(forMediaManager ? ownEmail : testEmail.trim())

  const addQuery = addSearch.trim().toLowerCase()
  // Everyone picked stays out of the search, a second member of a household too, though the list counts the household once.
  const finalIds = useMemo(() => [...new Set([...manuallyAdded.map((r) => r.id), ...finalList.map((r) => r.id)])], [manuallyAdded, finalList])
  // With the one Email page on, the names-only search picker (PeoplePicker.tsx) finds members and takes typed addresses
  // itself, so neither search below asks anything.
  const typedAddresses = searchPicker ? [] : addSearch.split(/[\s,;]+/).filter((e) => EMAIL_ADDRESS.test(e.trim()))
  // A search by name or email, of two letters or more, while no address is typed; the server finds the members,
  // leaving out those already on the list. A refusal (the President seat's holder whose role may not read the member
  // list) is said where the search answers.
  const addFound = useMemberSearch(!searchPicker && typedAddresses.length === 0 ? addSearch : '', { minLength: 2, exclude: finalIds })
  const addMatches = addFound.matches
  // The typed addresses' "(no account)" waits for the server's answer on whose they are.
  const typedKey = typedAddresses.map((e) => e.trim().toLowerCase()).join(',')
  useEffect(() => {
    if (!typedKey) return
    let current = true
    const timer = setTimeout(() => {
      membersByEmail(typedKey.split(',')).then((members) => {
        if (current) setTypedKnown({ typed: typedKey, known: new Set(members.map((m) => m.email.toLowerCase())) })
      })
    }, MEMBER_SEARCH_WAIT_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [typedKey])
  const typedAnswered = typedKnown !== null && typedKnown.typed === typedKey

  // With mailLists on the subtitle says what the page offers now; today's promises a group by role, club or status.
  const tabs = forMediaManager ? MEDIA_MANAGER_TABS : FEATURES.mailLists ? NEWSLETTER_TABS : TODAY_TABS
  const subtitle = forMediaManager ? MEDIA_MANAGER_SUBTITLE : NEWSLETTER_SUBTITLE
  const waitsForSes = newsletter?.sendsThrough === 'resend'
  // The newsletter tab's own words are 14px or more, its openers and its controls on a phone 44px tall (checkpoint M's
  // review); every other tab, and the page with mailLists off, keeps today's sizes.
  const nl = mode === 'newsletter'
  // Why the sending newsletter waits, named by its subject and then in the server's words, unchanged, as two sentences:
  // beside its own counts, and beside the Send button it holds back. Its row's status then reads "Waiting".
  const sendingNow = newsletter?.summary.recent.find((s) => s.status === 'sending')
  const waitingLine = sendingNow && newsletter?.summary.waits ? `\u201c${sendingNow.subject}\u201d is waiting. ${newsletter.summary.waits}` : null

  // The newsletter's own recent sends, with the status region and the stop: in the history column for everyone who may
  // send it, and under its tab on the media manager's page, which draws no Send history column.
  const newsletterSends = (
    <div className="space-y-3">
      <div role="status" className="space-y-1 text-sm text-ink">
        {stopped && <p>{stopped}</p>}
      </div>
      {newsletterSending && (
        <Button type="button" variant="outline" className={PHONE_TALL} disabled={stopping} onClick={handleStop}>
          Stop sending
        </Button>
      )}
      {newsletter === null ? (
        !newsletterFailed && <p className="text-sm text-muted-foreground">Loading…</p>
      ) : newsletter.summary.recent.length === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">{NO_NEWSLETTER_YET}</p>
        </div>
      ) : (
        newsletter.summary.recent.map((send) => (
          <CampaignRow
            key={send.id}
            c={asCampaign(send)} large waiting={send.status === 'sending' && waitingLine !== null}
            extra={send.status === 'sending' ? <p role="status" className="mt-2 text-sm text-ink">{waitingLine}</p> : undefined}
          />
        ))
      )}
    </div>
  )

  return (
    <div>
      {FEATURES.mailLists && embedded ? (
        <div className="mb-5">
          <h2 className="text-xl font-bold text-ink">Group email</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        </div>
      ) : FEATURES.mailLists ? (
        <PageHero title="Group email" subtitle={subtitle} />
      ) : embedded ? (
        <div className="mb-5">
          <h2 className="text-xl font-bold text-ink">Group email</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {PEOPLE_SUBTITLE}
          </p>
        </div>
      ) : (
        <PageHero
          title="Group email"
          subtitle={PEOPLE_SUBTITLE}
        />
      )}

      <section className={embedded ? '' : 'mx-auto max-w-6xl px-6 py-10'}>
        {/* With mailLists on the editor has the page's whole width and Send history follows under it, so the editor
            is never squeezed beside a column that is mostly empty (decision 119). With it off, the two columns of before. */}
        <div className={cn('grid gap-10', !FEATURES.mailLists && !forMediaManager && !noSecondFactor && (embedded ? 'xl:grid-cols-[1.3fr_1fr]' : 'lg:grid-cols-[1.3fr_1fr]'))}>

          {/* ── Compose ── */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <Mail className="size-5 text-gold-ink" />
              <h2 className="text-xl font-bold text-ink">Compose</h2>
            </div>

            <div className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
              <div>
                {FEATURES.mailLists ? (
                  <div className="flex items-center justify-between gap-2">
                    <Label className={nl ? 'text-sm' : 'text-xs'}>Recipients</Label>
                    <button type="button" aria-expanded={helpOpen} aria-controls={helpId} onClick={() => setHelpOpen((open) => !open)} className={OPENER}>
                      <CircleHelp className="size-3.5" aria-hidden="true" /> Help
                    </button>
                  </div>
                ) : (
                  <Label className="text-xs">Recipients</Label>
                )}
                <div role="tablist" className={cn('mb-2 mt-1.5 inline-flex rounded-lg border p-0.5', FEATURES.mailLists ? 'text-sm' : 'text-xs', 'font-medium')}>
                  {tabs.map(([value, label]) => (
                    <button key={value} type="button" role="tab" aria-selected={mode === value}
                      onClick={() => {
                        setMode(value)
                        setConfirming(false)
                        // Choosing the newsletter tab reads its answer again, with Who gets it closed, for anyone who may send it.
                        if (value === 'newsletter') {
                          setWhoOpen(false)
                          if (canSend) void loadNewsletter()
                        }
                      }}
                      className={cn('rounded-md px-3 py-1 transition-colors',
                        mode === value ? 'bg-brand-navy text-white' : 'text-muted-foreground hover:text-foreground', FEATURES.mailLists && PHONE_TALL)}>
                      {label}
                    </button>
                  ))}
                </div>
                {FEATURES.mailLists && (
                  <section id={helpId} hidden={!helpOpen} aria-labelledby={`${helpId}-heading`} className="mb-2 rounded-lg border bg-muted/40 p-3 text-sm text-ink">
                    <h3 id={`${helpId}-heading`} className="mb-1 font-semibold">Help</h3>
                    {mode === 'newsletter' ? (
                      <>
                        <p>{GUARDRAILS}</p>
                        <p className="mt-1">{BOTH_LINKS}</p>
                      </>
                    ) : (
                      <p>{SPECIFIC_PEOPLE_LINE}</p>
                    )}
                  </section>
                )}
                {mode === 'people' ? (
                  <p className="text-[11px] text-muted-foreground">
                    Start from nobody: search members by name, or type any email address, including people without an account.
                  </p>
                ) : mode === 'newsletter' ? (
                  <div className="space-y-1 text-sm text-ink">
                    {newsletter && (
                      <>
                        <p>{newsletter.summary.willGet} addresses will get it.</p>
                        <button type="button" aria-expanded={whoOpen} aria-controls={whoId} onClick={() => setWhoOpen((open) => !open)} className={cn(OPENER, '-ml-1.5')}>
                          Who gets it <ChevronDown className={cn('size-3.5 transition-transform', whoOpen && 'rotate-180')} aria-hidden="true" />
                        </button>
                        {/* Plain words 6px under the opener, as the test note sits under the test box: the group's 4px under the opener and 2px here. */}
                        <p id={whoId} hidden={!whoOpen} className="mt-0.5 text-sm text-ink">
                          Every address on an account with an active membership, once. Left out: {newsletter.summary.turnedOff + newsletter.summary.stoppedAll} who turned the newsletter off and {newsletter.summary.doNotSend} that no longer receive mail.
                        </p>
                        <p>It goes from {newsletter.from}.</p>
                      </>
                    )}
                  </div>
                ) : null}
              </div>

              <div>
                <Label className={nl ? 'text-sm' : 'text-xs'}>Subject</Label>
                <Input className={cn('mt-1', nl && PHONE_TALL)} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Fall tournament registration is open" />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label className={nl ? 'text-sm' : 'text-xs'}>Message</Label>
                  <button type="button" onClick={() => setShowPreview((p) => !p)} className={cn('flex items-center gap-1', nl ? cn('text-sm', PHONE_TALL) : 'text-[11px]', 'font-medium text-ink hover:underline')}>
                    {showPreview ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                    {showPreview ? 'Hide preview' : 'Preview email'}
                  </button>
                </div>
                <div className="mt-1">
                  <RichTextEditor content={body} onChange={setBody} tallOnPhone={nl} />
                </div>
                {showPreview && (
                  <div className="mt-3">
                    <p className={cn('mb-1.5', nl ? 'text-sm' : 'text-[11px]', 'text-muted-foreground')}>This is how it will look in the recipient's inbox:</p>
                    <BrandedEmailPreview subject={subject} bodyHtml={body} listFooter={mode === 'newsletter' ? LIST_FOOTER_WORDS[NEWSLETTER_LIST_ID] : undefined} />
                  </div>
                )}
              </div>

              {/* ── Test send ── */}
              {canSend && (
              <div className="rounded-lg border border-dashed p-3">
                <p className={cn('mb-2 flex items-center gap-1.5', nl ? 'text-sm' : 'text-[11px]', 'font-medium text-muted-foreground')}>
                  <FlaskConical className="size-3.5 text-gold-ink" />
                  Send yourself a test before the real thing
                </p>
                <div className={cn('flex gap-2', forMediaManager && 'items-center justify-between')}>
                  {forMediaManager ? (
                    // The media manager's test goes to their own address, shown whole; there is no box to type another in.
                    <p className="min-w-0 truncate text-sm text-ink">{ownEmail}</p>
                  ) : (
                    <Input
                      className={cn('h-8 text-sm', nl && PHONE_TALL)}
                      value={testEmail}
                      onChange={(e) => { setTestEmail(e.target.value); setTestResult(null) }}
                      placeholder="you@example.com"
                    />
                  )}
                  <Button type="button" variant="outline" size="sm" className={cn('flex-shrink-0', nl && cn('text-sm', PHONE_TALL))} disabled={!canTest || testSending} onClick={handleSendTest}>
                    {testSending ? 'Sending…' : 'Send test'}
                  </Button>
                </div>
                {mode === 'newsletter' && waitsForSes && <SesTestChoice checked={sesTest} onChange={setSesTest} />}
                {FEATURES.mailLists ? (
                  <p role="status" className={cn(nl ? 'text-sm' : 'text-xs', testResult && 'mt-2', testResult?.ok ? 'text-ok-700' : 'text-destructive')}>{testResult?.message}</p>
                ) : testResult && (
                  <p className={cn('mt-2 text-xs', testResult.ok ? 'text-ok-700' : 'text-destructive')}>{testResult.message}</p>
                )}
                <p className={cn('mt-1.5', nl ? 'text-sm' : 'text-[10px]', 'text-muted-foreground')}>
                  {FEATURES.mailLists ? TEST_NOTE : <>
                  Test emails are marked [TEST] in the subject and don't count toward — or appear in — send history.
                  </>}
                </p>
              </div>
              )}

              {FEATURES.mailLists ? (
                <p role="status" className="text-sm text-destructive">{error}</p>
              ) : error && <p className="text-sm text-destructive">{error}</p>}

              {!canSend ? (
                // The sender refused by mediaManagerMayCall or marked noSecondFactor: in place of the send buttons,
                // one line to where it is set up, since the newsletter's every call is refused until then.
                <p className="text-sm text-ink">
                  <Link to="/account/security" className="rounded-sm font-medium underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus">
                    {SECOND_FACTOR_LINE}
                  </Link>
                </p>
              ) : mode === 'newsletter' ? (
                <div className="space-y-1.5">
                  {/* Off while Resend still sends, and while a newsletter is sending, with the reason beside it; the one confirm
                      step asks with the count. */}
                  <Button
                    type="button"
                    className={cn('w-full', GOLD, PHONE_TALL)}
                    disabled={sending || waitsForSes || newsletterSending || newsletter === null || !canPreview}
                    onClick={handleSendNewsletter}
                  >
                    <Send className="mr-1.5 size-3.5" /> {sending ? 'Sending…' : 'Send to the LCA newsletter list'}
                  </Button>
                  {waitsForSes ? (
                    <p className="text-sm text-muted-foreground">{WAITS_FOR_SES}</p>
                  ) : newsletterSending ? (
                    <p className="text-sm text-muted-foreground">{waitingLine ?? ALREADY_SENDING}</p>
                  ) : !canPreview && (
                    <p className="text-sm text-muted-foreground">
                      Add {!subject.trim() && !body.trim() ? 'a subject and a message' : !subject.trim() ? 'a subject' : 'a message'} before sending.
                    </p>
                  )}
                </div>
              ) : !confirming ? (
                <div className="space-y-1.5">
                  <Button
                    type="button"
                    className={cn('w-full', GOLD)}
                    onClick={handlePreview}
                  >
                    Choose people
                  </Button>
                  <p className="text-[10px] text-muted-foreground">
                    Pick who gets it on the next step. Nothing is sent until you confirm.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-lca-gold/50 bg-lca-gold/8 p-4">
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    <Users className="size-4 text-gold-ink" />
                    {searchPicker ? (
                      // The names-only search sees no address, so cannot tell whether two members share a household's
                      // address or a typed address is a member's: no exact number is claimed, only who is picked, in
                      // words, and with typed addresses that nobody gets it twice.
                      <>This will email {whoWords(finalList.filter((r) => !isTypedRow(r)).length, finalList.filter(isTypedRow).length)}.{finalList.some(isTypedRow) ? ` ${TWICE_ONCE}` : ''}</>
                    ) : (
                      <>This will email <span className="font-bold">{finalList.length}</span> {finalList.length === 1 ? 'person' : 'people'}.</>
                    )}
                  </p>

                  {searchPicker ? (
                    <PeoplePicker
                      look="today"
                      picked={manuallyAdded}
                      setPicked={setManuallyAdded}
                      typed={extraEmails}
                      setTyped={setExtraEmails}
                      search={addSearch}
                      setSearch={setAddSearch}
                      typedAllowed
                    />
                  ) : (
                  <>

                  {/* ── Reviewable list ── */}
                  <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border bg-card">
                    {finalList.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                        Nobody yet. Search for a member or type an email address below.
                      </p>
                    ) : (
                      finalList.map((r) => {
                        const isTyped = r.id.startsWith('ext:')
                        const isManual = isTyped
                        return (
                          <div key={r.id} className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 last:border-0">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-foreground">
                                {r.full_name}
                                {isManual && (
                                  <span className="ml-1.5 rounded-full bg-lca-gold/15 px-1.5 py-0.5 text-[9px] font-medium text-gold-ink-badge">
                                    {isTyped ? 'No account' : 'Added'}
                                  </span>
                                )}
                              </p>
                              {!isTyped && <p className="truncate text-[11px] text-muted-foreground">{r.email}</p>}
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
                        value={addSearch}
                        onChange={(e) => setAddSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && typedAddresses.length > 0) { e.preventDefault(); void addExtra(addSearch) }
                        }}
                        onPaste={(e) => {
                          const text = e.clipboardData.getData('text')
                          if (/[\s,;]/.test(text.trim()) && EMAIL_ADDRESS.test(text.split(/[\s,;]+/)[0] ?? '')) {
                            e.preventDefault()
                            void addExtra(text)
                          }
                        }}
                        placeholder="Add a member by name, or type / paste email addresses…"
                      />
                    </div>
                    {typedAddresses.length > 0 && (
                      <button type="button" onClick={() => { void addExtra(addSearch) }}
                        className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left hover:bg-muted/50">
                        <span className="min-w-0 truncate text-xs">
                          Add <span className="font-medium">{typedAddresses.join(', ')}</span>
                          {typedAnswered && typedAddresses.every((e) => !typedKnown.known.has(e.trim().toLowerCase())) && (
                            <span className="text-muted-foreground"> (no account)</span>
                          )}
                        </span>
                        <UserPlus className="size-3.5 flex-shrink-0 text-gold-ink" />
                      </button>
                    )}
                    {addQuery.length >= 2 && typedAddresses.length === 0 && addFound.searched && (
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
                        <p className="mt-1.5 text-[11px] text-muted-foreground">{addFound.failed ? 'Failed to load members' : addFound.tooMany ? 'Type more of the name or email.' : <>No members match "{addSearch.trim()}".</>}</p>
                      )
                    )}
                  </div>

                  </>
                  )}

                  <div className="mt-4 flex gap-2">
                    <Button
                      type="button"
                      className={GOLD}
                      onClick={handleSend}
                      disabled={sending || adding || finalList.length === 0 || !canPreview}
                    >
                      <Send className="mr-1.5 size-3.5" /> {sending ? 'Sending…' : 'Confirm & send'}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={sending}>
                      Back to edit
                    </Button>
                  </div>
                  {!canPreview && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Add {!subject.trim() && !body.trim() ? 'a subject and a message' : !subject.trim() ? 'a subject' : 'a message'} before sending.
                    </p>
                  )}
                </div>
              )}
            </div>
            {/* The media manager's page has no history column: the newsletter's recent sends and its stop sit under its tab. */}
            {forMediaManager && canSend && (
              <section className="mt-6" aria-labelledby={`${helpId}-recent`}>
                <h3 id={`${helpId}-recent`} className="mb-3 text-base font-semibold text-ink">{RECENT_NEWSLETTERS}</h3>
                {newsletterSends}
              </section>
            )}
          </div>

          {/* ── History ── (none for a president marked noSecondFactor: nothing was read to show) */}
          {!forMediaManager && !noSecondFactor && (
          <div>
            <h2 className="mb-4 text-xl font-bold text-ink">Send history</h2>
            {FEATURES.groupEmailStop && mode === 'people' && (
              <div ref={stopLineRef} tabIndex={-1} role="status" className="mb-3 rounded-sm text-sm text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus">
                {campaignStopped && <p>{campaignStopped}</p>}
              </div>
            )}
            {mode === 'newsletter' ? (
              // The newsletter's own recent sends while its tab is open, in the history's rows, for everyone who may send
              // it; the status region says how the sending one stands, why it waits and what the stop did.
              newsletterSends
            ) : loadingHistory ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : campaigns.length === 0 ? (
              <div className="rounded-xl border border-dashed px-6 py-10 text-center">
                <p className="text-sm text-muted-foreground">No campaigns sent yet.</p>
              </div>
            ) : (
              <div className={`${ADMIN_SCROLL} space-y-3 pr-1`}>
                {campaigns.map((c) => (
                  <CampaignRow
                    key={c.id}
                    c={c}
                    extra={FEATURES.groupEmailStop && canSend && c.status === 'sending' && c.list_id === null ? (
                      // A Group email that is still going out can be stopped; a newsletter's send is stopped on its own tab.
                      <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={stoppingCampaign !== null} onClick={() => void handleStopCampaign(c)}>
                        Stop sending<span className="sr-only">: {c.subject}</span>
                      </Button>
                    ) : undefined}
                  />
                ))}
              </div>
            )}
          </div>
          )}
        </div>
        {/* The Not delivered list (decision 107), while mailTools is on, for everyone this page lets send. */}
        {FEATURES.mailTools && canSend && <NotDeliveredPanel />}
      </section>
    </div>
  )
}