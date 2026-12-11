// src/components/home/DoorLinks.tsx
//
// One door's links. The older band and the hero's panels draw each link with a
// grey line under it that names where it lands; the new band (rows) draws the
// link text on the left and a gold arrow on the right, with a rule above each.
import { Link } from 'react-router-dom'
import type { Door } from '@/components/home/doorsData'
import { cn } from '@/lib/utils'

export function DoorLinks({ door, hero, rows = false }: { door: Door; hero: boolean; rows?: boolean }) {
  if (rows) {
    return (
      <ul>
        {door.links.map((l) => (
          <li key={l.label} className="border-t border-hairline">
            <Link to={l.to} className="group flex min-h-11 items-center justify-between gap-3 py-2.5 text-sm font-semibold text-ink [font-variant-numeric:tabular-nums]">
              <span className="group-hover:underline group-hover:underline-offset-4">{l.label}</span>
              <span aria-hidden="true" className="text-gold-ink">→</span>
            </Link>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="space-y-1">
      {door.links.map((l) => (
        <li key={l.label}>
          <Link to={l.to} className={cn('inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline', hero ? 'text-white' : 'text-ink')}>
            {l.label}
          </Link>
          {l.lands && <p className={cn('-mt-2 text-xs', hero ? 'text-white/60' : 'text-ink-muted')}>Opens {l.lands}</p>}
        </li>
      ))}
    </ul>
  )
}
