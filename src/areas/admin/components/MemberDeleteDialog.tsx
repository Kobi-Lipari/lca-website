// src/areas/admin/components/MemberDeleteDialog.tsx
//
// The window Admin's member delete opens when the server answers what stands
// in the way (decision 95): each kind of record the member has, under its own
// heading, with the choices a delete needs. An event they made is given to an
// LCA admin or one of its directors, or deleted when it is empty; a child
// account gets a new guardian. A member who has played games is never
// deleted: the window offers to turn their account off instead. Nothing is
// sent until Delete member or Turn off their account instead is pressed.
//
// The server's words sit at the top in an alert, so a refusal that comes back
// while the window is open is heard. The focus goes in as it opens and back
// to the row's Delete button (returnTo) as it closes.

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Button } from '@/components/ui/button'
import { HoldRootInert } from '@/areas/admin/newsletter/SendQuestion'
import { formatDate, formatTime } from '@/lib/format'
import type { ApiAdminMember } from '@/lib/api'
import {
  MEMBER_DELETE_WORDS,
  NOTHING_CHANGED,
  type BlockerEvent,
  type MemberDeleteBlockers,
  type MemberDeleteChoices,
  type MemberDeleteRefusal,
  type MemberDeleteRequest,
} from '@domain/membership/memberDelete'

export interface MemberDeleteDialogProps {
  /** The member's name, as the page's list shows it. */
  name: string
  /** The server's 409. The window is open while it holds the list and its fingerprint. */
  refusal: MemberDeleteRefusal | null
  /** The page's members, to choose a new guardian from. */
  members: ApiAdminMember[]
  /** The admin deleting: the owner each event goes to unless another is chosen. */
  actingId: string | null
  /** A delete or a turn off is on its way. */
  busy: boolean
  onSubmit: (body: MemberDeleteRequest) => void
  /** Cancel or Escape: the window closes and nothing is sent. */
  onCancel: () => void
  /** Where the focus goes as it closes: the row's Delete button. */
  returnTo: () => HTMLElement | null
}

type Person = { id: string; fullName: string }

/** "1 game", "3 games". */
function counted(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
}

/** An event's date in words: "Sat, Dec 12, 2026". */
const dayOf = (date: string) => formatDate(date, { year: true })

/** A log line's time, stored in UTC: "Sat, Dec 12, 2026, 7:00 PM". */
function whenOf(stamp: string): string {
  const day = formatDate(stamp, { year: true, stored: 'utc' })
  const time = formatTime(stamp, { stored: 'utc' })
  return time && time !== stamp ? `${day}, ${time}` : day
}

/** A log line's action, from its stored key: "tournament_create" reads "Tournament create". */
function actionWords(action: string): string {
  const words = action.replace(/_/g, ' ').trim()
  return words ? words[0].toUpperCase() + words.slice(1) : action
}

/** The people an event may go to: the LCA admins, then its own directors, each once. */
function ownersFor(blockers: MemberDeleteBlockers, event: BlockerEvent): Person[] {
  const seen = new Set<string>()
  const out: Person[] = []
  for (const p of [...blockers.owners, ...event.directors]) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    out.push(p)
  }
  return out
}

/** The kept and removed counts, each as one line, the kinds with none left out. */
function countLines(c: MemberDeleteBlockers['counts']): { removed: string[]; kept: string[] } {
  const removed: Array<[number, string, string]> = [
    [c.ownTickets, 'support ticket', 'support tickets'],
    [c.ratingHistory, 'rating history entry', 'rating history entries'],
    [c.scanUsage, 'scoresheet scanner use record', 'scoresheet scanner use records'],
    [c.reminders, 'event reminder', 'event reminders'],
    [c.directing, 'director role on an event', 'director roles on events'],
    [c.clubOfficer, 'club role', 'club roles'],
    [c.boardSeats, 'board seat record', 'board seat records'],
    [c.campaignRecipients, 'group email record', 'group email records'],
    [c.repRequests, 'club rep request', 'club rep requests'],
    [c.checkMarks, 'monthly club check record', 'monthly club check records'],
  ]
  const kept: Array<[number, string, string]> = [
    [c.repliesKept, "reply on other people's support tickets", "replies on other people's support tickets"],
    [c.namesCleared, 'other record that names them', 'other records that name them'],
  ]
  return {
    removed: removed.filter(([n]) => n > 0).map(([n, one, many]) => `Removed: ${counted(n, one, many)}`),
    kept: [
      ...kept.filter(([n]) => n > 0).map(([n, one, many]) => `Kept, with their name taken off: ${counted(n, one, many)}`),
      // A line about them keeps the name it was written with.
      ...(c.logLinesAbout > 0 ? [`Kept: ${counted(c.logLinesAbout, 'activity log line about them', 'activity log lines about them')}`] : []),
    ],
  }
}

// The ring is a box shadow, which forced colours take away, so an outline shows the focus there instead.
const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-focus forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2'
const SELECT = `min-h-11 w-full max-w-full rounded-md border border-muted-foreground bg-background px-2 text-[15px] text-ink ${FOCUS}`
const RADIO = `size-5 shrink-0 accent-brand-navy ${FOCUS}`

function Kind({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 border-t border-border pt-4">
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <div className="mt-2 space-y-2 text-[15px] text-ink">{children}</div>
    </section>
  )
}

function More({ count, shown, words }: { count: number; shown: number; words: (n: number) => string }) {
  if (count <= shown) return null
  return <p className="text-muted-foreground">{words(count - shown)}</p>
}

export function MemberDeleteDialog({ name, refusal, members, actingId, busy, onSubmit, onCancel, returnTo }: MemberDeleteDialogProps) {
  const blockers = refusal?.blockers ?? null
  const fingerprint = refusal?.fingerprint ?? ''
  const open = blockers !== null && Boolean(refusal?.fingerprint)
  const ids = useId()
  const content = useRef<HTMLDivElement>(null)

  // The choices made, held while the window is open for this member. A list that comes back changed keeps each choice
  // that still holds; one that no longer does falls back to its default.
  const [giveTo, setGiveTo] = useState<Record<string, string>>({})
  const [toDelete, setToDelete] = useState<Record<string, boolean>>({})
  const [rest, setRest] = useState<string | null>(null)
  const [guardians, setGuardians] = useState<Record<string, string>>({})
  const [refundsNoted, setRefundsNoted] = useState(false)
  const [sent, setSent] = useState<'delete' | 'turnOff' | null>(null)
  // Each answer the server gives while the window is open is said again, even in the same words as the last.
  const [heard, setHeard] = useState<{ refusal: MemberDeleteRefusal | null; times: number }>({ refusal, times: 0 })
  if (heard.refusal !== refusal) setHeard({ refusal, times: heard.times + 1 })
  // While a step is on its way its button turns off and gives up the focus, so the focus goes back to the window's top
  // as each answer comes, where its words are read first.
  useEffect(() => {
    if (!busy && heard.times > 0) content.current?.focus()
  }, [busy, heard.times])
  const forMember = open ? blockers.member.id : null
  const [heldFor, setHeldFor] = useState<string | null>(forMember)
  if (heldFor !== forMember) {
    setHeldFor(forMember)
    setGiveTo({})
    setToDelete({})
    setRest(null)
    setGuardians({})
    setRefundsNoted(false)
    setSent(null)
  }

  if (!open) {
    return <DialogPrimitive.Root open={false} />
  }

  const deletedId = blockers.member.id
  const isOwner = (list: Person[], id: string | null | undefined) => Boolean(id) && list.some((p) => p.id === id)

  function eventChoice(event: BlockerEvent): { action: 'delete' } | { action: 'give'; to: string } | null {
    if (toDelete[event.id] && event.empty) return { action: 'delete' }
    const list = ownersFor(blockers!, event)
    const to = isOwner(list, giveTo[event.id]) ? giveTo[event.id] : isOwner(list, actingId) ? actingId! : null
    return to ? { action: 'give', to } : null
  }
  const giveValue = (event: BlockerEvent) => {
    const list = ownersFor(blockers!, event)
    return isOwner(list, giveTo[event.id]) ? giveTo[event.id] : isOwner(list, actingId) ? actingId! : ''
  }

  const moreEvents = Math.max(0, blockers.events.count - blockers.events.items.length)
  const restTo = isOwner(blockers.owners, rest) ? rest! : isOwner(blockers.owners, actingId) ? actingId! : null

  const people = [...members].sort((a, b) => a.full_name.localeCompare(b.full_name, 'en-US') || a.id.localeCompare(b.id))
  // A guardian signs in: never the member deleted, and never a child's profile, theirs or anyone's.
  const guardianOptions = (childId: string) => people.filter((m) => m.id !== deletedId && m.id !== childId && !m.id.startsWith('child-'))
  const guardianFor = (childId: string) => {
    const chosen = guardians[childId]
    return chosen && guardianOptions(childId).some((m) => m.id === chosen) ? chosen : ''
  }

  const played = blockers.games.count > 0
  const paying = blockers.pendingPayments > 0
  const eventsChosen = blockers.events.items.every((e) => eventChoice(e) !== null) && (moreEvents === 0 || restTo !== null)
  const childrenChosen = blockers.children.items.every((c) => guardianFor(c.id) !== '')
  // More child accounts than the list names can't all be chosen for here.
  const tooMany = blockers.children.count > blockers.children.items.length
  const owed = blockers.paidUpcoming.count > 0
  const refundsSaid = !owed || refundsNoted
  const ready = !played && !paying && !tooMany && eventsChosen && childrenChosen && refundsSaid
  // Why Delete member waits, in words, when a choice is still to be made; games and a payment say so in their own part.
  const waitsFor = played || paying
    ? null
    : tooMany
      ? MEMBER_DELETE_WORDS.tooMany.replace(`${NOTHING_CHANGED} `, '')
    : !childrenChosen && !eventsChosen
      ? 'Choose who gets each event and a new guardian for each child account.'
      : !childrenChosen
        ? 'Choose a new guardian for each child account.'
        : !eventsChosen
          ? 'Choose who gets each event.'
          : !refundsSaid
            ? 'Say that a refund may be owed for the paid entries.'
            : null

  function submitDelete() {
    if (!ready || busy || !blockers) return
    const choices: MemberDeleteChoices = {
      events: blockers.events.items.map((e) => {
        const c = eventChoice(e)!
        return c.action === 'delete' ? { id: e.id, action: 'delete' as const } : { id: e.id, action: 'give' as const, to: c.to }
      }),
      ...(moreEvents > 0 && restTo ? { rest: restTo } : {}),
      children: blockers.children.items.map((c) => ({ id: c.id, guardian: guardianFor(c.id) })),
      ...(owed ? { refundsNoted: true as const } : {}),
    }
    setSent('delete')
    onSubmit({ fingerprint, choices })
  }

  function submitTurnOff() {
    if (busy) return
    setSent('turnOff')
    onSubmit({ fingerprint, turnOff: true })
  }

  const { removed, kept } = countLines(blockers.counts)
  const paymentsKept = blockers.payments.completed + blockers.payments.failed + blockers.payments.unfinished
  const turnOffWords = `${ids}-turn-off`
  const waitsId = `${ids}-waits`
  const owedId = `${ids}-owed`

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(next) => {
        if (!next && !busy) onCancel()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="member-delete-scrim"
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-brand-navy/55 px-4 pb-3 pt-[calc(var(--header-h,4rem)+0.75rem)]"
        >
          <HoldRootInert />
          <DialogPrimitive.Content
            ref={content}
            aria-modal="true"
            data-slot="member-delete"
            // The window opens on its own top, so the server's words are read first and nothing below is scrolled to.
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              content.current?.focus()
            }}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault()
            }}
            onPointerDownOutside={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const to = returnTo()
              if (to?.isConnected) to.focus()
            }}
            onFocus={(event) => {
              if (event.target !== event.currentTarget) event.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
            }}
            className="my-auto w-[min(36rem,100%)] rounded-xl border border-border bg-background p-5 text-ink shadow-xl outline-none"
          >
            <DialogPrimitive.Title className="text-lg font-bold">Delete {name}&apos;s account</DialogPrimitive.Title>
            <DialogPrimitive.Description asChild>
              <p key={heard.times} role="alert" className="mt-2 text-[15px] font-medium text-ink" data-slot="member-delete-error">{refusal!.error}</p>
            </DialogPrimitive.Description>

            {played && (
              <Kind title="Games played">
                <p>They have played games, so their account can&apos;t be deleted.</p>
                <ul className="list-disc space-y-1 pl-5">
                  {blockers.games.items.map((g) => (
                    <li key={g.id}>{g.name}, {dayOf(g.date)}: {counted(g.games, 'game', 'games')}</li>
                  ))}
                </ul>
                <More count={blockers.games.count} shown={blockers.games.items.length} words={(n) => `And ${counted(n, 'more event', 'more events')}.`} />
                <div className="pt-1">
                  <Button type="button" variant="outline" className="min-h-11 px-4 text-[15px]" aria-describedby={turnOffWords} disabled={busy} onClick={submitTurnOff}>
                    {busy && sent === 'turnOff' ? 'Turning off...' : 'Turn off their account instead'}
                  </Button>
                  <p id={turnOffWords} className="mt-1 text-muted-foreground">They can no longer sign in. Their name stays on results.</p>
                </div>
              </Kind>
            )}

            {paying && (
              <Kind title="Payment in progress">
                <p>A payment is still in progress. Try again later.</p>
              </Kind>
            )}

            {/* A member who has played is never deleted, so the choices a delete needs are left out. */}
            {!played && blockers.events.count > 0 && (
              <Kind title="Events they made">
                {blockers.events.items.map((e) => {
                  const list = ownersFor(blockers, e)
                  const choice = eventChoice(e)
                  const radio = `${ids}-event-${e.id}`
                  const give = (
                    <select
                      id={`${radio}-to`}
                      aria-label={`Give ${e.name} to`}
                      className={SELECT}
                      value={giveValue(e)}
                      disabled={busy}
                      onChange={(ev) => {
                        const to = ev.target.value
                        setGiveTo((prev) => ({ ...prev, [e.id]: to }))
                        setToDelete((prev) => ({ ...prev, [e.id]: false }))
                      }}
                    >
                      {!giveValue(e) && <option value="">Choose a person</option>}
                      {list.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                    </select>
                  )
                  return (
                    <fieldset key={e.id} className="rounded-lg border border-border p-3">
                      <legend className="px-1 font-semibold">{e.name}, {dayOf(e.date)}</legend>
                      {e.empty ? (
                        <div className="space-y-2">
                          <label className="flex min-h-11 items-center gap-2">
                            <input
                              type="radio"
                              name={radio}
                              className={RADIO}
                              checked={choice?.action !== 'delete'}
                              disabled={busy}
                              onChange={() => setToDelete((prev) => ({ ...prev, [e.id]: false }))}
                            />
                            Give it to
                          </label>
                          <div className="pl-7">{give}</div>
                          <label className="flex min-h-11 items-center gap-2">
                            <input
                              type="radio"
                              name={radio}
                              className={RADIO}
                              checked={choice?.action === 'delete'}
                              disabled={busy}
                              onChange={() => setToDelete((prev) => ({ ...prev, [e.id]: true }))}
                            />
                            Delete the event
                          </label>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label htmlFor={`${radio}-to`} className="block">Give it to</label>
                          {give}
                          <p className="text-muted-foreground">Can&apos;t be deleted: it has entries or games.</p>
                        </div>
                      )}
                    </fieldset>
                  )
                })}
                {moreEvents > 0 && (
                  <div className="space-y-2">
                    <p>{counted(moreEvents, 'more event', 'more events')}</p>
                    <label htmlFor={`${ids}-rest`} className="block">The other events go to</label>
                    <select
                      id={`${ids}-rest`}
                      className={SELECT}
                      value={restTo ?? ''}
                      disabled={busy}
                      onChange={(ev) => setRest(ev.target.value)}
                    >
                      {!restTo && <option value="">Choose a person</option>}
                      {blockers.owners.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                    </select>
                  </div>
                )}
              </Kind>
            )}

            {!played && blockers.children.count > 0 && (
              <Kind title="Child accounts">
                {blockers.children.items.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <label htmlFor={`${ids}-child-${c.id}`} className="block">New guardian for {c.fullName}</label>
                    <select
                      id={`${ids}-child-${c.id}`}
                      className={SELECT}
                      value={guardianFor(c.id)}
                      required
                      disabled={busy}
                      onChange={(ev) => {
                        const guardian = ev.target.value
                        setGuardians((prev) => ({ ...prev, [c.id]: guardian }))
                      }}
                    >
                      <option value="">Choose a member</option>
                      {guardianOptions(c.id).map((m) => (
                        <option key={m.id} value={m.id}>{m.email ? `${m.full_name} (${m.email})` : m.full_name}</option>
                      ))}
                    </select>
                  </div>
                ))}
                <More count={blockers.children.count} shown={blockers.children.items.length} words={(n) => `And ${counted(n, 'more child account', 'more child accounts')}.`} />
              </Kind>
            )}

            {blockers.logLines.count > 0 && (
              <Kind title="Activity log lines they wrote">
                <p>Kept, with their name.</p>
                <ul className="list-disc space-y-1 pl-5">
                  {blockers.logLines.items.map((l) => (
                    <li key={l.id}>{whenOf(l.date)}: {actionWords(l.action)}{l.words ? `, ${l.words}` : ''}</li>
                  ))}
                </ul>
                <More count={blockers.logLines.count} shown={blockers.logLines.items.length} words={(n) => `And ${n.toLocaleString('en-US')} more.`} />
              </Kind>
            )}

            {paymentsKept > 0 && (
              <Kind title="Payments">
                <p>{counted(paymentsKept, 'payment', 'payments')}. Kept as records, with their name.</p>
              </Kind>
            )}

            {blockers.registrations.count > 0 && (
              <Kind title="Event entries">
                <p>Removed. Places in events not yet played are freed.</p>
                <ul className="list-disc space-y-1 pl-5">
                  {blockers.registrations.items.map((r) => <li key={r.id}>{r.name}, {dayOf(r.date)}</li>)}
                </ul>
                <More count={blockers.registrations.count} shown={blockers.registrations.items.length} words={(n) => `And ${counted(n, 'more entry', 'more entries')}.`} />
              </Kind>
            )}

            {!played && owed && (
              <Kind title="Paid entries in events still to come">
                <p id={owedId}>Paid entries in events still to come: {blockers.paidUpcoming.count.toLocaleString('en-US')}. A refund may be owed.</p>
                <ul className="list-disc space-y-1 pl-5">
                  {blockers.paidUpcoming.items.map((u) => (
                    <li key={u.id}>{u.name}, {dayOf(u.date)}{u.amount !== null ? `: paid $${u.amount}` : ''}</li>
                  ))}
                </ul>
                <More count={blockers.paidUpcoming.count} shown={blockers.paidUpcoming.items.length} words={(n) => `And ${counted(n, 'more entry', 'more entries')}.`} />
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className={RADIO}
                    checked={refundsNoted}
                    required
                    aria-describedby={owedId}
                    disabled={busy}
                    onChange={(ev) => setRefundsNoted(ev.target.checked)}
                  />
                  A refund may be owed for these entries
                </label>
              </Kind>
            )}

            {removed.length + kept.length > 0 && (
              <Kind title="Other records">
                <ul className="space-y-1">
                  {[...removed, ...kept].map((line) => <li key={line}>{line}</li>)}
                </ul>
              </Kind>
            )}

            <details className="mt-5 text-[15px] text-ink" data-slot="member-delete-help">
              <summary className={`min-h-11 cursor-pointer py-2 font-semibold ${FOCUS}`}>Help</summary>
              <div className="space-y-2 pb-1">
                <p>Deleting removes the account and its sign-in. The same email address can sign up again later, and that makes a new, empty account.</p>
                <p>Turning off an account removes its sign-in and its roles and keeps the name on results. The same email address can sign up again too, as a new account.</p>
                <p>If a sign-in can&apos;t be removed, the activity log says so, with the account&apos;s id, so it can be removed by hand.</p>
              </div>
            </details>

            {waitsFor && <p id={waitsId} className="mt-5 text-[15px] text-ink">{waitsFor}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" className="min-h-11 px-4 text-[15px]" disabled={busy} onClick={onCancel}>Cancel</Button>
              {!played && !paying && <Button
                type="button"
                variant="gold"
                className="min-h-11 px-4 text-[15px]"
                disabled={!ready || busy}
                aria-describedby={waitsFor ? waitsId : undefined}
                onClick={submitDelete}
              >
                {busy && sent === 'delete' ? 'Deleting...' : 'Delete member'}
              </Button>}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
