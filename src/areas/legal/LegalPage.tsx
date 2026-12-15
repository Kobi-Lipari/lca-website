// src/areas/legal/LegalPage.tsx
//
// The frame the Privacy, Terms and Accessibility pages share (legalPages): the hero, an "Updated <date>" line, and one
// reading column of sections, each under its own heading. Body text is 16 pixels, every link is a 44 pixel target.
import type { ReactNode } from 'react'
import { PageHero } from '@/components/PageHero'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDate } from '@/lib/format'
import { LEGAL_UPDATED, type LegalPageName } from '@/areas/legal/legalDates'

/** A link in the running text: underlined, and a 44 pixel target on its own line of text. */
export const LEGAL_LINK = 'inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4 hover:no-underline focus-visible:no-underline'

/** "Updated December 15, 2026". */
export function updatedWords(name: LegalPageName): string {
  return `Updated ${formatDate(LEGAL_UPDATED[name], { year: true, long: true })}`
}

export function LegalPage({ name, title, subtitle, children }: { name: LegalPageName; title: string; subtitle: string; children: ReactNode }) {
  usePageTitle(title)
  return (
    <div>
      <PageHero title={title} trail={[{ label: 'Home', to: '/' }, { label: title }]} subtitle={subtitle} />
      <section className="mx-auto max-w-3xl px-6 py-10">
        <p data-slot="legal-updated" className="text-base font-semibold text-ink">{updatedWords(name)}</p>
        <div className="mt-6 space-y-8 text-base leading-relaxed text-ink">{children}</div>
      </section>
    </div>
  )
}

/** One section: a heading and its paragraphs and lists. */
export function LegalSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}

/** A bulleted list in the reading column. */
export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-6">{children}</ul>
}
