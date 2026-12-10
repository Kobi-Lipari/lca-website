// src/areas/live/components/DownloadMenu.tsx
//
// One "Download" button on the standings page, opening a menu (a sheet at the
// bottom on phones): Standings as PDF, Crosstable as CSV and Wall chart PDF
// for the section on screen. People who manage the event also see "US Chess
// rating report" under "Tournament directors only". The CSV is built in the
// browser; nothing is sent anywhere.
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { LiveGame, LiveStanding } from '@/areas/live/api'
import { cn } from '@/lib/utils'
import { crosstableCsv } from '../standingsModel'

function saveCsv(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

const ITEM = 'flex min-h-11 w-full items-center rounded px-3 text-left text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring'

export function DownloadMenu({ tournamentId, sectionName, rows, games, rounds, manages, className }: {
  tournamentId: string
  sectionName: string
  rows: LiveStanding[]
  games: LiveGame[]
  rounds: number
  /** Whether the viewer manages the event (shows the rating report item). */
  manages: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={root} className={cn('relative print:hidden', className)} data-testid="download-menu">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-4 font-medium text-foreground"
      >
        Download
      </button>
      {open && (
        <div id={id} role="group" aria-label="Download" className="z-30 min-w-60 rounded-md border border-border bg-card p-1 shadow-lg max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-b-none max-sm:p-2 sm:absolute sm:right-0 sm:mt-1">
          <button type="button" className={ITEM} onClick={() => { setOpen(false); window.print() }}>Standings as PDF</button>
          <button type="button" className={ITEM} onClick={() => { setOpen(false); saveCsv(crosstableCsv(rows, games, sectionName, rounds), `${sectionName.replace(/[^A-Za-z0-9]+/g, '-')}-crosstable.csv`) }}>Crosstable as CSV</button>
          <Link className={ITEM} to={`/tournaments/${tournamentId}/print#wall-chart`} onClick={() => setOpen(false)}>Wall chart PDF</Link>
          {manages && (
            <>
              <p className="mt-1 border-t border-border px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">Tournament directors only</p>
              <Link className={ITEM} to={`/admin/tournaments/${tournamentId}`} onClick={() => setOpen(false)}>US Chess rating report</Link>
            </>
          )}
        </div>
      )}
    </div>
  )
}
