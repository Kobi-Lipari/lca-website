// src/areas/admin/newsletter/LetterState.tsx
//
// Where the newsletter stands, plain to see without opening anything: the one line for the open letter
// (./stateLine.ts), and the saved templates by name with the weekday each last changed, each with Open, which opens
// the template chooser the page already has. Both only read: the letter's read the page already holds, and GET
// /api/admin/mail/newsletter/templates.
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { getNewsletterTemplates, type ApiNewsletterTemplate } from '@/areas/admin/api'
import { TEMPLATES_HEADING, TEMPLATES_NONE, TEMPLATES_NOT_READ, changedWords, letterStateLines, type LetterStateSource } from './stateLine'

/** The open letter's line, and the reason a held letter was held. */
export function LetterStateLine({ read, className }: { read: LetterStateSource | null; className?: string }) {
  const { line, held } = letterStateLines(read)
  return (
    <p data-slot="letter-state" className={cn('text-[15px] text-ink', className)}>
      <span className="font-semibold">{line}</span>
      {held && <span className="block">{held}</span>}
    </p>
  )
}

const OPEN_BUTTON =
  'inline-flex min-h-11 items-center rounded-md border border-muted-foreground bg-background px-3 text-[14.5px] font-semibold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus'

/** The saved templates, newest first, each with Open, which opens the chooser where it is used. Its heading takes the card's level: 3 on My LCA's roles tab, under the role's heading; 2 everywhere else. */
export function SavedTemplatesList({ onOpen, headingLevel = 2 }: { onOpen: () => void; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const [templates, setTemplates] = useState<ApiNewsletterTemplate[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let gone = false
    getNewsletterTemplates('newsletter')
      .then((answer) => {
        if (!gone) setTemplates(answer.templates)
      })
      .catch(() => {
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
    }
  }, [])

  return (
    <section aria-labelledby="saved-templates-heading" data-slot="saved-templates" className="mt-6">
      <Heading id="saved-templates-heading" className="text-[17px] font-bold text-ink">{TEMPLATES_HEADING}</Heading>
      {failed ? (
        <p className="mt-2 text-[15px] text-ink">{TEMPLATES_NOT_READ}</p>
      ) : templates === null ? null : templates.length === 0 ? (
        <p className="mt-2 text-[15px] text-ink">{TEMPLATES_NONE}</p>
      ) : (
        <ul className="mt-2 divide-y rounded-lg border bg-card">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{t.name}</span>
                <span className="block text-sm text-muted-foreground">{changedWords(t.savedAt)}</span>
              </span>
              <button type="button" className={OPEN_BUTTON} aria-label={`Open ${t.name}`} onClick={onOpen}>
                Open
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
