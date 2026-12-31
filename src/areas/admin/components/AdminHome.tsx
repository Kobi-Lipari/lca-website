// src/areas/admin/components/AdminHome.tsx
//
// The admin home (WS08, Work-J): the weekday date (the page draws the title, "Admin home"), the common jobs as a grid of
// buttons with icons, two to a row on a phone, ending with "How do I…?", which opens the guide (W26), the Needs
// attention card with the five rows that rank first and Open the queue, and beside it the health of the automations and
// the latest audit lines with Open the audit log. At 1024 the columns stack with the queue first. Empty: "The queue is empty."
// With adminFrame on, the common jobs are buttons (New tournament in gold), and the queue is a table across the page
// with the two other cards under it.
import { useEffect, useState } from 'react'
import { CircleHelp, Download, LogIn, Mail, Megaphone, Trophy, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

import { adminGetAuditLog, type ApiAuditEntry } from '@/areas/admin/api'
import { AutomationHealth } from '@/areas/admin/components/AutomationHealth'
import { QueueTable } from '@/areas/admin/components/NeedsAttentionQueue'
import { Button } from '@/components/ui/button'
import { FEATURES } from '@/lib/features'
import { waitingIsAmber, waitingWords } from '@/areas/admin/queueWords'
import type { AdminQueueState } from '@/areas/admin/useAdminQueue'
import { formatDate, formatTime } from '@domain/format'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'
import { cn } from '@/lib/utils'

const SHORTCUTS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/admin/tournaments', label: 'New tournament', icon: Trophy },
  { to: '/admin/announcements', label: 'Post a site banner', icon: Megaphone },
  { to: '/admin/email', label: 'Email a group', icon: Mail },
  { to: '/admin/members', label: 'Log in as a member', icon: LogIn },
  { to: '/admin/members', label: 'Export members', icon: Download },
]

/** The sixth button, for everyone, a view-only role included. */
const GUIDE_BUTTON = { to: '/admin/guide', label: 'How do I…?', icon: CircleHelp }

const BUTTON = 'flex min-h-14 items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-sm font-medium text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus'

const LINK = 'inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus'

/** What each audit action says after the name of who did it. */
const DID: Record<string, string> = {
  role_change: 'changed a role', membership_override: 'changed a membership', membership_refunded: 'took back a refunded membership', club_change: 'changed a member\u2019s club',
  name_change: 'changed a name', email_change: 'changed a sign-in email', member_invite: 'invited a member',
  member_invite_resend: 'sent a member a new sign-in link', member_delete: 'deleted a member', member_turn_off: 'turned off an account',
  member_signin_left: 'could not remove a sign-in', members_export: 'exported members', money_export: 'downloaded payment records', members_import: 'added past members',
  names_split: 'split member names', uscf_name_fine: 'marked a US Chess name as fine', member_card_checkin: 'checked in a member by card',
  impersonation_start: 'started viewing the site as a member', impersonation_end: 'stopped viewing the site as a member',
  seat_assign: 'filled a board seat', seat_end: 'ended a board term', seat_regions: 'changed the regions of a seat', seat_reactivate: 'brought back a board seat',
  ticket_reply: 'answered a help request', ticket_delete: 'deleted a help request',
  document_add: 'added a document', document_edit: 'edited a document', document_remove: 'removed a document',
  tournament_create: 'created an event', tournament_publish: 'made an event public', tournament_unpublish: 'hid an event',
  tournament_delete: 'deleted an event', tournament_complete: 'finished an event', tournament_submitted: 'sent an event for review',
  tournament_approved: 'approved an event', tournament_changes_asked: 'asked for changes to an event',
  event_cancelled: 'canceled an event', event_restored: 'restored an event',
  round_paired: 'paired a round', round_publish: 'published a round', round_delete: 'deleted a round', pairing_edit: 'changed a pairing',
  result_reported: 'reported a game result', result_confirmed: 'confirmed a game result', scanned_game_unlinked: 'unlinked a scanned game',
  director_assign: 'added a director', director_remove: 'removed a director',
  registration_withdraw: 'withdrew a player', registration_reinstate: 'reinstated a player', waitlist_offer: 'offered a waitlist spot',
  payment_change: 'changed a payment status', announcement_sent: 'emailed entrants', registration_open_emailed: 'emailed that registration is open',
  club_create: 'created a club', club_edit: 'edited a club', club_rep_named: 'named a club representative',
  club_rep_request_declined: 'declined a request to run a club', club_request_handled: 'handled a club request',
  club_suggestion_resolved: 'handled a suggested club', club_monthly_check_sent: 'sent the monthly club check',
  club_report_clock_sent: 'sent a club report reminder', officer_add: 'added a person who runs a club', officer_remove: 'removed a person who runs a club',
  group_email_sent: 'sent a group email', group_email_stopped: 'stopped a newsletter', group_email_send_stopped: 'stopped a group email',
  group_email_scheduled: 'scheduled a group email', group_email_time_changed: 'changed the time of a group email',
  group_email_unscheduled: 'unscheduled a group email', group_email_held: 'held back a group email',
  newsletter_scheduled: 'scheduled the newsletter', newsletter_time_changed: 'changed the time of the newsletter',
  newsletter_unscheduled: 'chose not to send the newsletter', newsletter_held: 'held back the newsletter', newsletter_removed: 'removed a past newsletter',
  email_not_sent: 'could not send an email', announce_request_declined: 'declined an announcement request',
  mail_address_cleared: 'allowed email to an address again', meeting_details_set: 'changed the annual meeting details',
  site_setting_set: 'changed a site setting', needs_attention_recipients_set: 'changed who gets the Needs attention email',
  automation_seen: 'marked a scheduled job as seen', run_job: 'ran a scheduled job', series_list_set: 'changed a series list',
  manual_event_add: 'added an external tournament', manual_event_edit: 'changed an external tournament',
  manual_event_approve: 'approved an external tournament', manual_event_remove: 'removed an external tournament',
  event_merge_split: 'marked two events as not the same', event_merge_restore: 'put two events back together',
  post_create: 'started a News post', post_publish: 'published a News post', post_delete: 'deleted a News post',
  banner_create: 'created a site banner', banner_publish: 'turned on a site banner', banner_delete: 'deleted a site banner',
  news_promote: 'promoted a news story',
}

/** One audit row as a sentence, naming no address of the person it is about. */
function changeSentence(e: ApiAuditEntry): string {
  const name = e.actor_name === PAST_MEMBER_NAME ? null : e.actor_name
  const who = e.actor_label || name || e.actor_email || 'Someone'
  const did = DID[e.action] ?? `made a change: ${e.action.replace(/_/g, ' ')}`
  const what = e.target_label?.replace(/\s*<[^>]*>/g, '').trim()
  // An address stays as it is written.
  const said = who.includes('@') ? who : `${who.charAt(0).toUpperCase()}${who.slice(1)}`
  return `${said} ${did}${what ? `: ${what}` : ''}.`
}

interface Props {
  state: AdminQueueState
  canMark: boolean
  /** The shortcuts a view-only role cannot use are left out. */
  viewOnly: boolean
  /** The latest audit lines, given by a page that draws the home from fixed data; otherwise they are read. */
  audit?: ApiAuditEntry[]
}

export function AdminHome({ state, canMark, viewOnly, audit: given }: Props) {
  const { queue, automations, error, reload } = state
  const [read, setRead] = useState<ApiAuditEntry[] | null>(null)
  useEffect(() => {
    if (given) return
    adminGetAuditLog({ limit: 4 }).then(setRead).catch(() => setRead([]))
  }, [given])
  const audit = given ?? read

  const top = (queue?.items ?? []).slice(0, 5)
  const today = formatDate(new Date(), { long: true })
  const framed = FEATURES.adminFrame
  const jobs = [...(viewOnly ? [] : SHORTCUTS), GUIDE_BUTTON]

  return (
    <div>
      <p className="text-sm text-ink-muted">{today}</p>

      {framed ? (
        <ul aria-label="Common jobs" className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {jobs.map((s) => (
            <li key={s.label} className="flex">
              <Button asChild variant={s.label === 'New tournament' ? 'commit' : 'outline'} className="h-auto min-h-11 w-full gap-2 px-4 py-2 text-center whitespace-normal shadow-sm">
                <Link to={s.to}>
                  <s.icon className="size-4" aria-hidden="true" />
                  <span>{s.label}</span>
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <ul aria-label="Common jobs" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {jobs.map((s) => (
            <li key={s.label}>
              <Link to={s.to} className={BUTTON}>
                <s.icon className="size-5 shrink-0 text-ink" aria-hidden="true" />
                <span>{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className={cn('mt-6 grid grid-cols-[minmax(0,1fr)] gap-6', !framed && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}>
        <section aria-labelledby="home-queue-heading" className="rounded-lg border bg-card p-4">
          <h2 id="home-queue-heading" className="text-base font-bold text-ink">Needs attention{queue ? ` · ${queue.total}` : ''}</h2>
          {error && <p role="alert" className="mt-2 text-sm text-bad-800">{error}</p>}
          {!queue && !error && <p className="mt-2 text-sm text-ink-muted">Loading…</p>}
          {queue && top.length === 0 && <p className="mt-2 text-sm text-ink">The queue is empty.</p>}
          {framed && top.length > 0 && <QueueTable items={top} label="Most urgent rows" />}
          {!framed && top.length > 0 && (
            <ul className="mt-3 divide-y divide-hairline">
              {top.map((i) => (
                <li key={`${i.kind}:${i.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{i.title}</p>
                    <p className="text-sm text-ink-muted">
                      {i.source} · <span className={cn(waitingIsAmber(i.since) && 'font-medium text-warn-800')}>{waitingWords(i.since)}</span>
                    </p>
                  </div>
                  <Link to={i.href} className={LINK}>Open<span className="sr-only"> {i.title}</span></Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3"><Link to="/admin/needs-attention" className={LINK}>Open the queue{queue ? ` (${queue.total})` : ''}</Link></p>
        </section>

        <div className={framed ? 'grid items-start gap-6 xl:grid-cols-2' : 'space-y-6'}>
          <AutomationHealth data={automations} error={error} compact canMark={canMark} onChanged={() => void reload()} />
          <section aria-labelledby="home-audit-heading" className="rounded-lg border bg-card p-4">
            <h2 id="home-audit-heading" className="text-base font-bold text-ink">Latest changes</h2>
            {!audit && <p className="mt-2 text-sm text-ink-muted">Loading…</p>}
            {audit && audit.length === 0 && <p className="mt-2 text-sm text-ink-muted">Nothing recorded yet.</p>}
            {audit && audit.length > 0 && (
              <ul className="mt-3 divide-y divide-hairline">
                {audit.map((e) => (
                  <li key={e.id} className="py-2 text-sm text-ink">
                    {changeSentence(e)}
                    <span className="block text-ink-muted">{formatDate(e.created_at, { stored: 'utc' })} · {formatTime(e.created_at, { stored: 'utc' })}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3"><Link to="/admin/activity" className={LINK}>Open the audit log</Link></p>
          </section>
        </div>
      </div>
    </div>
  )
}
