// src/areas/admin/components/AdminGuide.tsx
//
// "How do I…?" (work list W26, adminHome): one short entry for each admin screen, in the order of the sidebar, saying what
// it is for, when to use it and what to check afterward. The words are in src/areas/admin/adminGuide.ts. A screen the
// signed in person cannot open is left out; `available` is the list of the screens they can.
import { Link } from 'react-router-dom'

import { ADMIN_GUIDE, GUIDE_ORDER, GUIDE_PATH } from '@/areas/admin/adminGuide'

export function AdminGuide({ available }: { available: ReadonlySet<string> }) {
  const ids = GUIDE_ORDER.filter((id) => available.has(id))
  return (
    <div>
      <h2 className="text-xl font-bold text-ink">How do I…?</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-ink-muted">One short note for each screen in Admin: what it is for, when to use it, and what to check afterward.</p>
      <ul className="mt-5 space-y-4">
        {ids.map((id) => {
          const e = ADMIN_GUIDE[id]
          return (
            <li key={id}>
              <section aria-labelledby={`guide-${id}`} className="rounded-lg border bg-card p-4">
                <h3 id={`guide-${id}`} className="text-base font-bold text-ink">{e.title}</h3>
                <p className="mt-1 text-sm text-ink">{e.about}</p>
                <dl className="mt-2 space-y-2 text-sm">
                  <div><dt className="font-semibold text-ink">When to use it</dt><dd className="text-ink-muted">{e.when}</dd></div>
                  <div><dt className="font-semibold text-ink">What to check afterward</dt><dd className="text-ink-muted">{e.check}</dd></div>
                </dl>
                <p className="mt-1">
                  <Link to={GUIDE_PATH[id]} className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus">
                    Open {e.title}
                  </Link>
                </p>
              </section>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
