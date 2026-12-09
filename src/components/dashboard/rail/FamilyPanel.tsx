// src/components/dashboard/rail/FamilyPanel.tsx
//
// Family of the rail (decision 126): a row of buttons, one for each child, the
// chosen child's summary and that child's events, and "Open (name)'s page" to
// the existing child page, where an entry is paid for or withdrawn. Under it
// the existing FamilyCard, unchanged, is where a child is added, edited or
// removed, and with ?family=setup it opens its add form as it did. Names wrap;
// any number of children fit.
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'

import type { ApiRegistration } from '@/areas/registration/api'
import { FamilyCard } from '@/areas/households/components/FamilyCard'
import { familyPagePath } from '@/areas/households/familyView'
import { membershipWords } from '@/areas/households/childPageWords'
import type { ApiChild } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { EntryList, EntryRow } from '@/components/dashboard/rail/RailParts'
import { centralToday, splitRegistrationsFor, usChessLines } from '@/components/dashboard/rail/familyEntries'
import { cn } from '@/lib/utils'

/** The first word of a name, for "Open Robin's page". */
const given = (name: string) => name.trim().split(/\s+/)[0] || name

export function FamilyPanel({ children, registrations, now, planActive, openToAll, hadFamilyPlan, setup, onChildrenChange }: {
  /** The children the account lists, as My LCA read them. */
  children: ReadonlyArray<{ id: string; full_name: string }>
  registrations: ReadonlyArray<ApiRegistration>
  now: Date
  planActive: boolean
  openToAll: boolean
  hadFamilyPlan: boolean
  /** ?family=setup: the add form opens ready. */
  setup: boolean
  onChildrenChange: (children: Array<{ id: string; full_name: string }>) => void
}) {
  // The full records, which the card reads itself and reports; until then the names My LCA already has.
  const [full, setFull] = useState<ApiChild[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const list: ReadonlyArray<Partial<ApiChild> & { id: string; full_name: string }> = full ?? children
  const chosen = list.find((c) => c.id === picked) ?? list[0] ?? null
  const today = centralToday(now)
  const report = useCallback((next: ApiChild[]) => {
    setFull(next)
    onChildrenChange(next)
  }, [onChildrenChange])
  const events = chosen ? splitRegistrationsFor(registrations, chosen.id, now) : null

  return (
    <div className="space-y-8">
      {list.length > 0 && chosen && (
        <section aria-labelledby="family-children">
          <p className="text-muted-foreground">Choose a child to see their summary and events. Open their page to pay or withdraw.</p>
          <h3 id="family-children" className="sr-only">Your children</h3>
          <div role="group" aria-labelledby="family-children" className="mt-4 flex flex-wrap gap-2">
            {list.map((child) => {
              const on = child.id === chosen.id
              return (
                <button
                  key={child.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(child.id)}
                  className={cn(
                    'inline-flex min-h-11 max-w-full items-center break-words rounded-full border px-4 text-left text-sm font-semibold',
                    on ? 'border-brand-navy bg-brand-navy text-white underline decoration-2 underline-offset-4' : 'border-border bg-card text-ink hover:border-ink/40',
                  )}
                >
                  {child.full_name}
                </button>
              )
            })}
          </div>

          <div className="mt-4 rounded-xl border bg-card p-5 shadow-sm">
            <h3 className="break-words text-lg font-bold text-ink">{chosen.full_name}</h3>
            {'membership_status' in chosen && chosen.membership_status ? (
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
                <dt className="font-semibold text-ink">LCA membership</dt>
                <dd className="text-muted-foreground">{membershipWords({ membership_status: chosen.membership_status, membership_expiry: chosen.membership_expiry ?? null, membership_type: chosen.membership_type ?? null })}</dd>
                <dt className="font-semibold text-ink">US Chess</dt>
                <dd className="text-muted-foreground">
                  {usChessLines({ uscf_id: chosen.uscf_id ?? null, uscf_rating: chosen.uscf_rating ?? null, uscf_expiration: chosen.uscf_expiration ?? null }, today).map((line) => <span key={line} className="block">{line}</span>)}
                </dd>
              </dl>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button asChild variant="outline" className="min-h-11">
                <Link to={familyPagePath(chosen.id)}>Open {given(chosen.full_name)}’s page</Link>
              </Button>
              <Link to="/tournaments" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">Find a tournament</Link>
            </div>
          </div>

          <h3 className="mb-2 mt-6 break-words text-base font-semibold text-ink">{given(chosen.full_name)}’s events</h3>
          {events && events.length > 0 ? (
            <EntryList label={`${given(chosen.full_name)}’s events`}>{events.map((reg) => <EntryRow key={reg.id} reg={reg} />)}</EntryList>
          ) : (
            <p className="rounded-xl border bg-card px-4 py-4 text-sm text-muted-foreground shadow-sm">No events yet for {given(chosen.full_name)}.</p>
          )}
        </section>
      )}

      <FamilyCard
        planActive={planActive}
        setup={setup}
        openToAll={openToAll}
        hadFamilyPlan={hadFamilyPlan}
        headingLevel={3}
        onChildrenChange={report}
      />
    </div>
  )
}
