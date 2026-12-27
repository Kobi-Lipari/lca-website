// src/components/dashboard/rail/RegistrationsPanel.tsx
//
// Registrations of the rail (decision 126): Upcoming, soonest first, and
// Past, most recent first, 20 at a time with "Show more". A withdrawn entry is
// not listed. Showing more moves the focus to the first row that was added, so
// a keyboard or a screen reader lands where the new rows begin.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import type { ApiRegistration } from '@/areas/registration/api'
import { Button } from '@/components/ui/button'
import { EntryList, EntryRow } from '@/components/dashboard/rail/RailParts'
import { PayNowNotice } from '@/components/dashboard/rail/payNow'
import type { PayNow } from '@/components/dashboard/rail/usePayNow'
import { splitRegistrations } from '@/components/dashboard/rail/railWords'
import { owesPayment } from '@/components/dashboard/rail/todoRules'

/** How many entries a list shows at first and each time "Show more" is pressed. */
export const PAGE_SIZE = 20

function Section({ id, title, entries, empty, pay, now }: { id: string; title: string; entries: ApiRegistration[]; empty: string; pay: PayNow; now: Date }) {
  const [shown, setShown] = useState(PAGE_SIZE)
  const firstNew = useRef<HTMLAnchorElement | null>(null)
  const grew = useRef(false)
  useEffect(() => {
    if (grew.current) {
      grew.current = false
      firstNew.current?.focus()
    }
  }, [shown])
  const visible = entries.slice(0, shown)
  const left = entries.length - visible.length
  const startOfNew = shown - PAGE_SIZE
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 id={id} className="text-lg font-bold text-ink">{title}</h3>
        {entries.length > 0 && <p className="text-sm text-muted-foreground">{entries.length === 1 ? '1 registration' : `${entries.length.toLocaleString('en-US')} registrations`}</p>}
      </div>
      {entries.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-4 text-sm text-muted-foreground shadow-sm">{empty}</p>
      ) : (
        <>
          <EntryList label={title}>
            {visible.map((reg, i) => <EntryRow key={reg.id} reg={reg} upcoming={id === 'registrations-upcoming'} pay={owesPayment(reg, now) ? pay : undefined} linkRef={i === startOfNew && startOfNew > 0 ? (el) => { firstNew.current = el } : undefined} />)}
          </EntryList>
          {left > 0 && (
            <Button
              type="button"
              variant="outline"
              className="mt-3 min-h-11"
              onClick={() => {
                grew.current = true
                setShown((n) => n + PAGE_SIZE)
              }}
            >
              Show more ({Math.min(left, PAGE_SIZE)} of {left.toLocaleString('en-US')} left)
            </Button>
          )}
        </>
      )}
    </section>
  )
}

/** Registrations: the person's entries and their children's. */
export function RegistrationsPanel({ registrations, now, pay }: { registrations: ReadonlyArray<ApiRegistration>; now: Date; pay: PayNow }) {
  const { upcoming, past } = splitRegistrations(registrations, now)
  return (
    <div id="registrations" className="scroll-mt-24 space-y-10">
      <p className="text-muted-foreground">Tournaments you and your children are registered for.</p>
      <PayNowNotice pay={pay} />
      <Section
        id="registrations-upcoming"
        title="Upcoming"
        entries={upcoming}
        empty="Nothing upcoming yet."
        pay={pay}
        now={now}
      />
      {upcoming.length === 0 && (
        <Link to="/tournaments" className="-mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">Browse tournaments</Link>
      )}
      <Section id="registrations-past" title="Past" entries={past} empty="No past registrations." pay={pay} now={now} />
    </div>
  )
}
