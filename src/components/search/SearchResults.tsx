// src/components/search/SearchResults.tsx
//
// The rows of a search, drawn two ways (WS02 step 10):
//
// - ResultsListbox, under a combobox (the panel and the home box): a
//   listbox of the groups, each group an ARIA group named by its heading and
//   each row an option the combobox's input points at with
//   aria-activedescendant, so the focus never leaves the input. A row is
//   44 pixels high at least. The row the arrow keys are on has the muted
//   ground and a 2px ring in the surface's focus colour, inside the row.
// - ResultsLinks, on /search: the same groups as headings and lists of real
//   links, which a visitor reads, tabs through and opens in a new tab like
//   any other.
//
// Every row says what it is in words: a tag (StatusBadge's status path, in
// words beside its colour) and a meta line (a date with its weekday, a
// city). A row that leaves the site says so with the ↗ mark and a screen
// reader hears "opens another site".
import { Link } from 'react-router-dom'
import { StatusBadge, type BadgeStatus } from '@/components/StatusBadge'
import { leavesSite, optionId, type FlatRow, type ResultGroup, type ResultItem } from '@/components/search/searchModel'
import { cn } from '@/lib/utils'

/** The tag's status: the server's tone, with a final result drawn as a closed one (grey, in its own words). */
const TAG_STATUS = { open: 'open', soon: 'soon', closed: 'closed', partner: 'partner', lca: 'lca', final: 'closed' } as const satisfies Record<NonNullable<ResultItem['tag']>['tone'], BadgeStatus>

function RowBody({ item }: { item: ResultItem }) {
  const external = leavesSite(item)
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium text-ink">
          {item.title}
          {external && item.tag === undefined && <span aria-hidden="true"> ↗</span>}
        </span>
        {item.meta && <span className="truncate text-[13px] text-ink-muted">{item.meta}</span>}
      </span>
      {item.tag && (
        // `contents` draws no box; the class names the row's light ground for the gold guard.
        <span className="contents bg-raised">
          <StatusBadge status={TAG_STATUS[item.tag.tone]} on="light">
            {item.tag.label}
          </StatusBadge>
        </span>
      )}
      {external && <span className="sr-only">, opens another site</span>}
    </>
  )
}

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left'

export interface ListboxProps {
  readonly id: string
  readonly groups: readonly ResultGroup[]
  /** Rows after the groups (the US Chess row, See all results), in the order the keyboard walks. */
  readonly extra: readonly FlatRow[]
  readonly activeIndex: number
  readonly onChoose: (row: FlatRow) => void
  readonly onHover: (index: number) => void
  readonly label: string
}

export function ResultsListbox({ id, groups, extra, activeIndex, onChoose, onHover, label }: ListboxProps) {
  let index = 0
  const draw = (row: FlatRow) => {
    const at = index++
    const active = at === activeIndex
    return (
      <div
        key={row.id}
        id={optionId(id, at)}
        role="option"
        aria-selected={active}
        data-active={active ? 'true' : undefined}
        onMouseMove={() => onHover(at)}
        onClick={() => onChoose(row)}
        className={cn(ROW, 'cursor-pointer', active ? 'bg-muted ring-2 ring-(--focus) ring-inset' : 'hover:bg-muted')}
      >
        <RowBody item={row} />
      </div>
    )
  }
  return (
    <div id={id} role="listbox" aria-label={label} data-slot="search-listbox" className="p-2">
      {groups.map((group, i) => (
        <div key={group.type} role="group" aria-labelledby={`${id}-g-${group.type}`} className={cn(i > 0 && 'mt-2 border-t border-hairline pt-2')}>
          <div id={`${id}-g-${group.type}`} role="presentation" className="px-3 pb-1 text-[11.5px] font-semibold tracking-[0.1em] text-ink-muted uppercase">
            {group.label}
          </div>
          {group.items.map((item) => draw({ ...item, group: group.type }))}
        </div>
      ))}
      {extra.length > 0 && (
        <div role="group" aria-label="More" className={cn(groups.length > 0 && 'mt-2 border-t border-hairline pt-2')}>
          {extra.map(draw)}
        </div>
      )}
    </div>
  )
}

/** One real link: an internal address through the router, another site's in a new tab. */
export function ResultLink({ item, className, onFollow }: { item: ResultItem; className?: string; onFollow?: () => void }) {
  const classes = cn(ROW, 'hover:bg-muted', className)
  return leavesSite(item) ? (
    <a href={item.href} target="_blank" rel="noopener noreferrer" onClick={onFollow} className={classes}>
      <RowBody item={item} />
    </a>
  ) : (
    <Link to={item.href} onClick={onFollow} className={classes}>
      <RowBody item={item} />
    </Link>
  )
}

export function ResultsLinks({ groups, headingLevel = 2, extra }: { groups: readonly ResultGroup[]; headingLevel?: 2 | 3; extra?: ResultItem | null }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <div data-slot="search-groups" className="space-y-8">
      {groups.map((group) => (
        <section key={group.type} data-group={group.type} aria-labelledby={`search-g-${group.type}`}>
          <Heading id={`search-g-${group.type}`} className="mb-2 text-sm font-semibold tracking-[0.08em] text-ink-muted uppercase">
            {group.label}
          </Heading>
          <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-surface">
            {group.items.map((item) => (
              <li key={item.id}>
                <ResultLink item={item} className="rounded-none" />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {extra && (
        <section aria-label="More">
          <ul className="rounded-xl border border-hairline bg-surface">
            <li>
              <ResultLink item={extra} />
            </li>
          </ul>
        </section>
      )}
    </div>
  )
}
