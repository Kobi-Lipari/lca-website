// src/areas/governance/components/RecordFrame.tsx
//
// The reading view every record shares: the About pages' tabs, the parts of the record beside it on
// a wide screen and in a list that opens on a phone, a Print button, and the
// record on one sheet. On paper the sheet is all there is, under the
// record's name; the site's header, footer and controls are left out.
import type { ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { AboutTabs } from '@/areas/governance/components/AboutTabs'
import { PageHero } from '@/components/PageHero'
import type { TrailStep } from '@/components/PageSeal'
import { Button } from '@/components/ui/button'

export interface RecordPart { id: string; label: string }

const PART_LINK = 'flex min-h-11 items-center border-t border-border py-1.5 text-sm leading-snug text-ink hover:underline'

function Parts({ parts }: { parts: readonly RecordPart[] }) {
  return <ul>{parts.map((part) => <li key={part.id}><a href={`#${part.id}`} className={PART_LINK}>{part.label}</a></li>)}</ul>
}

export function RecordFrame({ title, subtitle, trail, parts, children, after }: {
  title: string
  subtitle?: string | null
  trail: readonly TrailStep[]
  parts: readonly RecordPart[]
  children: ReactNode
  /** What stands under the sheet and is never printed. */
  after?: ReactNode
}) {
  return (
    <div>
      <PageHero photo="about" title={title} subtitle={subtitle ?? undefined} trail={trail} className="print:hidden" />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8 print:max-w-none print:p-0">
        <div className="print:hidden"><AboutTabs /></div>
        <div className="hidden print:block">
          <p className="text-sm">Louisiana Chess Association</p>
          <p className="mb-4 border-b-2 border-lca-gold pb-2 [font-family:var(--font-fraunces,Georgia,serif)] text-2xl font-bold">{title}</p>
        </div>
        <div className={parts.length > 0 ? 'lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-11' : 'mx-auto max-w-3xl print:max-w-none'}>
          {parts.length > 0 && (
            <nav aria-label="In this record" className="sticky top-24 hidden max-h-[calc(100vh-7rem)] self-start overflow-y-auto lg:block print:hidden">
              <p className="mb-2 text-sm font-semibold text-ink">In this record</p>
              <Parts parts={parts} />
            </nav>
          )}
          <div className="min-w-0 max-w-3xl print:max-w-none">
            <div className="mb-4 flex items-start justify-end gap-2.5 print:hidden">
              {parts.length > 0 && (
                <details className="group min-w-0 flex-1 rounded-md border border-field bg-card px-3.5 lg:hidden">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    In this record ({parts.length})
                    <span aria-hidden="true" className="mr-1 size-2 flex-none -translate-y-0.5 rotate-45 border-r-2 border-b-2 border-gold-ink group-open:translate-y-0.5 group-open:rotate-[225deg]" />
                  </summary>
                  <nav aria-label="Parts of this record"><Parts parts={parts} /></nav>
                </details>
              )}
              <Button type="button" variant="outline" className="min-h-11 border-field bg-card" onClick={() => window.print()}><Printer aria-hidden="true" className="mr-1.5 size-4" />Print</Button>
            </div>
            {children}
            {after && <div className="print:hidden">{after}</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
