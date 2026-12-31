// src/areas/governance/components/BylawsReader.tsx
//
// The Bylaws & rules reader (WS14): a contents rail on the left, the text in
// the middle (the reader's column), the change log on the right, and on a
// phone a pinned bar that opens a sheet holding the contents, the change log
// and the PDF. The tournament rules read in the same column.
import { useCallback, useEffect, useState } from 'react'
import { GlossaryLink } from '@/areas/glossary'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
import { CurrentBylaws } from '@/areas/governance/components/CurrentBylaws'
import type { Article } from '@/areas/governance/articleHeadings'
import { FEATURES } from '@/lib/features'
import { ChangeLog } from '@/areas/governance/components/ChangeLog'
import { useAmendments } from '@/areas/governance/useLastUpdated'
import { ContentsRail, type ContentsItem } from '@/areas/governance/components/ContentsRail'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useHeritageHook, useHeritageOrnaments } from '@/contexts/heritage-layout'
import { getGovernanceDocuments } from '@/lib/api'

const items = (): readonly ContentsItem[] => [
  { id: 'bylaws', label: 'Bylaws' },
  { id: 'amendments', label: FEATURES.governanceTidy ? 'Resolutions' : 'Proposed amendments' },
  { id: 'rules', label: 'Rules and policies' },
  { id: 'tournament-rules', label: 'Tournament rules' },
  { id: 'change-log', label: 'Change log' },
]

const SECTIONS: readonly GovernanceSection[] = [
  { category: 'bylaws', title: 'Bylaws documents' },
  { category: 'amendments', title: 'Proposed amendments' },
  { category: 'rules', title: 'Rules and policy documents' },
]

// With governanceTidy on the current bylaws and the amendments are drawn by CurrentBylaws; the rules documents keep their list.
const TIDY_SECTIONS: readonly GovernanceSection[] = [{ category: 'rules', title: 'Rules and policy documents' }]
const TIDY_MANAGE: readonly GovernanceSection[] = [
  { category: 'bylaws', title: 'Bylaws documents' },
  { category: 'amendments', title: 'Proposed amendments' },
]

const RULES = [
  { title: 'Tournament rules', text: <>All <GlossaryLink id="sanctioned">LCA-sanctioned</GlossaryLink> tournaments are run under the US Chess Official Rules of Chess. The time control (how much time each player gets), how players are paired, and how ties are broken are listed on each tournament's page.</> },
  { title: 'Electronic devices', text: 'Electronic devices capable of chess analysis must be turned off and stored out of reach during play. Violation may result in forfeiture of the game.' },
  { title: 'Code of conduct', text: 'All participants are expected to behave respectfully toward opponents, directors, and spectators. Unsportsmanlike conduct may result in removal from the tournament without refund.' },
  { title: 'Appeals', text: 'Rulings by the tournament director may be appealed to the appeals committee. Appeals must be submitted in writing within 30 minutes of the disputed ruling.' },
]

export function BylawsReader({ isAdmin }: { isAdmin: boolean }) {
  const hook = useHeritageHook()
  const ornaments = useHeritageOrnaments()
  const amendments = useAmendments()
  // With nothing to show, the change log and the rules documents are left out, their contents links with them. A list
  // that could not be read still says so, and an admin still sees the empty rules list, to add to it.
  const [rulesCount, setRulesCount] = useState<number | undefined>(undefined)
  const onCounts = useCallback((counts: Partial<Record<string, number>>) => setRulesCount(counts.rules), [])
  const hasLog = !(Array.isArray(amendments) && amendments.length === 0)
  const [articles, setArticles] = useState<Article[]>([])
  const shownItems = items()
    .filter((item) => (item.id !== 'change-log' || hasLog) && (item.id !== 'rules' || isAdmin || rulesCount !== 0))
    .flatMap((item) => (item.id === 'bylaws' ? [item, ...articles.map((a) => ({ ...a, sub: true }))] : [item]))
  const [pdf, setPdf] = useState<{ href: string; label: string } | null>(null)
  useEffect(() => {
    let live = true
    getGovernanceDocuments('bylaws').then((docs) => {
      const file = docs.find((d) => d.file_url)
      if (live && file?.file_url) setPdf({ href: file.file_url, label: 'Bylaws as a PDF' })
    }, () => {})
    return () => { live = false }
  }, [])
  return (
    <div className="lg:flex lg:gap-8">
      <ContentsRail items={shownItems} pdf={pdf}>
        {hasLog && <ChangeLog docs={amendments} headingId="sheet-change-log" />}
      </ContentsRail>
      <div data-heritage={hook('reader')} className="min-w-0 flex-1 space-y-10 pt-4 lg:pt-0">
        {/* The three lists load together under one line, so the page holds its height while they do. */}
        <div className="min-h-[48rem] space-y-8">
          {FEATURES.governanceTidy ? (
            <>
              <CurrentBylaws onArticles={setArticles} />
              <GovernanceSections sections={TIDY_SECTIONS} isAdmin={isAdmin} layout="preview" idOf={(category) => category} between={ornaments ? <ThickThinRule /> : null} hideEmpty onCounts={onCounts} />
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
            sections={SECTIONS}
            isAdmin={isAdmin}
            layout="preview"
            idOf={(category) => category}
            between={ornaments ? <ThickThinRule /> : null}
            hideEmpty
            onCounts={onCounts}
          />
          )}
        </div>
        {ornaments && <ThickThinRule />}
        <section id="tournament-rules" className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          {RULES.map((r, i) => (
            <div key={r.title}>
              {i === 0 ? <h2 className="mb-2 text-base font-bold text-ink">{r.title}</h2> : <h3 className="mb-2 text-base font-bold text-ink">{r.title}</h3>}
              <p>{r.text}</p>
            </div>
          ))}
        </section>
      </div>
      {hasLog && (
        <aside className="mt-10 hidden w-56 flex-shrink-0 lg:mt-0 lg:block" aria-label="Change log">
          <div id="change-log" className="sticky top-24"><ChangeLog docs={amendments} /></div>
        </aside>
      )}
    </div>
  )
}
