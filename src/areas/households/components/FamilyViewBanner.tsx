// src/areas/households/components/FamilyViewBanner.tsx
//
// The banner that says whose page it is while a parent has switched to a
// child's page (decision 104), with one way back to the parent's own page.
// Mounted once, first inside the page's main (src/App.tsx), so every page
// the view lives on shows it; never inside the impersonation banner, and
// navy where that one is gold, so the two are never confused. It draws
// nothing while an admin impersonates, since the view is not live then.
//
// It is a named region, not a live region and not sticky; its words wrap on
// a phone. Its ground is navy, so it carries data-ring-ground="navy" and the
// focus ring on its link, white words in a white outline, is gold under the
// new look (src/index.css). It also holds the guard that ends the view when it must
// (useFamilyViewGuard in src/areas/households/familyView.ts).
import { Link } from 'react-router-dom'

import { useFamilyView, useFamilyViewGuard } from '@/areas/households/familyView'

/** The banner's region name; the child's page's h1 is the child's name, so the two differ. */
export const FAMILY_VIEW_REGION = 'Whose page'

export function FamilyViewBanner() {
  useFamilyViewGuard()
  const { viewing, leave } = useFamilyView()
  if (!viewing) return null

  return (
    <section aria-label={FAMILY_VIEW_REGION} data-ring-ground="navy" className="border-b-4 border-lca-gold bg-brand-navy text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-6 py-3">
        <p className="min-w-0 break-words text-base font-semibold">You are on {viewing.childName}'s page.</p>
        <Link
          to="/dashboard"
          onClick={leave}
          className="inline-flex min-h-11 items-center rounded-md border-2 border-white px-4 text-sm font-semibold text-white underline-offset-2 hover:underline"
        >
          Back to my page
        </Link>
      </div>
    </section>
  )
}
