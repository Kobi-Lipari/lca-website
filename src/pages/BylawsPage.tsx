// src/pages/BylawsPage.tsx
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
import { CurrentBylaws } from '@/areas/governance/components/CurrentBylaws'
import { BylawsReader } from '@/areas/governance/components/BylawsReader'
import { BylawsRecordPage } from '@/pages/RecordsPage'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useAuth } from '@/contexts/auth-context'
import { useHeritageOrnaments } from '@/contexts/heritage-layout'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { updatedLine, useLastStamp } from '@/areas/governance/useLastUpdated'
import { FEATURES } from '@/lib/features'
import { GlossaryLink } from '@/areas/glossary'
import { canEditGovernance } from '@/areas/admin/roles'

// With governanceTidy on the current bylaws and the amendments are drawn by CurrentBylaws; the rules documents keep their list.
const TIDY_SECTIONS: readonly GovernanceSection[] = [{ category: 'rules', title: 'Rules & policy documents' }]
// An editor still reaches every bylaws document, to add, edit or delete one, here.
const TIDY_MANAGE: readonly GovernanceSection[] = [
  { category: 'bylaws', title: 'Bylaws documents' },
  { category: 'amendments', title: 'Proposed amendments' },
]

const BYLAWS_SECTIONS: readonly GovernanceSection[] = [
  { category: 'amendments', title: 'Proposed amendments' },
  { category: 'bylaws', title: 'Bylaws documents' },
  { category: 'rules', title: 'Rules & policy documents' },
]

/** With recordsPage on, the bylaws and the rules on the records' reading view (src/pages/RecordsPage.tsx). */
export function BylawsPage() {
  return FEATURES.recordsPage && FEATURES.newAbout ? <BylawsRecordPage /> : <BylawsAndRules />
}

function BylawsAndRules() {
  usePageMeta('bylaws')
  const { role, seats } = useAuth()
  // Admins, the President and the Secretary - Treasurer manage these documents.
  const isAdmin = canEditGovernance(role, seats)
  // In the heritage layout, under the new look, a thick-thin rule parts each list of documents from the next, and from the rules.
  const ornaments = useHeritageOrnaments()
  const stamp = useLastStamp(FEATURES.newAbout ? ['bylaws', 'rules', 'amendments'] : null)

  return (
    <GovLayout
      page="bylaws"
      title={PAGES.bylaws.name}
      subtitle="The LCA constitution, amendments, and tournament rules"
      updated={updatedLine(FEATURES.newAbout, stamp)}
    >
      {FEATURES.newAbout ? (
        <BylawsReader isAdmin={isAdmin} />
      ) : (
      <div className="space-y-8">
        {/* RulesPage was retired; its document category lives on here so the
            board can still publish rules/policy documents when they exist.
            An empty list never opens the page above a filled one (decision 119). */}
        {FEATURES.governanceTidy ? (
          <>
            <CurrentBylaws />
            <GovernanceSections sections={TIDY_SECTIONS} isAdmin={isAdmin} layout="preview" between={ornaments ? <ThickThinRule /> : null} />
            {isAdmin && (
              <section aria-labelledby="manage-bylaws" className="space-y-3 rounded-xl border border-dashed p-4">
                <h2 id="manage-bylaws" className="text-base font-bold text-ink">Manage bylaws documents</h2>
                <p className="text-sm text-muted-foreground">To offer a PDF download, first host the PDF somewhere that gives it an https link, then edit the current bylaws document and fill in its PDF address with that link. With no PDF address there is no download button.</p>
                <GovernanceSections sections={TIDY_MANAGE} isAdmin layout="preview" />
              </section>
            )}
          </>
        ) : (
          <GovernanceSections
            sections={BYLAWS_SECTIONS}
            isAdmin={isAdmin}
            layout="preview"
            between={ornaments ? <ThickThinRule /> : null}
          />
        )}
        {ornaments && <ThickThinRule />}

        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <div>
            <h2 className="mb-2 text-base font-bold text-ink">Tournament rules</h2>
            <p>All <GlossaryLink id="sanctioned">LCA-sanctioned</GlossaryLink> tournaments are run under the US Chess Official Rules of Chess. The time control (how much time each player gets), how players are paired, and how ties are broken are listed on each tournament's page.</p>
          </div>
          <div>
            <h2 className="mb-2 text-base font-bold text-ink">Electronic devices</h2>
            <p>Electronic devices capable of chess analysis must be turned off and stored out of reach during play. Violation may result in forfeiture of the game.</p>
          </div>
          <div>
            <h2 className="mb-2 text-base font-bold text-ink">Code of conduct</h2>
            <p>All participants are expected to behave respectfully toward opponents, directors, and spectators. Unsportsmanlike conduct may result in removal from the tournament without refund.</p>
          </div>
          <div>
            <h2 className="mb-2 text-base font-bold text-ink">Appeals</h2>
            <p>Rulings by the tournament director may be appealed to the appeals committee. Appeals must be submitted in writing within 30 minutes of the disputed ruling.</p>
          </div>
        </div>
      </div>
      )}
    </GovLayout>
  )
}
