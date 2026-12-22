// src/pages/AboutPage.tsx
import { Link } from 'react-router-dom'
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { HistoryStrip } from '@/areas/governance/components/HistoryStrip'
import { RecordsList } from '@/areas/governance/components/RecordsList'
import { updatedLine, useLastStamp } from '@/areas/governance/useLastUpdated'
import { LcaLogo } from '@/components/LcaLogo'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useHeritageOrnaments } from '@/contexts/heritage-layout'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { FEATURES } from '@/lib/features'

/** The official logo in its frame. */
const LOGO = (
  <div data-slot="lca-logo-mat" className="w-fit rounded-xl border border-hairline bg-surface p-3">
    <LcaLogo width={160} height={160} />
  </div>
)

const WHO_WE_ARE = (
  <>
    <h2 className="mb-3 text-xl font-bold text-ink">Who we are</h2>
    <p>The Louisiana Chess Association (LCA) is the official state chess organization for Louisiana, affiliated with US Chess, the national chess federation. It serves chess players of all ages and skill levels across the state.</p>
  </>
)

export function AboutPage() {
  usePageMeta('about')
  // In the heritage layout, under the new look, a thick-thin rule sets the page's words apart from its call to join.
  const ornaments = useHeritageOrnaments()
  const stamp = useLastStamp(FEATURES.newAbout ? ['bylaws', 'rules', 'minutes', 'treasurer'] : null)
  return (
    <GovLayout page="about" title={PAGES.about.name} subtitle="The Louisiana Chess Association" updated={updatedLine(FEATURES.newAbout, stamp)}>
      <div className="space-y-8 text-base leading-relaxed text-ink">
        {/* Under the new look the official logo stands with the page's words (decision
            D1 gives it the About and history pages), framed on the surface:
            white, and cream in the heritage look. With the page header seal on,
            the same logo already sits on the plate in the hero right above, so
            the page draws it once, there; with quietHeader on there is no plate,
            and the logo stands beside "Who we are" from 640 pixels and over it on
            a phone: the page that says who the association is, and with the footer
            one of the logo's two places. */}
        {FEATURES.newLook && !FEATURES.pageHeaderSeal && LOGO}
        {FEATURES.newLook && FEATURES.pageHeaderSeal && FEATURES.quietHeader ? (
          <div>
            <div className="flex flex-col gap-5 sm:flex-row-reverse sm:items-center sm:justify-between sm:gap-10">
              <div className="flex-none">{LOGO}</div>
              <div className="min-w-0">{WHO_WE_ARE}</div>
            </div>
            <HistoryStrip />
          </div>
        ) : (
          <div>
            {WHO_WE_ARE}
            <HistoryStrip />
          </div>
        )}
        <div>
          <h2 className="mb-3 text-xl font-bold text-ink">Our mission</h2>
          <p>The LCA promotes and develops chess throughout Louisiana through sanctioned tournaments, club support, scholastic outreach, and community building. We believe chess is for everyone, beginners and grandmasters alike.</p>
        </div>
        <div>
          <h2 className="mb-3 text-xl font-bold text-ink">What we do</h2>
          <ul className="ml-4 list-disc space-y-2">
            <li>Sanction and organize US Chess rated tournaments across Louisiana</li>
            <li>Support affiliated chess clubs in 5 regions statewide</li>
            <li>Promote scholastic chess in schools, kindergarten through grade 12</li>
            <li>Maintain official ratings and membership records</li>
            <li>Represent Louisiana in national US Chess governance</li>
          </ul>
        </div>
        {ornaments && <ThickThinRule />}
        <div className="rounded-xl border-[3px] border-lca-gold bg-brand-navy p-6 text-white">
          <h3 className="mb-2 font-semibold">Get involved</h3>
          <p className="text-sm text-white/65">Whether you want to play in tournaments, join a club, or help grow chess in Louisiana, we'd love to have you.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/membership" className="rounded-md bg-lca-gold px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-lca-gold/90">Join LCA</Link>
            <Link to="/contact" className="rounded-md border border-white/25 px-4 py-2 text-sm text-white hover:bg-white/10">Contact us</Link>
          </div>
        </div>
        <div>
          <h2 className="mb-3 text-xl font-bold text-ink">US Chess affiliation</h2>
          <p>The LCA is a US Chess affiliated state organization. All LCA-sanctioned tournaments count toward US Chess national ratings. LCA members in good standing are eligible to participate in national US Chess events.</p>
        </div>
        {FEATURES.newAbout && <RecordsList />}
      </div>
    </GovLayout>
  )
}