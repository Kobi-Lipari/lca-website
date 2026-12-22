// src/components/layout/AdminBar.tsx
//
// The admin frame's top bar (adminFrame): "LCA admin", which opens admin home, then View the site and Account. It
// stands in the place of the public header on admin pages, and scrolls away with the page.
import { Link } from 'react-router-dom'

const LINK = 'inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-white/90 underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-focus sm:px-3'

export function AdminBar() {
  return (
    <header data-slot="admin-bar" className="border-b-2 border-lca-gold bg-brand-navy pt-[env(safe-area-inset-top)] text-white print:hidden">
      <div className="mx-auto flex min-h-13 max-w-6xl flex-wrap items-center justify-between gap-x-3 px-4 sm:px-6">
        <Link to="/admin" className="inline-flex min-h-11 items-center rounded-md text-base font-bold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus">
          LCA admin
        </Link>
        <nav aria-label="Admin bar" className="flex items-center gap-1">
          <Link to="/" className={LINK}>View the site</Link>
          <Link to="/dashboard" className={LINK}>Account</Link>
        </nav>
      </div>
    </header>
  )
}
