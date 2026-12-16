// src/pages/BoardPage.tsx
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Archive, Castle, Mail, Plus, ShieldCheck, MapPin } from 'lucide-react'
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { BoardBioControl, OfficerPhoto, OfficerPhotoControl, OfficerPortrait } from '@/areas/governance/components/OfficerPhoto'
import { ThemeScope } from '@/components/ThemeScope'
import { ThickThinRule } from '@/components/ThickThinRule'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import { useHeritageHook, useHeritageOrnaments } from '@/contexts/heritage-layout'
import { FEATURES } from '@/lib/features'
import {
  adminCreateBoardMember,
  adminDeleteBoardMember,
  adminUpdateBoardMember,
  getBoardMembers,
  getBoardSeats,
  type ApiBoardMember,
  type ApiBoardSeat,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import { updatedLine, useLastStamp } from '@/areas/governance/useLastUpdated'
import { seatCardId } from '@/areas/governance/boardEntries'
import { holderNameOf, seatIsOpen } from '@/areas/governance/seatHolder'
import { roleLabel } from '@/areas/governance/roleLabel'
import { LoadingRows } from '@/components/layout/LoadingRows'
import { PageHold } from '@/components/layout/PageHold'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { LCA, GOLD_BUTTON as GOLD } from '@/lib/brand'

/** What the board does, in a paragraph before the names (governanceTidy). */
const BOARD_DOES =
  'The board guides the Louisiana Chess Association. It oversees LCA events and finances, supports clubs across the state, and holds the annual meeting each year in early September. Officers handle the day-to-day work, and regional representatives are the first contact for clubs and players in their part of the state.'

type EditableField = 'role' | 'name'

/** Fallback grouping for seats created before migration 0025, or added
 *  through the POST endpoint before it learned to set `category`. Once every
 *  row has a category this is dead code — delete it then. */
function isRegionalRole(role: string): boolean {
  return /representative/i.test(role)
}

function isRegional(seat: ApiBoardSeat): boolean {
  return seat.category ? seat.category === 'regional_rep' : isRegionalRole(seat.role)
}

/**
 * An admin's form in the base look. With themeHeritage on this page is drawn
 * in the heritage look (HeritageLayout), so the seat cards an admin edits
 * and the Add a board seat card sit in a base scope (data-theme="", the one
 * nesting the looks allow), as the governance documents' add and edit card
 * does; the scope adds no box (display: contents), so nothing moves. With
 * the switch off nothing wraps them.
 */
function BaseLook({ children }: { children: ReactNode }) {
  return FEATURES.themeHeritage ? <ThemeScope scope="base">{children}</ThemeScope> : <>{children}</>
}

// ── A single officer or representative card ───────────────────────────────────
// The public side never shows an address. The contact link opens the contact
// form pre-routed to this SEAT (?to=<slug>), so the message becomes a ticket
// attached to the office rather than an email to a person. When the holder
// changes, old links keep working and the new holder inherits the history.

function MemberCard({
  seat, member, isAdmin, saving, onLocalChange, onSave, onRetire, onPhoto, onBio,
}: {
  onPhoto: (seatId: string, target: { member?: string; seat?: string }, url: string | null) => void
  onBio: (target: { member?: string; seat?: string }, bio: string | null) => void
  seat: ApiBoardSeat
  member?: ApiBoardMember
  isAdmin: boolean
  saving: boolean
  onLocalChange: (id: string, field: EditableField, value: string) => void
  onSave: (id: string, field: EditableField, value: string) => void
  onRetire: (id: string) => void
}) {
  const displayName = holderNameOf(seat) ?? ''
  const isVacant = seatIsOpen(seat)
  // A seat with no slug predates 0025 and can't be routed to yet.
  const contactHref = seat.slug ? `/contact?to=${encodeURIComponent(seat.slug)}` : '/contact'
  const isLinked = seat.holder_count > 0
  const hook = useHeritageHook()
  // An admin's card is a form for the seat (its title, its holder and the
  // photo), so it is drawn in the base look and takes no heritage hook; a
  // visitor's card takes the look's card hook.
  const editing = isAdmin && member !== undefined

  const card = (
    <div
      id={editing && FEATURES.boardBios ? seatCardId(seat.id) : undefined}
      tabIndex={editing && FEATURES.boardBios ? -1 : undefined}
      data-heritage={editing ? undefined : hook('card')}
      className="rounded-xl border bg-card p-4 shadow-sm"
      style={{ borderLeftColor: LCA.gold, borderLeftWidth: 3 }}
    >
      {isAdmin && member ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Input
              className="h-11 text-[11px] font-semibold uppercase tracking-wide text-ink"
              value={member.role}
              disabled={saving}
              onBlur={(e) => onSave(seat.id, 'role', e.target.value)}
              onChange={(e) => onLocalChange(seat.id, 'role', e.target.value)}
            />
            <button
              type="button"
              onClick={() => onRetire(seat.id)}
              disabled={saving}
              title="Retire this seat. It disappears from the site but its message history is kept."
              className="inline-flex min-h-11 min-w-11 flex-shrink-0 items-center justify-center text-muted-foreground hover:text-destructive"
            >
              <Archive className="size-3.5" />
            </button>
          </div>

          {/* A linked seat takes its name from the member account, so an editable
              fallback here would let an admin type something the public never
              sees — which is exactly how the two views drifted apart. */}
          {isLinked ? (
            <div className="rounded-md border border-lca-gold/40 bg-lca-gold/8 px-2 py-1.5">
              <div className="mb-1.5 space-y-1.5">
                {(seat.holders ?? []).map((h) => {
                  const photo = (
                    <div key={h.member_id} className="flex items-center gap-2">
                      <OfficerPhoto name={h.name} photoUrl={h.photo_url} size={36} />
                      <OfficerPhotoControl target={{ member: h.member_id }} hasPhoto={!!h.photo_url}
                        onChanged={(url) => onPhoto(seat.id, { member: h.member_id }, url)} />
                    </div>
                  )
                  // With boardBios on, each holder's bio box sits under their photo.
                  return FEATURES.boardBios ? (
                    <div key={h.member_id} className="space-y-1">
                      {photo}
                      <BoardBioControl seatId={seat.id} target={{ member: h.member_id }} bio={h.bio}
                        onSaved={(bio) => onBio({ member: h.member_id }, bio)} />
                    </div>
                  ) : photo
                })}
              </div>
              <p className="text-sm font-semibold text-ink">{seat.holder_name}</p>
              <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                From {seat.holder_count > 1 ? 'their member accounts' : 'their member account'}.
                Messages reach {seat.holder_count > 1 ? 'them all' : 'them'} through the site.
              </p>
            </div>
          ) : (
            <>
              <Input
                className="h-11 font-semibold text-ink"
                value={member.name}
                disabled={saving}
                placeholder="Full name, or TBD"
                onBlur={(e) => onSave(seat.id, 'name', e.target.value)}
                onChange={(e) => onLocalChange(seat.id, 'name', e.target.value)}
              />
              <div className="flex items-center gap-2">
                <OfficerPhoto name={member.name} photoUrl={seat.photo_url} size={36} />
                <OfficerPhotoControl target={{ seat: seat.id }} hasPhoto={!!seat.photo_url}
                  onChanged={(url) => onPhoto(seat.id, { seat: seat.id }, url)} />
              </div>
              {FEATURES.boardBios && (
                <BoardBioControl seatId={seat.id} target={{ seat: seat.id }} bio={seat.bio}
                  onSaved={(bio) => onBio({ seat: seat.id }, bio)} />
              )}
              <p className="text-[11px] leading-snug text-muted-foreground">
                No member account linked. Messages go to the LCA inbox. Link one in
                Admin → Board seats.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink">
            {roleLabel(seat.role)}
          </p>
          {isVacant ? (
            <div className="mt-1.5">
              <p className="text-sm italic text-muted-foreground">
                This seat is currently open
              </p>
              <Link
                to={contactHref}
                className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-ink hover:underline"
              >
                Interested in serving? Contact us →
              </Link>
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-center gap-3">
                {(seat.holders?.length ? seat.holders : [{ member_id: seat.id, name: displayName, photo_url: seat.photo_url ?? null }]).map((h) => (
                  <OfficerPhoto key={h.member_id} name={h.name} photoUrl={h.photo_url} size={(seat.holders?.length ?? 1) > 1 ? 44 : 56} />
                ))}
                <p className="font-semibold text-ink">{displayName}</p>
              </div>
              <Link
                to={contactHref}
                aria-label={`Message the ${roleLabel(seat.role)}`}
                className={cn(
                  'mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-lca-gold/40 bg-lca-gold/8 px-2.5 py-1 text-[11px] font-medium text-gold-ink-badge transition-colors hover:bg-lca-gold/15',
                )}
              >
                <Mail className="size-3" /> Message
              </Link>
            </>
          )}
        </>
      )}
    </div>
  )
  return editing ? <BaseLook>{card}</BaseLook> : card
}

// ── The visitor's Board page ──────────────────────────────────────────────────
// One entry per person: each holder of a shared seat has their own, with the
// seat's role. The first officer with someone in the seat is featured, with
// a large photo and their short bio; the other officers and the regional
// representatives follow as cards of one size in the same grid, a small
// square photo beside the words, so no seat looks lesser. A person with no
// photo yet shows their initials in gold on navy at the photo's size, and an
// open seat the rook in a dashed square of that size. The grid is one column
// on a phone and two from a small tablet up, and when the count is odd the
// last card runs the full width, so no row is left with a gap (decision 119).
// Every entry names its role first, in bold capitals above the name, so the
// office reads before the person; it is set apart by its place, its weight
// and its capitals, never by colour alone. An open seat keeps its role and a
// way to offer to serve.

interface BoardPerson {
  key: string
  seat: ApiBoardSeat
  /** null for an open seat. */
  name: string | null
  photoUrl: string | null
  bio: string | null
}

function peopleOf(seat: ApiBoardSeat): BoardPerson[] {
  const holders = seat.holders ?? []
  if (holders.length > 0) {
    return holders.map((h) => ({ key: `${seat.id}:${h.member_id}`, seat, name: h.name, photoUrl: h.photo_url, bio: h.bio ?? null }))
  }
  const typed = holderNameOf(seat)
  if (typed === null) return [{ key: seat.id, seat, name: null, photoUrl: null, bio: null }]
  return [{ key: seat.id, seat, name: typed, photoUrl: seat.photo_url ?? null, bio: seat.bio ?? null }]
}

const contactHrefOf = (seat: ApiBoardSeat) => (seat.slug ? `/contact?to=${encodeURIComponent(seat.slug)}` : '/contact')

/**
 * The grid of people, the same for the officers after the featured one and
 * for the representatives: cards of one height in each row, and an odd last
 * card across the whole row.
 */
const PEOPLE_GRID = 'grid gap-4 sm:grid-cols-2 sm:[&>li:last-child:nth-child(odd)]:col-span-2'

/** The photo's box on a card, the same for a photo, the initials and an open seat. */
const TILE_PHOTO = 'size-20 flex-shrink-0 rounded-md sm:size-24'

/** The role over each name: bold capitals in the ink colour. */
const ROLE = 'text-[0.8125rem] font-bold uppercase leading-snug tracking-wide text-ink'

const MESSAGE_LINK = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink underline underline-offset-4 hover:decoration-2'

function PersonLinks({ person }: { person: BoardPerson }) {
  const href = contactHrefOf(person.seat)
  return person.name ? (
    <Link to={href} aria-label={`Message the ${roleLabel(person.seat.role)}`} className={MESSAGE_LINK}>
      <Mail aria-hidden className="size-4" /> Message
    </Link>
  ) : (
    <Link to={href} className={MESSAGE_LINK}>Interested in serving? Contact us</Link>
  )
}

function FeaturedOfficer({ person }: { person: BoardPerson }) {
  const hook = useHeritageHook()
  // A photo is stored square, so it is shown in a round frame with the thin
  // gold ring the smaller photos have, the whole photo and no zoom (a round
  // photo put up with white corners loses them), and never wider than its
  // own pixels allow (capToPhoto), so it is not stretched into a blur. With
  // no photo yet the initials take the same round frame.
  const portrait = person.photoUrl
    ? 'aspect-square w-48 max-w-full rounded-full ring-2 ring-lca-gold/40'
    : 'aspect-square w-32 rounded-full sm:w-40'
  return (
    <article data-heritage={hook('card')}
      className="grid gap-5 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-7 sm:p-5">
      <OfficerPortrait eager capToPhoto name={person.name ?? ''} photoUrl={person.photoUrl} className={portrait} />
      <div className="min-w-0">
        <p className={ROLE}>{roleLabel(person.seat.role)}</p>
        <p className="mt-1 text-2xl font-semibold leading-tight text-ink sm:text-3xl">{person.name}</p>
        {person.bio && <p className="mt-3 max-w-prose whitespace-pre-line text-base leading-relaxed text-muted-foreground">{person.bio}</p>}
        <Button asChild className={cn('mt-4 min-h-11', GOLD)}>
          <Link to={contactHrefOf(person.seat)}>
            <Mail aria-hidden className="mr-1.5 size-4" /> Message the {roleLabel(person.seat.role)}
          </Link>
        </Button>
      </div>
    </article>
  )
}

function OfficerTile({ person }: { person: BoardPerson }) {
  const hook = useHeritageHook()
  return (
    <li data-heritage={hook('card')} className="flex min-w-0 items-start gap-4 rounded-xl border bg-card p-4 shadow-sm">
      {person.name ? (
        <OfficerPortrait name={person.name} photoUrl={person.photoUrl} className={TILE_PHOTO} />
      ) : (
        <span aria-hidden className={cn(TILE_PHOTO, 'flex items-center justify-center border-2 border-dashed border-border text-muted-foreground')}>
          <Castle className="size-7" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className={ROLE}>{roleLabel(person.seat.role)}</p>
        <p className={cn('mt-0.5 text-base font-medium text-ink', !person.name && 'italic text-muted-foreground')}>
          {person.name ?? 'This seat is currently open'}
        </p>
        {person.bio && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{person.bio}</p>}
        <PersonLinks person={person} />
      </div>
    </li>
  )
}

/** The officers as a visitor sees them: the first one in a seat featured, the rest in a grid. */
function VisitorOfficers({ officers }: { officers: ApiBoardSeat[] }) {
  const people = officers.flatMap(peopleOf)
  const featured = people.find((p) => p.name !== null)
  const rest = people.filter((p) => p !== featured)
  return (
    <div className="space-y-6">
      {featured && <FeaturedOfficer person={featured} />}
      {rest.length > 0 && (
        <ul className={PEOPLE_GRID}>
          {rest.map((p) => <OfficerTile key={p.key} person={p} />)}
        </ul>
      )}
    </div>
  )
}

/** The representatives as a visitor sees them: the same tiles as the officers, with no step down in size or weight. */
function VisitorReps({ reps }: { reps: ApiBoardSeat[] }) {
  return (
    <ul className={PEOPLE_GRID}>
      {reps.flatMap(peopleOf).map((p) => <OfficerTile key={p.key} person={p} />)}
    </ul>
  )
}

export function BoardPage() {
  usePageMeta('board')
  const { role } = useAuth()
  const isAdmin = role === 'lca_admin'
  const stamp = useLastStamp(FEATURES.newAbout ? 'board' : null)
  // In the heritage layout, under the new look, a thick-thin rule parts the
  // officers from the representatives, and the board from the closing note.
  const ornaments = useHeritageOrnaments()

  // seats drives what's rendered (it knows the slug, the category, and who
  // currently holds the office). members is only needed for the admin editor,
  // which still writes through the governance endpoints.
  const [seats, setSeats] = useState<ApiBoardSeat[]>([])
  const [members, setMembers] = useState<ApiBoardMember[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newMember, setNewMember] = useState({ role: '', name: '' })

  useEffect(() => {
    Promise.all([
      getBoardSeats().catch(() => [] as ApiBoardSeat[]),
      getBoardMembers().catch(() => [] as ApiBoardMember[]),
    ])
      .then(([s, m]) => {
        setSeats(s)
        setMembers(m)
      })
      .finally(() => setLoading(false))
  }, [])

  // A link from Admin's Board page list opens on a seat's card (#seat-card-…).
  // The card has that id only in the editable view, once the seats and the
  // signed-in role have both come, which can be in either order; the
  // browser's own jump to it has passed by then, so it is made here, once
  // for each link followed. The card itself takes the focus, so no field is
  // entered (and left, which would save it) on arrival.
  const { hash } = useLocation()
  const reached = useRef<string | null>(null)
  useEffect(() => {
    if (loading || !isAdmin || !FEATURES.boardBios || !hash.startsWith('#seat-card-') || reached.current === hash) return
    const target = document.getElementById(hash.slice(1))
    if (!target) return
    reached.current = hash
    target.scrollIntoView({ block: 'center' })
    target.focus({ preventScroll: true })
  }, [loading, isAdmin, members, hash])

  function handleLocalChange(id: string, field: EditableField, value: string) {
    setMembers((prev) => prev.map((x) => (x.id === id ? { ...x, [field]: value } : x)))
  }

  async function handleSave(id: string, field: EditableField, value: string) {
    setSaving(id)
    try {
      // Only the changed field: the PUT uses field-present semantics, so
      // sending the whole row would push slug/category/is_active at an
      // endpoint that has no business receiving them.
      const updated = await adminUpdateBoardMember(id, { [field]: value })
      setMembers((prev) => prev.map((m) => (m.id === id ? updated : m)))
      // Keep the rendered seat in step with the edit without a full refetch.
      setSeats((prev) =>
        prev.map((s) =>
          s.id === id
            ? {
                ...s,
                role: updated.role,
                holder_name: s.holder_count > 0 ? s.holder_name : updated.name,
              }
            : s,
        ),
      )
    } finally {
      setSaving(null)
    }
  }

  async function handleAdd() {
    if (!newMember.role || !newMember.name) return
    setSaving('new')
    try {
      const created = await adminCreateBoardMember({
        ...newMember,
        email: null,
        sort_order: members.length + 1,
      })
      setMembers((prev) => [...prev, created])
      // Refetch rather than synthesising a seat: slug and category are
      // assigned server-side, and this page can't route to a seat without them.
      setSeats(await getBoardSeats().catch(() => seats))
      setNewMember({ role: '', name: '' })
      setAdding(false)
    } finally { setSaving(null) }
  }

  // Retires rather than deletes — the seat's tickets and term history survive.
  async function handleRetire(id: string) {
    setSaving(id)
    try {
      await adminDeleteBoardMember(id)
      setMembers((prev) => prev.filter((m) => m.id !== id))
      setSeats((prev) => prev.filter((s) => s.id !== id))
    } finally { setSaving(null) }
  }

  // Keep the cards in step after a photo upload, without refetching.
  function handlePhoto(seatId: string, target: { member?: string; seat?: string }, url: string | null) {
    setSeats((prev) => prev.map((s) => {
      if (target.seat) return s.id === seatId ? { ...s, photo_url: url } : s
      // A member's photo shows on every seat they hold.
      return { ...s, holders: (s.holders ?? []).map((h) => (h.member_id === target.member ? { ...h, photo_url: url } : h)) }
    }))
  }

  // Keep the cards in step after a bio is saved, as after a photo.
  function handleBio(target: { member?: string; seat?: string }, bio: string | null) {
    setSeats((prev) => prev.map((s) => {
      if (target.seat) return s.id === target.seat ? { ...s, bio } : s
      return { ...s, holders: (s.holders ?? []).map((h) => (h.member_id === target.member ? { ...h, bio } : h)) }
    }))
  }

  const officers = seats.filter((s) => !isRegional(s))
  const reps = seats.filter(isRegional)

  return (
    <GovLayout
      page="board"
      title={PAGES.board.name}
      subtitle="The volunteer officers and regional representatives who lead chess in Louisiana. Reach out any time; that's what they're here for."
      updated={updatedLine(FEATURES.newAbout, stamp)}
    >
      {loading ? (
        <PageHold>
          <p role="status" className="sr-only">Loading the board…</p>
          <LoadingRows count={6} rowClass="h-32" />
        </PageHold>
      ) : (
        <div className="space-y-10">
          {FEATURES.governanceTidy && <p data-slot="board-does" className="max-w-prose text-base leading-relaxed text-ink">{BOARD_DOES}</p>}
          {isAdmin && (
            <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
              You're seeing the editable view; the public sees plain cards. Seat
              titles are edited here; who holds them is set in Admin → Board seats.
            </p>
          )}

          {officers.length > 0 && (
            <div>
              <div className="mb-4 flex items-center gap-2">
                <ShieldCheck className="size-5 text-gold-ink" />
                <h2 className="text-base font-bold text-ink">Officers</h2>
                <span className="text-xs text-muted-foreground">· {officers.length}</span>
              </div>
              {isAdmin || !FEATURES.boardBios ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {officers.map((s) => (
                  <MemberCard
                    key={s.id}
                    seat={s}
                    member={members.find((m) => m.id === s.id)}
                    isAdmin={isAdmin}
                    saving={saving === s.id}
                    onLocalChange={handleLocalChange}
                    onSave={handleSave}
                    onRetire={handleRetire}
                    onPhoto={handlePhoto}
                    onBio={handleBio}
                  />
                ))}
              </div>
              ) : (
                <VisitorOfficers officers={officers} />
              )}
            </div>
          )}

          {ornaments && officers.length > 0 && reps.length > 0 && <ThickThinRule />}

          {reps.length > 0 && (
            <div>
              <div className="mb-4 flex items-center gap-2">
                <MapPin className="size-5 text-gold-ink" />
                <h2 className="text-base font-bold text-ink">Regional representatives</h2>
                <span className="text-xs text-muted-foreground">· {reps.length}</span>
              </div>
              {isAdmin || !FEATURES.boardBios ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {reps.map((s) => (
                  <MemberCard
                    key={s.id}
                    seat={s}
                    member={members.find((m) => m.id === s.id)}
                    isAdmin={isAdmin}
                    saving={saving === s.id}
                    onLocalChange={handleLocalChange}
                    onSave={handleSave}
                    onRetire={handleRetire}
                    onPhoto={handlePhoto}
                    onBio={handleBio}
                  />
                ))}
              </div>
              ) : (
                <VisitorReps reps={reps} />
              )}
            </div>
          )}

          {isAdmin && (
            <div>
              {adding ? (
                <BaseLook>
                  <div className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
                    <p className="text-sm font-medium text-ink">Add a board seat</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><Label className="text-xs">Role</Label><Input className="mt-1 h-11 text-sm" placeholder="e.g. President, or '… Representative'" value={newMember.role} onChange={(e) => setNewMember((p) => ({ ...p, role: e.target.value }))} /></div>
                      <div><Label className="text-xs">Name</Label><Input className="mt-1 h-11 text-sm" placeholder="Full name, or TBD" value={newMember.name} onChange={(e) => setNewMember((p) => ({ ...p, name: e.target.value }))} /></div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      A role containing "Representative" is grouped under Regional
                      representatives. The name here is only a placeholder until you
                      link a member account in Admin → Board seats.
                    </p>
                    <div className="flex gap-2">
                      <Button type="button" className={`${GOLD} min-h-11`} size="sm" onClick={handleAdd} disabled={saving === 'new'}>Add seat</Button>
                      <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setAdding(false)}>Cancel</Button>
                    </div>
                  </div>
                </BaseLook>
              ) : (
                <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setAdding(true)}>
                  <Plus className="mr-1.5 size-3.5" /> Add a board seat
                </Button>
              )}
            </div>
          )}

          {ornaments && <ThickThinRule />}

          <div className="rounded-xl border-[3px] border-lca-gold bg-brand-navy p-5 text-white">
            <h3 className="font-semibold">Not sure who to ask?</h3>
            <p className="mt-2 text-sm text-white/65">
              Send it as a general inquiry and we'll route it to the right person. Every message opens a ticket you can follow.
            </p>
            <Button asChild className={cn('mt-4 min-h-11', GOLD)}>
              <Link to="/contact">Contact us</Link>
            </Button>
          </div>
        </div>
      )}
    </GovLayout>
  )
}