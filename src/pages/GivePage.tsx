// src/pages/GivePage.tsx
//
// /give (WS12), shown while newMembership is on: one plain page and one form.
// No goals, bars or totals, no name or email asked, nothing about taxes.
import { recordsHome, reportHref } from '@/lib/recordLinks'
import { FEATURES } from '@/lib/features'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHero } from '@/components/PageHero'
import { GiveForm } from '@/areas/membership/components/GiveForm'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/areas/governance/api'
import { newestTreasurerReport } from '@/areas/membership/treasurerReport'
import { usePageMeta } from '@/hooks/usePageTitle'
import { GIVE_DEFAULT_AMOUNT, GIVE_MAX, GIVE_MIN } from '@domain/membership/give'

const CONTACT = 'info@louisianachess.org'

/** The amount a cancelled checkout carried back, when it is one the form can show. */
function keptAmount(raw: string | null): number {
  const n = Number(raw)
  return Number.isInteger(n) && n >= GIVE_MIN && n <= GIVE_MAX ? n : GIVE_DEFAULT_AMOUNT
}

export function GivePage() {
  usePageMeta('give')
  const [params] = useSearchParams()
  const cancelled = params.get('cancelled') === '1'
  const amount = keptAmount(params.get('amount'))
  const [report, setReport] = useState<ApiGovernanceDocument | null>(null)

  useEffect(() => {
    let live = true
    getGovernanceDocuments('treasurer')
      .then((docs) => { if (live) setReport(newestTreasurerReport(docs)) })
      .catch(() => { /* The plain line is the fallback. */ })
    return () => { live = false }
  }, [])

  return (
    <div>
      <PageHero title="Donate to Louisiana chess" trail={[{ label: 'Home', to: '/' }, { label: 'Donate' }]} />
      {/* The reading column starts where the title does. */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <div className="max-w-2xl">
      <p className="text-muted-foreground">
        Most people support LCA by joining and playing: dues and entry fees pay for nearly everything a volunteer board
        and 300+ members do. If you&rsquo;d like to give beyond that, this is the place, and thank you.
      </p>

      {/* Always in the layout, so a return from a cancelled checkout moves nothing. */}
      <p role="status" className="mt-4 min-h-6 text-sm font-medium text-ink">
        {cancelled ? 'Nothing was charged. Try again when you’re ready.' : ''}
      </p>

      <div className="mt-2">
        {/* The key makes the form start again on the amount a cancelled checkout carried back. */}
        <GiveForm key={`${cancelled}-${amount}`} initialAmount={cancelled ? amount : GIVE_DEFAULT_AMOUNT} />
      </div>

      <section aria-labelledby="where-money" className="mt-10">
        <h2 id="where-money" className="text-xl font-bold text-ink">Where the money goes</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {report ? (
            <Link to={reportHref(report)} className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2">
              The figures are in the treasurer&rsquo;s report{report.year ? `, ${report.year}` : ''} &rarr;
            </Link>
          ) : (
            <>The treasurer publishes a report after each fiscal year; the latest is on the <Link to={FEATURES.recordsPage ? reportHref() : recordsHome().path} className="font-medium text-ink underline underline-offset-2">{recordsHome().name} page</Link>.</>
          )}
        </p>
      </section>

      <section aria-labelledby="most-help" className="mt-8">
        <h2 id="most-help" className="text-xl font-bold text-ink">Most help isn&rsquo;t money</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
          <li><Link to="/membership" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2">Join LCA</Link></li>
          <li><Link to="/tournaments" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2">Enter a tournament</Link></li>
          <li className="flex min-h-11 items-center">Bring someone to club night</li>
          {/* The words and the address are one run of text, so they wrap together and line up with the rows above. */}
          <li className="flex min-h-11 items-center"><span>Volunteer at a scholastic event: write to&nbsp;<a href={`mailto:${CONTACT}`} className="font-medium text-ink underline underline-offset-2">{CONTACT}</a></span></li>
        </ul>
      </section>
      </div>
      </div>
    </div>
  )
}
