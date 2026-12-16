// src/areas/households/components/SwitchTo.tsx
//
// "Switch to" (decision 104): a short list of links in a named nav, "Me" and
// each child by name, the current one marked with aria-current. Drawn on the
// dashboard and on a child's page, only with familyView on and at least one
// child; with none it draws nothing. "Me" goes to the dashboard and ends the
// switched view; a child's name goes to that child's page, which starts the
// view once it has read the child. Links, never a select that moves on
// change, so a keyboard reaches each one with Tab and opens it with Enter.
// While an admin impersonates it draws nothing: the view is inert then.
import { Link } from 'react-router-dom'

import { clearFamilyView, familyPagePath } from '@/areas/households/familyView'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

export function SwitchTo({ children, current, className, tone = 'page' }: {
  /** The parent's children, in the order the account lists them. */
  children: ReadonlyArray<{ id: string; full_name: string }>
  /** Whose page this is: 'me' on the dashboard, or a child's id. */
  current: string
  className?: string
  /**
   * 'page' on a light ground, its label over the links; 'hero' in My LCA's
   * navy heading band, a small row with the label beside the links, so the
   * page under it has one row of navigation, its tabs (decision 119).
   */
  tone?: 'page' | 'hero'
}) {
  const { impersonating } = useAuth()
  if (!FEATURES.familyView || impersonating || children.length === 0) return null

  const hero = tone === 'hero'
  const linkClass = (on: boolean) => cn(
    'inline-flex min-h-11 items-center rounded-full border text-sm font-semibold',
    hero ? 'px-3.5' : 'px-4',
    hero
      ? on ? 'border-lca-gold bg-lca-gold text-brand-navy underline decoration-2 underline-offset-4' : 'border-white/40 text-white hover:border-white'
      : on ? 'border-brand-navy bg-brand-navy text-white underline decoration-2 underline-offset-4' : 'border-border bg-card text-ink hover:border-ink/40',
  )

  return (
    <nav aria-labelledby="switch-to-label" className={cn(hero && 'flex flex-wrap items-center gap-x-3 gap-y-2', className)}>
      <p id="switch-to-label" className={hero ? 'text-sm font-semibold text-white/80' : 'text-sm font-semibold text-ink'}>Switch to</p>
      <ul className={cn('flex flex-wrap gap-2', !hero && 'mt-2')}>
        <li>
          <Link to="/dashboard" onClick={clearFamilyView} aria-current={current === 'me' ? 'page' : undefined} className={linkClass(current === 'me')}>
            Me
          </Link>
        </li>
        {children.map((child) => (
          <li key={child.id}>
            <Link to={familyPagePath(child.id)} aria-current={current === child.id ? 'page' : undefined} className={linkClass(current === child.id)}>
              {child.full_name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
