// src/components/home/DoorLinks.tsx
//
// One door's links, each with the grey line under it that names where it lands.
import { Link } from 'react-router-dom'
import type { Door } from '@/components/home/doorsData'
import { cn } from '@/lib/utils'

export function DoorLinks({ door, hero }: { door: Door; hero: boolean }) {
  return (
    <ul className="space-y-2.5">
      {door.links.map((l) => (
        <li key={l.label}>
          <Link to={l.to} className={cn('text-sm font-medium underline-offset-4 hover:underline', hero ? 'text-white' : 'text-ink')}>
            {l.label}
          </Link>
          <p className={cn('text-xs', hero ? 'text-white/60' : 'text-ink-muted')}>Opens {l.lands}</p>
        </li>
      ))}
    </ul>
  )
}
