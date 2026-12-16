// src/areas/glossary/GlossaryLink.tsx
//
// A word that has a meaning on /glossary. While the glossary switch is on the word is a link to its meaning; off, it is
// plain text, exactly as the page drew it before. The link keeps the word as its own text, so nothing about the
// sentence changes for a screen reader except that the word can be followed.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FEATURES } from '@/lib/features'

export function GlossaryLink({ id, children }: { id: string; children: ReactNode }) {
  if (!FEATURES.glossary) return <>{children}</>
  return (
    <Link to={`/glossary#${id}`} className="underline decoration-dotted underline-offset-2 hover:decoration-solid">
      {children}
    </Link>
  )
}
