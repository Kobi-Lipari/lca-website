// src/areas/admin/components/PageHelp.tsx
//
// The help line under an admin page's title (work list W26, adminHome): the first sentence of the page's entry in the
// guide (src/areas/admin/adminGuide.ts), and the rest of it, when to use the page and what to check afterward, behind
// "More about this page". With adminHome off, or in a frame that is not the new admin (the media manager's one section
// Admin), it draws the page's own `fallback` line, as before.
import { useContext, type ReactNode } from 'react'

import { guideFor, type GuideId } from '@/areas/admin/adminGuide'
import { AdminHelpContext } from '@/areas/admin/components/adminHelpContext'
import { FEATURES } from '@/lib/features'

/**
 * `moreOnly`: the page keeps its own opening line (one that says something the guide's first sentence does not, such as that every
 * look is written to the audit log), so only "More about this page" is drawn, under it.
 */
export function PageHelp({ id, fallback, moreOnly = false, children }: { id: GuideId; fallback?: ReactNode; moreOnly?: boolean; children?: ReactNode }) {
  const given = useContext(AdminHelpContext)
  const entry = guideFor(id)
  if (!(given ?? FEATURES.adminHome) || !entry) return fallback ? <>{fallback}</> : null
  return (
    <div className={moreOnly ? 'max-w-[70ch]' : 'mt-1 max-w-[70ch]'}>
      {!moreOnly && <p className="text-sm text-ink-muted">{entry.about}</p>}
      <details className="group mt-1">
        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md text-sm font-medium text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus">
          More about this page
        </summary>
        {children}
        <dl className="mt-1 space-y-2 text-sm text-ink">
          <div><dt className="font-semibold">When to use it</dt><dd className="text-ink-muted">{entry.when}</dd></div>
          <div><dt className="font-semibold">What to check afterward</dt><dd className="text-ink-muted">{entry.check}</dd></div>
        </dl>
      </details>
    </div>
  )
}
