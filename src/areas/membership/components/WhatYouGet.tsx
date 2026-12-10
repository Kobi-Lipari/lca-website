// src/areas/membership/components/WhatYouGet.tsx
//
// The four things every membership carries, told before any price (WS12).
import { Trophy, User, Vote, Laptop } from 'lucide-react'
import type { ComponentType } from 'react'

interface Tile {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  title: string
  body: string
}

const TILES: Tile[] = [
  {
    icon: Trophy,
    title: 'Entry to the tournaments LCA runs',
    body: 'An LCA membership is required to enter them. Entry fees are the same for everyone.',
  },
  {
    icon: User,
    title: 'A member profile',
    body: 'Your events, results and membership in one place, with a card and its QR code for check-in at the director’s table.',
  },
  {
    icon: Vote,
    title: 'Voting rights',
    body: 'Vote at the annual meeting, held Labor Day weekend.',
  },
  {
    icon: Laptop,
    title: 'Online registration',
    body: 'Register yourself and your children in one order, and renew in one tap from My LCA.',
  },
]

export function WhatYouGet() {
  return (
    <section aria-labelledby="what-you-get" className="mx-auto max-w-6xl px-6 py-10">
      <h2 id="what-you-get" className="text-2xl font-bold text-ink">What you get</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TILES.map((tile) => (
          <li key={tile.title} className="rounded-xl border bg-card p-5 shadow-sm">
            <tile.icon className="size-6 text-ink" aria-hidden />
            <h3 className="mt-3 font-semibold text-ink">{tile.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{tile.body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
