// src/areas/admin/components/AuditLogPanel.tsx
import { useEffect, useMemo, useState } from 'react'
import { ShieldAlert, UserCog, CreditCard, Building2, Eye, EyeOff, Trophy, Globe, Trash2, Mail, UserPlus, UserMinus, DollarSign, Pencil, Download, FileText, RotateCcw, Clock, Newspaper, Megaphone } from 'lucide-react'
import { sendAtWords } from '@domain/mail/sendLater'
import { groupSendWords } from '@domain/mail/groupSendWords'
import { Button } from '@/components/ui/button'
import { adminGetAuditLog, type ApiAuditEntry } from '@/lib/api'
import { ROLE_LABELS } from '@/areas/admin/roles'
import { cn } from '@/lib/utils'
import { ADMIN_SCROLL, PHONE_FLOWS } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { clockWords, dayWords } from '@/areas/admin/newsletter/laterWords'
import { formatDate, formatTime } from '@/lib/format'; import { MAIL_ARCHIVE_FILTER, MAIL_ARCHIVE_META, mailArchiveWords } from '@/areas/admin/mailArchiveAudit'

const FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'All actions' },
  { value: 'role_change', label: 'Role changes' },
  { value: 'membership_override,membership_refunded', label: 'Membership overrides' },
  { value: 'club_change', label: 'Club changes' },
  { value: 'impersonation_start', label: 'Impersonation' },
  { value: 'tournament_create,tournament_publish,tournament_unpublish,tournament_delete,round_paired,round_delete,pairing_edit,tournament_complete,announcement_sent,director_assign,director_remove,registration_withdraw,registration_reinstate,waitlist_offer,tournament_submitted,tournament_approved,tournament_changes_asked', label: 'Events' },
  { value: 'payment_change', label: 'Payments' },
  { value: 'club_edit,officer_add,officer_remove', label: 'Club edits' },
  { value: 'seat_assign,seat_end,seat_regions,seat_reactivate', label: 'Board seats' },
  { value: 'members_export', label: 'Member exports' }, { value: 'money_export', label: 'Payment record downloads' },
  { value: 'document_add,document_edit,document_remove', label: 'Bylaws & minutes' },
  { value: 'group_email_sent,group_email_stopped,group_email_send_stopped,newsletter_removed', label: 'Group email' },
  // Sending the newsletter later (mailLater): a time given, changed or taken away, and a letter not sent at its time.
  ...(FEATURES.mailLater ? [{ value: 'newsletter_scheduled,newsletter_time_changed,newsletter_unscheduled,newsletter_held', label: 'Scheduled newsletters' }] : []),
  // A letter to chosen people sent later (mailLater): a time given, changed or stopped, and a letter not sent at its time.
  ...(FEATURES.mailLater ? [{ value: 'group_email_scheduled,group_email_time_changed,group_email_unscheduled,group_email_held', label: 'Scheduled group email' }] : []),
  // News posts and site banners (mailTools): each created, published or turned on, and deleted.
  ...(FEATURES.mailTools ? [{ value: 'post_create,post_publish,post_delete,banner_create,banner_publish,banner_delete', label: 'News posts and banners' }, { value: 'mail_address_cleared', label: 'Not delivered' }] : []), ...(FEATURES.mailArchive ? [MAIL_ARCHIVE_FILTER] : []),
  { value: 'meeting_details_set', label: 'Annual meeting' },
  ...(FEATURES.siteSettings ? [{ value: 'site_setting_set', label: 'Site settings' }] : []),
  { value: 'needs_attention_recipients_set', label: 'Needs attention email' },
  ...(FEATURES.gpSeries ? [{ value: 'series_list_set', label: 'Grand Prix series' }] : []),
  { value: 'ticket_delete', label: 'Deleted tickets' },
]

/** A scheduled newsletter's time in a row's detail, in words: "Monday, December 7, 2026 at 9:00 AM", or null. */
function laterWhen(parsed: Record<string, unknown>): string | null {
  const on = typeof parsed.day === 'string' ? dayWords(parsed.day) : null
  const at = typeof parsed.time === 'string' ? clockWords(parsed.time) : null
  return on && at ? `${on} at ${at}` : null
}

const ACTION_META: Record<
  string,
  { label: string; icon: typeof UserCog; className: string }
> = {
  role_change: {
    label: 'Role change',
    icon: UserCog,
    // Role changes are the entries worth spotting from across the room.
    className: 'bg-bad-100 text-bad-800',
  },
  membership_override: {
    label: 'Membership override',
    icon: CreditCard,
    className: 'bg-lca-gold/20 text-gold-ink-badge',
  },
  uscf_name_fine: { label: 'US Chess name marked fine', icon: UserCog, className: 'bg-muted text-muted-foreground' },
  membership_refunded: { label: 'Membership refunded', icon: CreditCard, className: 'bg-info-100 text-info-800' },
  club_change: {
    label: 'Club change',
    icon: Building2,
    className: 'bg-info-100 text-info-800',
  },
  impersonation_start: {
    label: 'Started impersonating',
    icon: Eye,
    className: 'bg-info-purple-100 text-info-purple-800',
  },
  impersonation_end: {
    label: 'Stopped impersonating',
    icon: EyeOff,
    className: 'bg-muted text-muted-foreground',
  },
  ticket_delete: { label: 'Deleted ticket', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  tournament_create: { label: 'Created event', icon: Trophy, className: 'bg-ok-100 text-ok' },
  tournament_publish: { label: 'Made event public', icon: Globe, className: 'bg-ok-100 text-ok' },
  tournament_unpublish: { label: 'Hid event', icon: EyeOff, className: 'bg-muted text-muted-foreground' },
  tournament_delete: { label: 'Deleted event', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  round_delete: { label: 'Deleted round', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  round_paired: { label: 'Paired round', icon: Trophy, className: 'bg-ok-100 text-ok' },
  pairing_edit: { label: 'Changed a pairing', icon: Pencil, className: 'bg-lca-gold/20 text-gold-ink-badge' },
  tournament_complete: { label: 'Finished event', icon: Trophy, className: 'bg-ok-100 text-ok' },
  announcement_sent: { label: 'Emailed entrants', icon: Mail, className: 'bg-info-100 text-info-800' },
  registration_open_emailed: { label: 'Emailed registration open', icon: Mail, className: 'bg-info-100 text-info-800' },
  director_assign: { label: 'Added director', icon: UserPlus, className: 'bg-info-100 text-info-800' },
  director_remove: { label: 'Removed director', icon: UserMinus, className: 'bg-muted text-muted-foreground' },
  registration_withdraw: { label: 'Withdrew player', icon: UserMinus, className: 'bg-lca-gold/20 text-gold-ink-badge' },
  registration_reinstate: { label: 'Reinstated player', icon: UserPlus, className: 'bg-lca-gold/20 text-gold-ink-badge' },
  waitlist_offer: { label: 'Offered waitlist spot', icon: UserPlus, className: 'bg-ok-100 text-ok' },
  payment_change: { label: 'Payment status', icon: DollarSign, className: 'bg-lca-gold/20 text-gold-ink-badge' },
  club_edit: { label: 'Edited club', icon: Pencil, className: 'bg-info-100 text-info-800' },
  officer_add: { label: 'Added officer', icon: UserPlus, className: 'bg-info-100 text-info-800' },
  officer_remove: { label: 'Removed officer', icon: UserMinus, className: 'bg-muted text-muted-foreground' },
  group_email_sent: { label: 'Sent group email', icon: Mail, className: 'bg-info-100 text-info-800' },
  group_email_stopped: { label: 'Stopped a newsletter', icon: Mail, className: 'bg-muted text-muted-foreground' },
  group_email_send_stopped: { label: 'Stopped a group email', icon: Mail, className: 'bg-muted text-muted-foreground' },
  club_monthly_check_sent: { label: 'Sent the monthly check', icon: Mail, className: 'bg-info-100 text-info-800' },
  tournament_submitted: { label: 'Sent event for LCA review', icon: Mail, className: 'bg-info-100 text-info-800' },
  tournament_approved: { label: 'Approved and published event', icon: Globe, className: 'bg-ok-100 text-ok' },
  tournament_changes_asked: { label: 'Asked for changes to event', icon: Pencil, className: 'bg-info-100 text-info-800' },
  seat_assign: { label: 'Board seat filled', icon: UserPlus, className: 'bg-info-100 text-info-800' },
  members_export: { label: 'Exported members', icon: Download, className: 'bg-lca-gold/20 text-gold-ink-badge' }, money_export: { label: 'Downloaded payment records', icon: Download, className: 'bg-info-100 text-info-800' },
  seat_end: { label: 'Board seat ended', icon: UserMinus, className: 'bg-muted text-muted-foreground' },
  seat_regions: { label: 'Seat regions changed', icon: Building2, className: 'bg-info-100 text-info-800' },
  seat_reactivate: { label: 'Board seat brought back', icon: RotateCcw, className: 'bg-muted text-muted-foreground' },
  ticket_reply: { label: 'Answered ticket', icon: Mail, className: 'bg-muted text-muted-foreground' },
  document_add: { label: 'Added document', icon: FileText, className: 'bg-ok-100 text-ok' },
  document_edit: { label: 'Edited document', icon: Pencil, className: 'bg-info-100 text-info-800' },
  document_remove: { label: 'Removed document', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  newsletter_scheduled: { label: 'Scheduled the newsletter', icon: Clock, className: 'bg-info-100 text-info-800' },
  newsletter_time_changed: { label: "Changed the newsletter's time", icon: Clock, className: 'bg-info-100 text-info-800' },
  newsletter_unscheduled: { label: 'Chose not to send the newsletter', icon: Clock, className: 'bg-muted text-muted-foreground' },
  newsletter_held: { label: 'Newsletter not sent', icon: Clock, className: 'bg-bad-100 text-bad-800' },
  newsletter_removed: { label: 'Removed a past newsletter', icon: Trash2, className: 'bg-muted text-muted-foreground' },
  group_email_scheduled: { label: 'Scheduled a group email', icon: Clock, className: 'bg-info-100 text-info-800' },
  group_email_time_changed: { label: "Changed a group email's time", icon: Clock, className: 'bg-info-100 text-info-800' },
  group_email_unscheduled: { label: 'Stopped a scheduled group email', icon: Clock, className: 'bg-muted text-muted-foreground' },
  group_email_held: { label: 'Group email not sent', icon: Clock, className: 'bg-bad-100 text-bad-800' },
  post_create: { label: 'Created a news post', icon: Newspaper, className: 'bg-info-100 text-info-800' },
  post_publish: { label: 'Published a news post', icon: Globe, className: 'bg-ok-100 text-ok' },
  post_delete: { label: 'Deleted a news post', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  banner_create: { label: 'Created a site banner', icon: Megaphone, className: 'bg-info-100 text-info-800' },
  banner_publish: { label: 'Turned on a site banner', icon: Globe, className: 'bg-ok-100 text-ok' },
  banner_delete: { label: 'Deleted a site banner', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  news_promote: { label: 'Gave a Facebook post its own page', icon: Newspaper, className: 'bg-ok-100 text-ok' },
  news_hide: { label: 'Hid a Facebook post from the site', icon: Trash2, className: 'bg-muted text-muted-foreground' },
  news_unhide: { label: 'Put a Facebook post back on the site', icon: RotateCcw, className: 'bg-info-100 text-info-800' },
  meeting_details_set: { label: 'Saved the annual meeting details', icon: Pencil, className: 'bg-info-100 text-info-800' },
  series_list_set: { label: 'Saved the Grand Prix series list', icon: Pencil, className: 'bg-info-100 text-info-800' },
  mail_address_cleared: { label: 'Cleared a not delivered address', icon: RotateCcw, className: 'bg-info-100 text-info-800' },
}

function roleLabel(role: unknown): string {
  if (typeof role !== 'string') return 'none'
  return ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role
}

/** Renders the `detail` JSON as something readable per action type. */
function describeDetail(entry: ApiAuditEntry): string | null {
  if (!entry.detail) return null

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(entry.detail) as Record<string, unknown>
  } catch {
    return entry.detail
  }

  switch (entry.action) {
    case 'role_change':
      return `${roleLabel(parsed.from)} → ${roleLabel(parsed.to)}`
    case 'club_change':
      return `${parsed.from ?? 'no club'} → ${parsed.to ?? 'no club'}`
    case 'membership_refunded':
    case 'membership_override': {
      const from = parsed.from as { status?: string; expiry?: string } | undefined
      const to = parsed.to as { status?: string; expiry?: string } | undefined
      return `${from?.status ?? 'none'} (${from?.expiry ? formatDate(from.expiry, { year: true, long: true }) : 'no expiry'}) → ${
        to?.status ?? 'none'
      } (${to?.expiry ? formatDate(to.expiry, { year: true, long: true }) : 'no expiry'})`
    }
    case 'payment_change':
      return `${parsed.from ?? 'none'} → ${parsed.to ?? 'none'}`
    case 'director_assign':
    case 'director_remove':
      return typeof parsed.tournament === 'string' ? parsed.tournament : null
    case 'round_paired':
      return `Round ${parsed.round}${parsed.section ? `, ${parsed.section}` : ''} (${parsed.boards ?? 0} boards)`
    case 'round_delete':
      return `Round ${parsed.round}${parsed.section ? `, ${parsed.section}` : ''} (${parsed.games ?? 0} games)`
    case 'announcement_sent':
      return `"${parsed.subject ?? ''}": ${groupSendWords(sendCounts(parsed), 'minutes', 'past')}`
    case 'registration_open_emailed':
      return groupSendWords(sendCounts(parsed), 'morning', 'past')
    case 'meeting_details_set': {
      const names: Record<string, string> = { title: 'page title', intro: 'intro line', startsAt: 'start', lengthMinutes: 'length', agenda: 'agenda note', joinUrl: 'join link', meetingId: 'meeting ID', passcode: 'passcode', dialIn: 'dial-in number', bannerLeadHours: 'banner lead time', banner: 'banner' }
      return Array.isArray(parsed.changed) ? `Changed ${parsed.changed.map((f) => names[String(f)] ?? String(f)).join(', ')}` : null
    }
    case 'needs_attention_recipients_set': {
      const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
      const added = list(parsed.added)
      const removed = list(parsed.removed)
      const parts = [added.length > 0 ? `Added ${added.join(', ')}` : null, removed.length > 0 ? `Removed ${removed.join(', ')}` : null].filter(Boolean)
      return parts.length > 0 ? parts.join('. ') : null
    }
    case 'site_setting_set':
      return typeof parsed.from === 'string' && typeof parsed.to === 'string'
        ? `${parsed.from} to ${parsed.to}${typeof parsed.reason === 'string' && parsed.reason ? `: ${parsed.reason}` : ''}`
        : null
    case 'series_list_set':
      return typeof parsed.series === 'number' ? `${parsed.series} series, ${Number(parsed.events ?? 0)} events` : null
    case 'club_edit':
      return Array.isArray(parsed.fields) ? `Changed ${parsed.fields.join(', ').replace(/_/g, ' ')}` : null
    case 'seat_assign':
    case 'seat_end':
    case 'seat_reactivate':
      return typeof parsed.seat === 'string' ? parsed.seat : null
    case 'officer_add':
    case 'officer_remove':
      return typeof parsed.title === 'string' ? parsed.title : null
    case 'group_email_sent':
      return `${parsed.recipients ?? 0} recipients`
    case 'group_email_send_stopped':
      return `${parsed.sent ?? 0} sent before the stop, ${parsed.stopped ?? 0} not sent`
    case 'club_monthly_check_sent':
      return `${parsed.sent ?? 0} sent, ${parsed.notSent ?? 0} not sent, ${parsed.notReached ?? 0} not reached`
    case 'ticket_delete':
      return typeof parsed.from === 'string' ? `From ${parsed.from}` : null
    case 'seat_regions': {
      const list = (v: unknown) => (Array.isArray(v) && v.length ? v.join(', ') : 'no regions')
      return `${list(parsed.from)} → ${list(parsed.to)}`
    }
    case 'document_add':
    case 'document_edit':
    case 'document_remove':
      return typeof parsed.category === 'string' ? parsed.category : null
    case 'newsletter_scheduled':
    case 'group_email_scheduled': {
      const when = laterWhen(parsed)
      return when ? `For ${when}` : null
    }
    case 'newsletter_time_changed':
    case 'group_email_time_changed': {
      const when = laterWhen(parsed)
      const was = typeof parsed.from === 'string' ? sendAtWords(parsed.from)?.when : undefined
      if (!when) return null
      return was ? `From ${was} to ${when}` : `To ${when}`
    }
    case 'newsletter_unscheduled':
    case 'group_email_unscheduled': {
      const when = laterWhen(parsed) ?? sendAtWhen(parsed)
      return when ? `Was set for ${when}` : null
    }
    case 'newsletter_held':
    case 'group_email_held':
      return typeof parsed.reason === 'string' ? parsed.reason : null
    case 'newsletter_removed':
      return parsed.removed === 'deleted' ? 'A letter never sent, deleted' : 'Taken off the list of last newsletters; the send is kept'
    case 'mail_address_cleared':
      return parsed.reason === 'bounce' ? 'Had bounced' : parsed.reason === 'admin' ? 'Had been stopped by an LCA admin' : null
    default:
      if (entry.action === 'names_split') return splitWords(parsed)
      return entry.action === 'members_import' ? importWords(parsed) : mailArchiveWords(entry.action, parsed)
  }
}

export function AuditLogPanel() {
  const [entries, setEntries] = useState<ApiAuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      try {
        const rows = await adminGetAuditLog({
          action: filter || undefined,
          limit: 200,
        })
        if (cancelled) return
        setEntries(rows)
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load audit log')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [filter])

  // A start with no matching end means the admin closed the tab rather than
  // clicking "stop impersonating". Worth surfacing, but as "unknown", not as
  // "still active": nothing here can actually know that.
  const unclosedImpersonations = useMemo(() => {
    const open = new Map<string, number>() // starts with no end yet, admin by admin and member by member
    for (const e of [...entries].reverse()) { // oldest first, so an end closes a start that came before it
      if (e.action !== 'impersonation_start' && e.action !== 'impersonation_end') continue
      const key = `${e.actor_id ?? e.actor_email} ${e.target_member_id}`
      const count = (open.get(key) ?? 0) + (e.action === 'impersonation_start' ? 1 : -1)
      open.set(key, Math.max(count, 0))
    }
    return [...open.values()].reduce((sum, n) => sum + n, 0)
  }, [entries])

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <ShieldAlert className="size-5 text-gold-ink" />
        <h3 className="text-base font-bold text-ink">Newest changes</h3>
      </div>
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
        Admin actions plus what club reps and directors change (events, payments,
        club pages), newest first. Role changes matter most here: that is how an
        account gains admin access, so an entry you don't recognize is worth
        asking about.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {[...FILTERS, ...IMPORT_FILTERS, ...EMAIL_FILTERS].map((f) => (
          <Button
            key={f.value}
            type="button"
            size="sm"
            variant={filter === f.value ? 'default' : 'outline'}
            className={cn(filter === f.value && 'bg-lca-gold text-brand-navy hover:bg-lca-gold/90')}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {unclosedImpersonations > 0 && filter === '' && (
        <p className="mb-4 rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-xs text-ink">
          {unclosedImpersonations} impersonation
          {unclosedImpersonations === 1 ? '' : 's'} with no recorded end. Usually
          means the tab was closed rather than exited: the end time is unknown,
          not necessarily still running.
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">
            No admin actions recorded yet.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Logging began when this feature shipped, so earlier actions are not
            here.
          </p>
        </div>
      ) : (
        <div className={`${ADMIN_SCROLL} ${PHONE_FLOWS} rounded-xl border bg-card`}>
          {entries.map((entry) => {
            const meta = actionMeta(entry.action) ?? {
              label: entry.action,
              icon: ShieldAlert,
              className: 'bg-muted text-muted-foreground',
            }
            const Icon = meta.icon
            const detail = describeDetail(entry) ?? memberDetail(entry) ?? emailDetail(entry) ?? requestDetail(entry)

            return (
              <div
                key={entry.id}
                className="flex flex-col gap-1 border-b border-border px-4 py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                        meta.className,
                      )}
                    >
                      <Icon className="size-3" /> {meta.label}
                    </span>
                    <span className="truncate text-sm text-ink">
                      {entry.target_label ?? 'No name recorded'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    by <span className="font-medium">{entry.actor_email ?? entry.actor_label ?? 'a deleted member'}</span>
                    {detail && <> · {detail}</>}
                  </p>
                </div>
                <span className="flex-shrink-0 text-xs text-muted-foreground">
                  {`${formatDate(entry.created_at, { stored: 'utc', year: true, long: true })}, ${formatTime(entry.created_at, { stored: 'utc' })}`}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * Each action's label, icon and tint. With the club pages on (newClubs and
 * newLook together, as clubPagesOn in src/areas/clubs/switches.ts reads them,
 * which this area may not import), a club's officers are the people who run
 * it (decision 19), so their two rows are named so; with them off the labels
 * are today's.
 */
function actionMeta(action: string): (typeof ACTION_META)[string] | undefined {
  const meta = ACTION_META[action] ?? MEMBER_ACTION_META[action] ?? OWN_PHOTO_META[action] ?? IMPORT_META[action] ?? EMAIL_META[action] ?? REQUEST_META[action] ?? ADMIN_HOME_META[action] ?? MAIL_ARCHIVE_META[action]
  if (!meta || !(FEATURES.newClubs && FEATURES.newLook)) return meta
  if (action === 'officer_add') return { ...meta, label: 'Added a person who runs a club' }
  if (action === 'officer_remove') return { ...meta, label: 'Removed a person who runs a club' }
  return meta
}

/**
 * The admin's member delete and "Turn off their account instead" (decision
 * 95), kept apart from ACTION_META so the rows above keep their lines.
 */
const MEMBER_ACTION_META: typeof ACTION_META = {
  member_delete: { label: 'Deleted member', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  member_turn_off: { label: 'Turned off account', icon: UserMinus, className: 'bg-muted text-muted-foreground' },
  member_signin_left: { label: 'Sign-in not removed', icon: ShieldAlert, className: 'bg-bad-100 text-bad-800' },
  email_change: { label: 'Changed a sign-in email', icon: Pencil, className: 'bg-info-100 text-info-800' },
}

/** The detail of an email change, the two addresses, or of a member delete or turn off: the role they had; of a sign-in left, the step and the sign-in's id. */
function memberDetail(entry: ApiAuditEntry): string | null {
  if (entry.action === 'email_change') return signInDetail(entry.detail)
  if (entry.action !== 'member_delete' && entry.action !== 'member_turn_off' && entry.action !== 'member_signin_left') return null
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(entry.detail ?? '{}') as Record<string, unknown>
  } catch {
    return null
  }
  if (entry.action === 'member_signin_left') {
    const step = parsed.after === 'turn_off' ? 'After turning off the account' : 'After the delete'
    return `${step}. Remove sign-in ${String(parsed.member_id ?? '')} by hand`
  }
  // A turn off leaves the role Member, so both read the role they had.
  return `Was ${roleLabel(parsed.role)}`
}

/** "old → new", marked when only part of the change was made. */
function signInDetail(detail: string | null): string | null {
  try {
    const { from, to, incomplete } = JSON.parse(detail ?? '') as { from: string; to: string; incomplete?: boolean }
    return `${from} → ${to}${incomplete ? ' (not finished)' : ''}`
  } catch {
    return detail
  }
}

/**
 * A seat holder putting up or removing their own photo for the Board page
 * (decision 19), read by actionMeta after ACTION_META. The four bio rows sit
 * here too: an LCA admin's, and a holder's own.
 */
const OWN_PHOTO_META: typeof ACTION_META = {
  board_photo_self_added: { label: 'Put up own Board page photo', icon: UserCog, className: 'bg-info-100 text-info-800' },
  board_photo_self_removed: { label: 'Removed own Board page photo', icon: UserCog, className: 'bg-muted text-muted-foreground' },
  board_bio_set: { label: 'Wrote a Board page bio', icon: UserCog, className: 'bg-info-100 text-info-800' },
  board_bio_removed: { label: 'Took down a Board page bio', icon: UserCog, className: 'bg-muted text-muted-foreground' },
  board_bio_self_set: { label: 'Wrote own Board page bio', icon: UserCog, className: 'bg-info-100 text-info-800' },
  board_bio_self_removed: { label: 'Took down own Board page bio', icon: UserCog, className: 'bg-muted text-muted-foreground' },
}

/**
 * A run of Admin's "Add past members" (decision 103, memberImport), read by actionMeta after OWN_PHOTO_META: one line
 * per run, with its counts. Its filter is offered only with the switch on, after the others.
 */
const IMPORT_META: typeof ACTION_META = {
  members_import: { label: 'Added past members', icon: UserPlus, className: 'bg-info-100 text-info-800' },
  // A run of the split step of "Names to check" (nameParts): one line per run, with its counts and no name.
  names_split: { label: 'Split member names', icon: UserCog, className: 'bg-info-100 text-info-800' },
}

/**
 * An email set off by a person's action that finally did not go (functions/utils/mail/kept.ts), read by actionMeta
 * last. The site sent it, so the row names "the site" as who acted.
 */
const EMAIL_META: typeof ACTION_META = {
  email_not_sent: { label: 'Email not sent', icon: Mail, className: 'bg-bad-100 text-bad-800' },
}

/** Its filter, offered after the others. */
const EMAIL_FILTERS: { value: string; label: string }[] = [{ value: 'email_not_sent', label: 'Emails not sent' }]

/** Its detail: the words written with the row, which name the kind of email, why it did not go and a hidden address. */
function emailDetail(entry: ApiAuditEntry): string | null {
  if (entry.action !== 'email_not_sent') return null
  try {
    const words = (JSON.parse(entry.detail ?? '{}') as Record<string, unknown>).words
    return typeof words === 'string' ? words : null
  } catch {
    return null
  }
}

/** A request to announce an event that one of LCA's senders declined (S3 of the letter page plan), kept apart so the rows above keep their lines. */
const REQUEST_META: typeof ACTION_META = {
  announce_request_declined: { label: 'Declined an announcement request', icon: Mail, className: 'bg-muted text-muted-foreground' },
}

/** A declined request's reason, and whether the person who asked was emailed. */
function requestDetail(entry: ApiAuditEntry): string | null {
  if (entry.action !== 'announce_request_declined') return null
  try {
    const parsed = JSON.parse(entry.detail ?? '{}') as Record<string, unknown>
    const reason = typeof parsed.reason === 'string' ? parsed.reason : null
    const told = parsed.emailed === true ? 'The person who asked was emailed.' : 'The person who asked was not emailed.'
    return reason === null ? told : `${reason} ${told}`
  } catch {
    return null
  }
}

const IMPORT_FILTERS: { value: string; label: string }[] = [
  ...(FEATURES.memberImport ? [{ value: 'members_import', label: 'Added past members' }] : []),
  ...(FEATURES.nameParts ? [{ value: 'names_split', label: 'Split member names' }] : []),
]

/** A run of the split step in words, from its counts: "300 split for sure, 40 to check". */
function splitWords(parsed: Record<string, unknown>): string {
  const n = (key: string) => (typeof parsed[key] === 'number' ? (parsed[key] as number) : 0)
  return `${n('sure').toLocaleString('en-US')} split for sure, ${n('toCheck').toLocaleString('en-US')} to check`
}

/** A run of "Add past members" in words, from its counts: "Added 540, already had an account 200, not an address 20". */
function importWords(parsed: Record<string, unknown>): string {
  const n = (key: string) => (typeof parsed[key] === 'number' ? (parsed[key] as number) : 0)
  const parts = [`Added ${n('added')}`, `already had an account ${n('already')}`]
  if (n('signInOnly') > 0) parts.push(`has a sign-in but no account ${n('signInOnly')}`)
  if (n('doNotSend') > 0) parts.push(`on the do-not-send list ${n('doNotSend')}`)
  if (n('notAddress') > 0) parts.push(`not an address ${n('notAddress')}`)
  if (n('failed') > 0) parts.push(`could not be added ${n('failed')}`)
  return parts.join(', ')
}

/**
 * An activity log line's action in the words this page gives it, for the member delete's window (decision 95), so the
 * two never read differently: the labels stay here, where the activity page reads them. A key with no label reads as
 * its own words, "tournament_create" as "Tournament create".
 */
export function AuditActionLabel({ action }: { action: string }) {
  const label = actionMeta(action)?.label
  if (label) return <>{label}</>
  const words = action.replace(/_/g, ' ').trim()
  return <>{words ? words[0].toUpperCase() + words.slice(1) : action}</>
}

/** A group send's counts from its activity row; an older row has no left, which reads as none. */
function sendCounts(parsed: Record<string, unknown>): { sent: number; failed: number; left: number } {
  const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0)
  return { sent: n(parsed.sent), failed: n(parsed.failed), left: n(parsed.left) }
}

/** A stopped group email's time, which its row keeps in UTC alone (send_at's form), in words: "Tuesday, December 15, 2026 at 7:00 PM", or null. */
function sendAtWhen(parsed: Record<string, unknown>): string | null {
  return typeof parsed.sendAt === 'string' ? (sendAtWords(parsed.sendAt)?.when ?? null) : null
}

/**
 * The admin home's one audit row (WS08, adminHome): an LCA admin marked a failed or partial automation run seen. Read
 * by actionMeta last, and kept at the end of the file so the rows above keep their lines.
 */
const ADMIN_HOME_META: typeof ACTION_META = {
  automation_seen: { label: 'Marked an automation run seen', icon: Clock, className: 'bg-muted text-muted-foreground' },
  result_reported: { label: 'Reported a game result', icon: Clock, className: 'bg-muted text-muted-foreground' },
  result_confirmed: { label: 'Confirmed a game result', icon: Clock, className: 'bg-muted text-muted-foreground' },
  manual_event_add: { label: 'Added an external tournament', icon: Clock, className: 'bg-muted text-muted-foreground' },
  manual_event_edit: { label: 'Changed an external tournament', icon: Clock, className: 'bg-muted text-muted-foreground' },
  manual_event_approve: { label: 'Approved an external tournament', icon: Clock, className: 'bg-muted text-muted-foreground' },
  member_invite_resend: { label: 'Sent a member a new sign-in link', icon: Clock, className: 'bg-muted text-muted-foreground' },
  manual_event_remove: { label: 'Removed an external tournament', icon: Clock, className: 'bg-muted text-muted-foreground' },
  event_merge_split: { label: 'Marked two events as not the same', icon: Clock, className: 'bg-muted text-muted-foreground' },
  event_merge_restore: { label: 'Undid a not-the-same answer', icon: Clock, className: 'bg-muted text-muted-foreground' },
  member_invite: { label: 'Invited a member', icon: Clock, className: 'bg-muted text-muted-foreground' },
  club_create: { label: 'Created a club', icon: Clock, className: 'bg-muted text-muted-foreground' },
}
