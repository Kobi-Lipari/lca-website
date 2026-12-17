// src/areas/glossary/GlossaryLink.tsx
//
// A word that has a meaning on /glossary. While the glossary switch is on the word is a link to its meaning; off, it is
// plain text, exactly as the page drew it before. The link keeps the word as its own text, so nothing about the
// sentence changes for a screen reader except that the word can be followed.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

/** `className` is added to the link's own (a link that stands alone in a label takes a 44 pixel box, with a negative margin so its row keeps its height). */
export function GlossaryLink({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  if (!FEATURES.glossary) return <>{children}</>
  return (
    <Link to={`/glossary#${id}`} className={cn('underline decoration-dotted underline-offset-2 hover:decoration-solid', className)}>
      {children}
    </Link>
  )
}
