// src/components/home/DoorLinks.tsx
//
// One door's links. The older band and the hero's panels draw each link with a
// grey line under it that names where it lands. The new band's rows are DoorRows.tsx.
import { Link } from 'react-router-dom'
import type { Door } from '@/components/home/doorsData'
import { cn } from '@/lib/utils'

export function DoorLinks({ door, hero }: { door: Door; hero: boolean }) {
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
