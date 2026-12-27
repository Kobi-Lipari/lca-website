// src/areas/clubs/components/ClubPeoplePanel.tsx
//
// The people who run a club (decision 19), for its keepers: an LCA admin,
// the club's rep and the region's representative. Drawn only with
// clubPagesOn(), on the admin club page's "People who run the club" tab and
// on a club's page in My region, as ClubNewsPanel.tsx is drawn on both.
//
// It lists each person by role and name, each with Remove, which asks first
// in words, and an Add form: a name field that looks members up once two
// letters are typed, after a short pause, and offers each member found as a
// button with their name; a role field of at most 60 characters; and Add.
// Nothing is offered until a name is typed. The page that draws it keeps the
// list and is told each change (onChange); the panel keeps what is being
// typed and makes the calls, each through src/areas/clubs/api.ts. What each
// press did, or why it did not, is said in words in one status, and the
// search says what it found in another.
//
// The people listed show on the club's page with their role; the answers
// that carry them give no email address, and none is shown here. A member
// who already runs the club is not offered by the search, and a member who
// shares their full name with another is offered with their email in
// parentheses, on these keepers' pages alone. While an Add or a
// Remove is on its way every other Add and Remove waits, and after a removal
// the focus goes to the next row's Remove, else the previous row's, else the
// panel's heading. A reader who changes nothing (viewOnly, an LCA observer)
// gets no Add form, and the empty state's first sentence alone.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Trash2, UserPlus, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminAddClubOfficer, adminRemoveClubOfficer, findClubPeopleCandidates } from '@/lib/api'
import { errorWords } from '@/areas/clubs/region'
import { FIND_MIN, FIND_WAIT_MS, PEOPLE_PANEL_WORDS, ROLE_MAX, type ClubPerson } from '@/areas/clubs/clubPeople'
import { cn } from '@/lib/utils'

/** A member a search found: their id and full name, and their email only when another member shares that full name. */
interface Candidate {
  id: string
  full_name: string
  email?: string
}

/** How a found member reads: their name, and their email in parentheses beside it when another member shares the name. */
const candidateWords = (member: Candidate) => (member.email ? `${member.full_name} (${member.email})` : member.full_name)

/** The admin club page's gold button, as ClubNewsPanel.tsx draws it. */
const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** The person without any key the panel does not keep. */
const asPerson = (row: ClubPerson): ClubPerson => ({ id: row.id, member_id: row.member_id, role: row.role, full_name: row.full_name })

type Found = { text: string; members: Candidate[] } | { text: string; failed: string }

export function ClubPeoplePanel({
  clubId, people, reps = [], onChange, viewOnly = false,
}: {
  clubId: string
  people: readonly ClubPerson[]
  /** The club's reps, who may edit its page. */
  reps?: ReadonlyArray<{ member_id: string; full_name: string }>
  /** The list as it stands after an addition or a removal. */
  onChange: (people: ClubPerson[]) => void
  /** For a reader who changes nothing (an LCA observer): no Add form, and the empty state's first sentence alone. */
  viewOnly?: boolean
}) {
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<Candidate | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  const [role, setRole] = useState('')
  const [adding, setAdding] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const roleField = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const removeButtons = useRef(new Map<string, HTMLButtonElement>())
  /** Where the focus goes once a removal has left the list: a row's Remove by its id, or the heading. */
  const focusAfterRemove = useRef<string | null>(null)
  const busy = adding || removingId !== null
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])

  // The search: once two letters are typed and no one is chosen, after a short pause.
  const text = name.trim()
  const searching = !chosen && text.length >= FIND_MIN
  useEffect(() => {
    if (!searching) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      findClubPeopleCandidates(clubId, text)
        .then((members) => { if (!cancelled) setFound({ text, members }) })
        .catch((err: unknown) => { if (!cancelled) setFound({ text, failed: `The search did not work: ${errorWords(err)}` }) })
    }, FIND_WAIT_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [clubId, text, searching])

  // An older search's answer never shows: the pause's timer and the answer of a text no longer typed are dropped
  // above, and an answer is shown only for the text in the field now.
  const foundNow = searching && found && found.text === text ? found : null
  const answered = foundNow && 'members' in foundNow ? foundNow.members : []
  // A member who already runs the club is not offered again.
  const listed = new Set(people.map((p) => p.member_id))
  const members = answered.filter((m) => !listed.has(m.id))
  const searchWords = !searching
    ? (chosen ? `${candidateWords(chosen)} chosen.` : '')
    : !foundNow ? 'Searching…'
      : 'failed' in foundNow ? foundNow.failed
        : answered.length === 0 ? PEOPLE_PANEL_WORDS.noneFound
          : members.length === 0 ? PEOPLE_PANEL_WORDS.allListed
            : members.length === 1 ? '1 member found.' : `${members.length} members found.`

  // After a removal, once the list is drawn without the row and the buttons are free again, the focus goes to the
  // next row's Remove, else the previous row's, else the panel's heading.
  useEffect(() => {
    const target = focusAfterRemove.current
    if (target === null || removingId !== null) return
    focusAfterRemove.current = null
    const button = target === 'heading' ? null : removeButtons.current.get(target)
    if (button) button.focus()
    else heading.current?.focus()
  }, [people, removingId])

  function choose(member: Candidate) {
    setChosen(member)
    setName(member.full_name)
    roleField.current?.focus()
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const roleText = role.trim()
    if (!chosen) {
      setSaid(PEOPLE_PANEL_WORDS.chooseFirst)
      return
    }
    if (!roleText) {
      setSaid(PEOPLE_PANEL_WORDS.roleFirst)
      return
    }
    const person = chosen
    setAdding(true)
    setSaid('')
    try {
      const list = await adminAddClubOfficer(clubId, { memberId: person.id, title: roleText })
      if (!live.current) return
      onChange(list.map(asPerson))
      setName('')
      setChosen(null)
      setFound(null)
      setRole('')
      setSaid(`${person.full_name} added as ${roleText}.`)
    } catch (err) {
      if (live.current) setSaid(`${person.full_name} was not added: ${errorWords(err)}`)
    } finally {
      if (live.current) setAdding(false)
    }
  }

  async function remove(person: ClubPerson) {
    if (busy) return
    if (!confirm(`Remove ${person.full_name} (${person.role}) from the people who run the club? They will no longer show on the club's page.`)) return
    setRemovingId(person.id)
    setSaid('')
    try {
      await adminRemoveClubOfficer(clubId, person.id)
      if (!live.current) return
      const at = people.findIndex((p) => p.id === person.id)
      const next = people[at + 1] ?? people[at - 1] ?? null
      focusAfterRemove.current = next ? next.id : 'heading'
      onChange(people.filter((p) => p.id !== person.id).map(asPerson))
      setSaid(`${person.full_name} removed.`)
    } catch (err) {
      if (live.current) setSaid(`${person.full_name} was not removed: ${errorWords(err)}`)
    } finally {
      if (live.current) setRemovingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <section aria-labelledby="club-people-heading" className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-1 flex items-center gap-2">
          <Users aria-hidden="true" className="size-5 text-muted-foreground" />
          <h2 id="club-people-heading" ref={heading} tabIndex={-1} className="rounded-sm text-base font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus">{PEOPLE_PANEL_WORDS.heading}</h2>
        </div>
        <p className="mb-2 text-sm text-muted-foreground">{PEOPLE_PANEL_WORDS.intro}</p>
        <p className="mb-4 break-words text-sm text-ink">
          {PEOPLE_PANEL_WORDS.noRight}{' '}
          {reps.length > 0 ? `${reps.length === 1 ? 'The club rep is' : 'The club reps are'} ${reps.map((r) => r.full_name).join(', ')}.` : PEOPLE_PANEL_WORDS.noRep}
        </p>
        {people.length === 0 ? (
          <p className="text-sm text-muted-foreground">{viewOnly ? PEOPLE_PANEL_WORDS.emptyViewOnly : PEOPLE_PANEL_WORDS.empty}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {people.map((person) => (
              <li key={person.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-xs text-muted-foreground">{person.role}</p>
                  <p className="break-words text-sm font-medium text-ink">{person.full_name}</p>
                </div>
                <Button
                  ref={(el) => {
                    if (el) removeButtons.current.set(person.id, el)
                    else removeButtons.current.delete(person.id)
                  }}
                  type="button"
                  variant="outline"
                  className="flex-shrink-0 text-bad hover:bg-bad-50"
                  disabled={busy}
                  aria-label={`${removingId === person.id ? 'Removing' : 'Remove'} ${person.full_name}, ${person.role}`}
                  onClick={() => { void remove(person) }}
                >
                  <Trash2 aria-hidden="true" className="mr-1.5 size-3.5" />
                  {removingId === person.id ? 'Removing…' : 'Remove'}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="mt-3 min-w-0 break-words text-sm text-ink">{said}</p>
      </section>

      {!viewOnly && (
        <form onSubmit={(e) => { void add(e) }} aria-labelledby="club-people-add-heading" className="rounded-xl border bg-card p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <UserPlus aria-hidden="true" className="size-5 text-muted-foreground" />
            <h2 id="club-people-add-heading" className="text-base font-semibold text-ink">{PEOPLE_PANEL_WORDS.addHeading}</h2>
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="club-person-name">Name</Label>
              <Input
                id="club-person-name"
                autoComplete="off"
                aria-describedby="club-person-name-hint club-person-found"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setChosen(null)
                }}
              />
              <p id="club-person-name-hint" className="text-xs text-muted-foreground">{PEOPLE_PANEL_WORDS.nameHint}</p>
              <p id="club-person-found" role="status" className="min-w-0 break-words text-sm text-ink">{searchWords}</p>
              {members.length > 0 && (
                <ul aria-label="Members found" className="space-y-1">
                  {members.map((member) => (
                    <li key={member.id}>
                      <Button type="button" variant="outline" className="h-auto min-h-9 w-full justify-start whitespace-normal text-left" onClick={() => choose(member)}>
                        {candidateWords(member)}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="club-person-role">Role</Label>
              <Input
                id="club-person-role"
                ref={roleField}
                maxLength={ROLE_MAX}
                placeholder="For example, President"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              />
            </div>
          </div>
          <Button type="submit" className={cn('mt-4', goldButtonClass)} disabled={busy}>
            {adding ? 'Adding…' : 'Add'}
          </Button>
        </form>
      )}
    </div>
  )
}
