// src/components/home/DoorRows.tsx
//
// One door's links in the new Start here band: the link text on the left and a gold arrow on the right,
// with a rule above each row. Drawn on the cards of DoorsBandV2 only, which are light in every look.
import { Link } from 'react-router-dom'
import type { Door } from '@/components/home/doorsData'

export function DoorRows({ door }: { door: Door }) {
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
