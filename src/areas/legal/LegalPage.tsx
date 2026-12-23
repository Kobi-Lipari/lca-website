// src/areas/legal/LegalPage.tsx
//
// The frame the site's policy pages share: the page header, an "Updated" line, one reading column of short sections, each
// under its own heading, and a closing line. The first page to use it is Privacy (privacyPage); the others take the same
// frame, so every policy reads the same way.
import type { ReactNode } from 'react'
import { PageHero } from '@/components/PageHero'
import { formatDate } from '@/lib/format'
import { PAGES, pageTrail, type PageKey } from '@/lib/pageNames'

/** A link in a policy's running text: underlined, and broken across lines on a narrow phone when it is one long word. */
export const LEGAL_LINK = 'font-semibold text-ink underline underline-offset-4 [overflow-wrap:anywhere] hover:no-underline focus-visible:no-underline'

export interface LegalPageProps {
  page: PageKey
  /** The one line under the title. */
  subtitle: string
  /** The day the words last changed, YYYY-MM-DD. */
  updated: string
  /** The line that closes the page. */
  closing: ReactNode
  children: ReactNode
}

export function LegalPage({ page, subtitle, updated, closing, children }: LegalPageProps) {
  return (
    <div>
      <PageHero title={PAGES[page].name} trail={pageTrail(page)} subtitle={subtitle} />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <p data-slot="legal-updated" className="text-base text-ink-muted">Updated {formatDate(updated, { year: true, long: true })}</p>
        <div className="mt-7 space-y-7 text-base leading-relaxed text-ink">{children}</div>
        <p data-slot="legal-closing" className="mt-7 text-base leading-relaxed text-ink-muted">{closing}</p>
      </div>
    </div>
  )
}

/** One part of a policy: its heading and its paragraphs. */
export function LegalSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-2.5">
      <h2 id={id} className="text-xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}
