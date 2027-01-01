// src/pages/RecordsPage.tsx
//
// The association's records (recordsPage), three addresses on one reading
// view:
// - RecordsPage, /about/records: a search over every record, the bylaws and
//   the rules in force, and the minutes, treasurer's reports and amendments
//   year by year. #minutes, #treasurer and #amendments show one kind alone,
//   so an old link to the treasurer's reports still opens on them. Those who
//   manage the records do it in the part at its foot.
// - RecordPage, /about/records/:id: one record.
// - BylawsRecordPage, /about/bylaws: the bylaws in force and the tournament
//   rules.
// Nothing about any year is written here: it is all read from the records.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Download, Pencil, Search } from 'lucide-react'
import { canEditGovernance } from '@/areas/admin/roles'
import type { ApiGovernanceDocument } from '@/areas/governance/api'
import { GovernanceSections, type GovernanceSection } from '@/areas/governance/components/GovernanceDocuments'
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { RecordBody } from '@/areas/governance/components/RecordBody'
import { RecordFrame, type RecordPart } from '@/areas/governance/components/RecordFrame'
import { TournamentRules } from '@/areas/governance/components/TournamentRules'
import { YearByYear } from '@/areas/governance/components/YearByYear'
import { lastUpdatedWords, latestStamp } from '@/areas/governance/lastUpdated'
import { KIND_FILTERS, KIND_NAME, SHEET, type KindFilter } from '@/areas/governance/recordKinds'
import { matchParts, recordMatches, recordWords } from '@/areas/governance/recordSearch'
import { recordBlocks, recordParts, type RecordBlock } from '@/areas/governance/recordText'
import { searched, useRecords } from '@/areas/governance/useRecords'
import { LoadNotice } from '@/components/LoadNotice'
import { LoadingRows } from '@/components/layout/LoadingRows'
import type { TrailStep } from '@/components/PageSeal'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/auth-context'
import { usePageMeta, usePageTitle } from '@/hooks/usePageTitle'
import { PAGES, SECTION_STEPS, pageTrail } from '@/lib/pageNames'
import { safeHtml } from '@/lib/safeHtml'
import { cn } from '@/lib/utils'
import { BYLAWS_PATH, RECORDS_PATH, byNewest, currentBylaws, recordKind, recordPath, yearOf } from '@domain/governance/records'

type Doc = ApiGovernanceDocument

const MANAGED: readonly GovernanceSection[] = [
  { category: 'minutes', title: 'Meeting minutes' },
  { category: 'treasurer', title: "Treasurer's reports" },
  { category: 'bylaws', title: 'Bylaws and amendments' },
  { category: 'amendments', title: 'Proposed amendments' },
  { category: 'rules', title: 'Rules and policy documents' },
]

const H2 = 'text-xl font-bold text-ink'
const LINK_BUTTON = 'inline-flex min-h-11 items-center gap-2 rounded-md border border-field bg-card px-4 text-sm font-medium text-ink hover:bg-muted/30'

const blocksOf = (doc: Doc): RecordBlock[] => recordBlocks(safeHtml(doc.content), recordKind(doc) ?? 'rules')
/** The record's own file, when it has one at a plain https address. */
const fileOf = (doc: Doc): string | null => (doc.file_url && /^https:\/\/\S+$/i.test(doc.file_url) ? doc.file_url : null)

/** The part of the page the address names, brought into view once it has been drawn. */
function useHashPart(ready: boolean) {
  const { hash } = useLocation()
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView?.()
  }, [ready, hash])
}

export function RecordsPage() {
  usePageMeta('records')
  const { role, seats } = useAuth()
  // Admins, the President and the Secretary - Treasurer manage the records.
  const canEdit = canEditGovernance(role, seats)
  const { docs, failed, again } = useRecords()
  const { hash, key } = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState(() => searched.get(key) ?? '')
  // The type filter changes the entry's key, so the words are noted under each.
  useEffect(() => { searched.set(key, query) }, [key, query])
  const kind: KindFilter | null = KIND_FILTERS.find((f) => `#${f.kind}` === hash)?.kind ?? null
  const shown = useMemo(() => (docs ?? []).filter((d) => recordKind(d) !== null), [docs])
  const current = currentBylaws(shown)
  // The bylaws in force and the rules the board has posted stand above the years.
  const listed = shown.filter((d) => d !== current && recordKind(d) !== 'rules')
  const rules = shown.filter((d) => recordKind(d) === 'rules').sort(byNewest)
  const inKind = kind ? listed.filter((d) => recordKind(d) === kind) : listed
  const years = [...new Set(inKind.map(yearOf))].filter((y): y is number => y !== null).sort((a, b) => b - a)
  const searching = query.trim() !== ''
  useHashPart(docs !== null && !failed && kind === null && (hash !== '#manage' || canEdit))

  function goToYear(value: string) {
    const at = document.getElementById(`y${value}`)
    at?.scrollIntoView?.()
    at?.focus({ preventScroll: true })
  }

  const card = 'flex min-h-16 flex-col justify-center rounded-lg border border-t-[3px] border-t-lca-gold bg-card px-3.5 py-3 leading-snug font-semibold text-ink shadow-sm hover:underline'
  return (
    <GovLayout page="records" title={PAGES.records.name} subtitle="Bylaws, rules, minutes and treasurer’s reports" updated={docs || failed ? lastUpdatedWords(latestStamp(shown.map((d) => d.created_at))) : null}>
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-14">
        <div>
          <label htmlFor="records-search" className="sr-only">Search all records</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-ink" />
            <Input id="records-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all records" autoComplete="off" className="h-12 border-field bg-card pl-11 text-base" />
          </div>
          <div role="group" aria-label="Show" className="mt-3 flex flex-wrap gap-2 lg:flex-col">
            {[{ kind: null, label: 'All years' } as const, ...KIND_FILTERS].map((f) => {
              const count = f.kind ? listed.filter((d) => recordKind(d) === f.kind).length : null
              return (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={kind === f.kind}
                  onClick={() => navigate({ hash: f.kind ?? '' }, { replace: true })}
                  className={cn('min-h-11 rounded-full border px-3.5 text-left text-sm font-medium lg:rounded-md', kind === f.kind ? 'border-brand-navy bg-brand-navy text-white underline underline-offset-4 dark:border-lca-gold' : 'border-field bg-card text-ink')}
                >
                  {f.label}{docs && count !== null ? ` ${count}` : ''}
                </button>
              )
            })}
          </div>
          <section aria-labelledby="in-force" className="mt-6">
            <h2 id="in-force" className={H2}>In force today</h2>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 lg:grid-cols-1">
              <Link to={BYLAWS_PATH} className={card}>Bylaws{current && yearOf(current) ? <span className="text-sm font-normal text-muted-foreground">Adopted {yearOf(current)}</span> : null}</Link>
              <Link to={`${BYLAWS_PATH}#tournament-rules`} className={card}>Tournament rules<span className="text-sm font-normal text-muted-foreground">Devices, conduct, appeals</span></Link>
              {rules.map((doc) => <Link key={doc.id} to={recordPath(doc, current)} className={card}>{doc.title}</Link>)}
            </div>
          </section>
        </div>

        <section aria-labelledby="records-list" className="mt-8 min-h-[30rem] lg:mt-0">
          {failed ? (
            <LoadNotice alert words="The records could not be loaded. Check your connection and try again." onRetry={again} />
          ) : docs === null ? (
            <><p role="status" className="sr-only">Loading the records…</p><LoadingRows count={8} rowClass="h-16" /></>
          ) : searching ? (
            <SearchResults docs={shown.filter((d) => d === current || kind === null || recordKind(d) === kind)} query={query} current={current} />
          ) : (
            <>
              <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
                <h2 id="records-list" className={H2}>Year by year</h2>
                {years.length > 1 && (
                  <select aria-label="Go to year" value="" onChange={(e) => goToYear(e.target.value)} className="min-h-11 rounded-md border border-field bg-card px-2.5 text-sm font-medium text-ink">
                    <option value="" disabled>Go to year</option>
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                )}
              </div>
              {inKind.length === 0 ? <p className="text-sm text-muted-foreground">No records are posted here yet.</p> : <YearByYear docs={inKind} current={current} />}
            </>
          )}
        </section>
      </div>

      {canEdit && (
        <section id="manage" aria-labelledby="manage-records" className="mt-12 scroll-mt-24 space-y-8 rounded-xl border border-dashed border-field p-4 sm:p-6">
          <div>
            <h2 id="manage-records" className={H2}>Manage the records</h2>
            <p className="mt-1 text-sm text-muted-foreground">Add, edit or delete a record here. To offer a PDF, give its https link as the PDF address.</p>
          </div>
          <GovernanceSections sections={MANAGED} isAdmin onChanged={again} />
        </section>
      )}
    </GovLayout>
  )
}

function SearchResults({ docs, query, current }: { docs: readonly Doc[]; query: string; current: Doc | null }) {
  const read = useMemo(() => docs.map((doc) => ({ doc, words: recordWords(blocksOf(doc)) })), [docs])
  const found = read.filter(({ doc, words }) => recordMatches(doc.title, words, query)).sort((a, b) => byNewest(a.doc, b.doc))
  return (
    <>
      <h2 id="records-list" className={H2}>Search results</h2>
      <p role="status" className="mt-1 text-sm text-muted-foreground">{found.length === 0 ? 'No record has those words.' : `${found.length} ${found.length === 1 ? 'record has' : 'records have'} those words.`}</p>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {found.map(({ doc, words }) => (
          <li key={doc.id} className="py-3.5">
            <h3><Link to={recordPath(doc, current)} className="inline-flex min-h-11 items-center text-base font-semibold text-ink underline underline-offset-4">{doc.title}</Link></h3>
            <p className="text-sm leading-relaxed text-ink">{matchParts(words, query).map((part, i) => (part.hit ? <mark key={i} className="font-semibold underline">{part.text}</mark> : <span key={i}>{part.text}</span>))}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

const RECORDS_STEP: TrailStep = { label: PAGES.records.name, to: RECORDS_PATH }

/** The day of a record, when its own words give the same day: many older records carry only a stand-in date. */
function statedDay(doc: Doc, words: string): string | null {
  const at = /^(\d{4})-(\d{2})-(\d{2})$/.exec(doc.doc_date ?? '')
  if (!at) return null
  const day = new Date(Date.UTC(Number(at[1]), Number(at[2]) - 1, Number(at[3]))).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })
  return words.includes(day) ? day : null
}

/** What a page says while the records are on their way, or when they did not come; null once they are here. */
function wait(state: ReturnType<typeof useRecords>): ReactNode {
  if (state.failed) return <LoadNotice alert words="The record could not be loaded. Check your connection and try again." onRetry={state.again} />
  if (state.docs === null) return <div className="min-h-[40rem]"><p role="status" className="sr-only">Loading the record…</p><LoadingRows count={5} rowClass="h-24" /></div>
  return null
}

export function RecordPage() {
  const { id = '' } = useParams()
  const state = useRecords()
  const { role, seats } = useAuth()
  const canEdit = canEditGovernance(role, seats)
  const docs = state.docs ?? []
  const doc = docs.find((d) => d.id === id && recordKind(d) !== null) ?? null
  const blocks = useMemo(() => (doc ? blocksOf(doc) : []), [doc])
  const waiting = wait(state)
  const title = doc?.title ?? (waiting ? PAGES.records.name : 'Record not found')
  usePageTitle(title)
  useHashPart(doc !== null)
  const current = currentBylaws(docs)
  if (doc && doc === current) return <Navigate to={BYLAWS_PATH} replace />

  const trail: TrailStep[] = [{ label: PAGES.home.name, to: '/' }, SECTION_STEPS.about, RECORDS_STEP, { label: title }]
  if (waiting || !doc) {
    return (
      <RecordFrame title={title} trail={trail} parts={[]}>
        {waiting ?? <p className="text-base text-ink">No record is posted at this address. <Link to={RECORDS_PATH} className="font-medium underline underline-offset-4">See all records</Link></p>}
      </RecordFrame>
    )
  }
  const kin = docs.filter((d) => recordKind(d) === recordKind(doc) && d !== current).sort(byNewest)
  const at = kin.indexOf(doc)
  const file = fileOf(doc)
  const near = (other: Doc | undefined, word: string) =>
    other ? <Link to={recordPath(other, current)} className={`${LINK_BUTTON} justify-center`}>{word}: {yearOf(other) ?? other.title}</Link> : <span />
  return (
    <RecordFrame
      title={doc.title}
      subtitle={statedDay(doc, recordWords(blocks)) ?? undefined}
      trail={trail}
      parts={recordParts(blocks)}
      after={
        <>
          {kin.length > 1 && <nav aria-label={`Other records: ${KIND_NAME[recordKind(doc)!]}`} className="mt-7 grid grid-cols-2 gap-2.5">{near(kin[at + 1], 'Earlier')}{near(kin[at - 1], 'Later')}</nav>}
          {canEdit && <p className="mt-4"><Link to={`${RECORDS_PATH}#manage`} className={LINK_BUTTON}><Pencil aria-hidden="true" className="size-4" />Edit in Manage the records</Link></p>}
        </>
      }
    >
      <article className={SHEET}>
        {file && <p className="mb-5 print:hidden"><FileLink href={file} words="Open the file" /></p>}
        {blocks.length > 0 ? <RecordBody blocks={blocks} /> : !file && <p className="text-base text-ink">The words of this record are not posted yet.</p>}
      </article>
    </RecordFrame>
  )
}

function FileLink({ href, words }: { href: string; words: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_BUTTON}><Download aria-hidden="true" className="size-4" />{words}<span className="sr-only"> (opens in a new tab)</span></a>
}

export function BylawsRecordPage() {
  usePageMeta('bylaws')
  const state = useRecords()
  const docs = state.docs ?? []
  const current = currentBylaws(docs)
  const blocks = useMemo(() => (current ? blocksOf(current) : []), [current])
  const waiting = wait(state)
  useHashPart(state.docs !== null || state.failed)
  const amendments = docs.filter((d) => recordKind(d) === 'amendments').sort(byNewest)
  const rules = docs.filter((d) => recordKind(d) === 'rules').sort(byNewest)
  const year = current && yearOf(current)
  const latest = amendments[0] ? yearOf(amendments[0]) : null
  const file = current && fileOf(current)
  const parts: RecordPart[] = [
    ...recordParts(blocks),
    ...(rules.length > 0 ? [{ id: 'rules', label: 'Rules and policies' }] : []),
    { id: 'tournament-rules', label: 'Tournament rules' },
    ...(amendments.length > 0 ? [{ id: 'amendments', label: 'Amendments by year' }] : []),
  ]
  const list = (found: readonly Doc[]) => <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">{found.map((d) => <li key={d.id}><Link to={recordPath(d, current)} className="flex min-h-11 items-center text-base font-medium text-ink underline underline-offset-4">{d.title}</Link></li>)}</ul>
  return (
    <RecordFrame title={PAGES.bylaws.name} subtitle={current && year ? `Bylaws adopted ${year}` : undefined} trail={[...pageTrail('bylaws')!.slice(0, -1), RECORDS_STEP, { label: PAGES.bylaws.name }]} parts={parts}>
      <div className="space-y-6">
        {waiting}
        {current && (
          <section id="bylaws" aria-labelledby="current-bylaws" className={`${SHEET} scroll-mt-24`}>
            <h2 id="current-bylaws" className="text-2xl font-bold text-ink">{current.title}</h2>
            {latest && latest > (year ?? 0) ? <p className="mt-1 text-sm text-muted-foreground">Amended through {latest}.</p> : null}
            {blocks.length > 0 && <p className="mt-2 text-sm text-muted-foreground print:hidden" data-slot="bylaws-initials">Where the bylaws name the national federation by its older initials, they mean US Chess.</p>}
            {file && <p className="mt-4 print:hidden"><FileLink href={file} words="Download the bylaws (PDF)" /></p>}
            <div className="mt-6"><RecordBody blocks={blocks} top={3} /></div>
          </section>
        )}
        {!waiting && !current && <p className="text-base text-muted-foreground">The bylaws are not posted here yet.</p>}
        {rules.length > 0 && <section id="rules" aria-labelledby="rules-posted" className={`${SHEET} scroll-mt-24 print:hidden`}><h2 id="rules-posted" className={H2}>Rules and policies</h2>{list(rules)}</section>}
        <section id="tournament-rules" className={`${SHEET} scroll-mt-24 space-y-5 text-base leading-relaxed text-ink`}>
          <TournamentRules first="mb-2 text-2xl font-bold text-ink" rest="mb-1 text-base font-semibold text-ink" />
        </section>
        {amendments.length > 0 && (
          <section id="amendments" aria-labelledby="amendments-by-year" className={`${SHEET} scroll-mt-24 print:hidden`}>
            <h2 id="amendments-by-year" className={H2}>Amendments by year</h2>
            <p className="mt-1 text-sm text-muted-foreground">Resolutions passed at membership meetings, newest first, including items from before the current bylaws. The bylaws above are the version to follow.</p>
            {list(amendments)}
          </section>
        )}
      </div>
    </RecordFrame>
  )
}
