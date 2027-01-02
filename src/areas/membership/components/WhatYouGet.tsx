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
    body: 'Membership is how you play in the tournaments LCA runs. Entry fees are the same for everyone.',
  },
  {
    icon: User,
    title: 'A member profile',
    body: 'Your events, results and membership in one place.',
  },
  {
    icon: Vote,
    title: 'Voting rights',
    body: 'Vote at the annual meeting, held Labor Day weekend.',
  },
  {
    icon: Laptop,
    title: 'Online registration',
    body: 'Register yourself and your children for events online.',
  },
]

export function WhatYouGet() {
  return (
    <section aria-labelledby="what-you-get" className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <h2 id="what-you-get" className="text-2xl font-bold text-ink">What you get</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TILES.map((tile) => (
          <li key={tile.title} className="rounded-xl border bg-card p-5 shadow-sm">
            {/* On a phone the mark sits beside its title, to save height; from 640 pixels it stands above it. */}
            <div className="flex items-center gap-3 sm:block">
              <tile.icon className="size-6 shrink-0 text-ink" aria-hidden />
              <h3 className="min-w-0 font-semibold text-ink sm:mt-3">{tile.title}</h3>
            </div>
            <p className="mt-2 text-sm text-muted-foreground sm:mt-1">{tile.body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
