// src/areas/admin/components/AdminSidebar.tsx
//
// The grouped sidebar of the admin home (WS08, adminHome), drawn as Work-I draws it: groups under small headings,
// the current row marked with aria-current and a gold-ink bar on a tinted ground, never a navy fill, Needs attention
// with its count in words. Below 1024 pixels it is a select, as today's. Every row is at least 44 pixels tall.
// With adminFrame on, the same pages sit under eight plain items with no headings, and the item holding the current
// page lists its other pages beneath it; the select groups them the same way.
import { Link, useNavigate } from 'react-router-dom'

import { Label } from '@/components/ui/label'
import { foldGroups, homePath, type HomeGroup, type HomeSection } from '@/areas/admin/adminGroups'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

interface Props {
  groups: HomeGroup[]
  current: HomeSection
  /** The queue's row count; null until it is read. */
  needsAttention: number | null
  /** The address shown when it is no row the person may choose (Group email, for an LCA Observer it refuses): the phone's picker names it, disabled. */
  refused?: { id: HomeSection; label: string }
}

export function AdminSidebar({ groups, current, needsAttention, refused }: Props) {
  const navigate = useNavigate()
  const countWords = (id: HomeSection) => (id === 'needs-attention' && needsAttention !== null ? ` · ${needsAttention}` : '')
  const areas = FEATURES.adminFrame ? foldGroups(groups) : null
  const rowClass = (on: boolean) => cn(
    'flex min-h-11 items-center gap-2 rounded-md border-l-4 px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-focus',
    on ? 'border-gold-ink bg-status-soon-tint font-medium text-status-soon' : 'border-transparent text-ink hover:bg-muted',
  )
  return (
    <>
      <div className="mb-6 lg:hidden">
        <Label htmlFor="admin-section" className="sr-only">Section</Label>
        <select
          id="admin-section"
          className="min-h-11 w-full rounded-lg border bg-background px-3 py-2.5 text-sm font-medium text-ink"
          value={current}
          onChange={(e) => navigate(homePath(e.target.value as HomeSection))}
        >
          {refused && <option value={refused.id} disabled>{refused.label}</option>}
          {areas
            ? areas.map((a) => a.pages.length === 1
              ? <option key={a.id} value={a.pages[0].id}>{a.label}{countWords(a.pages[0].id)}</option>
              : (
                <optgroup key={a.id} label={a.label}>
                  {a.pages.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </optgroup>
              ))
            : groups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.items.map((s) => <option key={s.id} value={s.id}>{s.label}{countWords(s.id)}</option>)}
              </optgroup>
            ))}
        </select>
      </div>

      <nav aria-label="Admin sections" className="hidden lg:block">
        {areas ? (
          <ul className="sticky top-6 space-y-0.5">
            {areas.map((area) => {
              const open = area.pages.some((p) => p.id === current)
              // The item is the current page itself when the page goes by the item's name, or is its only one.
              const on = open && (area.pages.length === 1 || area.pages.some((p) => p.id === current && p.label === area.label))
              const under = open && area.pages.length > 1 ? area.pages.filter((p) => p.label !== area.label) : []
              const Icon = area.icon
              return (
                <li key={area.id}>
                  <Link to={homePath(area.pages[0].id)} aria-current={on ? 'page' : undefined} className={cn(rowClass(on), open && 'font-semibold')}>
                    <Icon className="size-4" aria-hidden="true" /> {area.label}{countWords(area.pages[0].id)}
                  </Link>
                  {under.length > 0 && (
                    <ul aria-label={`${area.label} pages`} className="mt-0.5 mb-1 ml-5 space-y-0.5 border-l border-hairline pl-1">
                      {under.map((p) => (
                        <li key={p.id}>
                          <Link to={homePath(p.id)} aria-current={current === p.id ? 'page' : undefined} className={rowClass(current === p.id)}>{p.label}</Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
        <div className="sticky top-6 space-y-5">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map(({ id, label, icon: Icon }) => {
                  const on = current === id
                  return (
                    <li key={id}>
                      <Link
                        to={homePath(id)}
                        aria-current={on ? 'page' : undefined}
                        className={rowClass(on)}
                      >
                        <Icon className="size-4" aria-hidden="true" /> {label}{countWords(id)}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
        )}
      </nav>
    </>
  )
}
