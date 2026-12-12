// src/areas/events/components/UsChessUploadPanel.tsx
//
// Makes the three files US Chess's rating report upload takes. The few
// details the site doesn't already know (affiliate ID, TD IDs, where the
// event was, each section's time control and players) are asked once, saved
// on the event, and filled in next time.
import { useState } from 'react'
import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminUpdateTournament, type ApiRatingReport } from '@/lib/api'
import {
  RATING_SYSTEM_WORDS, buildUploadFiles, defaultSettings, sectionRatingSystem, settingsProblems, uploadWarnings, zipFiles,
  type SectionUploadSettings, type UploadSettings,
} from '@/areas/events/uschessUpload'
import { describeTimeControl } from '@domain/format'
import { SCHOLASTIC_LEVELS, uschessTimeControl, type ScholasticLevel } from '@domain/uschess/reportFormat'

function download(name: string, data: Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** The plain words for a section's time control, once it can be read: "90 min each + 5 sec delay". */
function timeControlWords(text: string): string | null {
  const shorthand = uschessTimeControl(text)
  if (!shorthand) return null
  return describeTimeControl(shorthand.replace(/;d0$/, ''))
}

export function UsChessUploadPanel({ tournamentId, report, canEdit }: {
  tournamentId: string
  report: ApiRatingReport
  canEdit: boolean
}) {
  const [s, setS] = useState<UploadSettings>(() => defaultSettings(report))
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const problems = settingsProblems(s, report)
  const warnings = uploadWarnings(report)
  const blocked = problems.length > 0 || report.validationErrors.length > 0
  const set = (patch: Partial<UploadSettings>) => { setS((prev) => ({ ...prev, ...patch })); setNote(null) }
  const slug = report.tournament.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()

  async function save(): Promise<boolean> {
    if (!canEdit) return true
    setSaving(true)
    try {
      await adminUpdateTournament(tournamentId, { reportSettings: s as unknown as Record<string, unknown> })
      return true
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not save these details.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function makeFiles(which: 'zip' | 'thexport' | 'tsexport' | 'tdexport') {
    if (!(await save())) return
    const files = buildUploadFiles(report, s)
    if (which === 'zip') {
      download(`${slug}-us-chess-upload.zip`, zipFiles([
        { name: 'THEXPORT.DBF', data: files.thexport },
        { name: 'TSEXPORT.DBF', data: files.tsexport },
        { name: 'TDEXPORT.DBF', data: files.tdexport },
      ]), 'application/zip')
    } else {
      download(`${which.toUpperCase()}.DBF`, files[which], 'application/octet-stream')
    }
    setNote('Saved. Upload all three .DBF files on US Chess\'s rating report page.')
  }

  return (
    <div className="rounded-lg border p-4" data-slot="us-chess-upload">
      <h3 className="text-base font-semibold text-ink">Upload files for US Chess</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        The three files (THEXPORT, TSEXPORT, TDEXPORT) US Chess's rating report upload asks for, the same ones
        SwissSys and WinTD make. Fill these in once; they're saved with the event.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="us-aff" className="text-xs">Affiliate ID</Label>
          <Input id="us-aff" placeholder="A1234567" value={s.affiliateId} onChange={(e) => set({ affiliateId: e.target.value.toUpperCase() })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="us-ctd" className="text-xs">Chief TD's US Chess ID</Label>
          <Input id="us-ctd" inputMode="numeric" value={s.chiefTdId} onChange={(e) => set({ chiefTdId: e.target.value.replace(/\D/g, '') })} />
          {report.upload?.suggested.chiefTdName && s.chiefTdId === report.upload.suggested.chiefTdId && (
            <p className="text-[11px] text-muted-foreground">{report.upload.suggested.chiefTdName}</p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="us-atd" className="text-xs">Assistant TD's US Chess ID (optional)</Label>
          <Input id="us-atd" inputMode="numeric" value={s.assistantTdId} onChange={(e) => set({ assistantTdId: e.target.value.replace(/\D/g, '') })} />
        </div>
        <div className="space-y-1 sm:col-span-3">
          <Label htmlFor="us-otd" className="text-xs">Other assistant TDs' US Chess IDs (optional)</Label>
          <Input id="us-otd" inputMode="numeric" aria-describedby="us-otd-hint" value={s.otherTdIds}
            onChange={(e) => set({ otherTdIds: e.target.value.replace(/[^\d,\s]/g, '') })} />
          <p id="us-otd-hint" className="text-[11px] text-muted-foreground">8 digits each, separated by commas.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="us-city" className="text-xs">City</Label>
          <Input id="us-city" value={s.city} onChange={(e) => set({ city: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="us-state" className="text-xs">State</Label>
            <Input id="us-state" maxLength={2} value={s.state} onChange={(e) => set({ state: e.target.value.toUpperCase() })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="us-zip" className="text-xs">ZIP</Label>
            <Input id="us-zip" inputMode="numeric" value={s.zip} onChange={(e) => set({ zip: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {report.sections.map((sec, i) => {
          const cur: SectionUploadSettings = s.sections[sec.name] ?? { timeControl: '', players: 'N' }
          const setSec = (patch: Partial<SectionUploadSettings>) => set({ sections: { ...s.sections, [sec.name]: { ...cur, ...patch } } })
          const words = timeControlWords(cur.timeControl)
          return (
            <fieldset key={sec.name} className="rounded-md border p-3" data-slot="us-chess-section">
              <legend className="px-1 text-sm font-medium">{sec.name}</legend>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                <div className="space-y-1">
                  <Label htmlFor={`us-tc-${i}`} className="text-xs">Time control</Label>
                  <Input id={`us-tc-${i}`} className="h-8 w-44" placeholder="G/90;d5" aria-describedby={`us-tc-${i}-words`}
                    value={cur.timeControl} onChange={(e) => setSec({ timeControl: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`us-players-${i}`} className="text-xs">Players</Label>
                  <select id={`us-players-${i}`} className="h-8 rounded-md border bg-background px-1.5 text-sm" value={cur.players}
                    onChange={(e) => setSec({ players: e.target.value as ScholasticLevel })}>
                    {SCHOLASTIC_LEVELS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                  </select>
                </div>
              </div>
              <p id={`us-tc-${i}-words`} className="mt-1.5 text-xs text-muted-foreground" data-slot="us-chess-rated-as">
                {words && <>{words}. </>}Rated as: {RATING_SYSTEM_WORDS[sectionRatingSystem(cur)]}
              </p>
            </fieldset>
          )
        })}
        {report.sections.length > 0 && (
          <p className="text-[11px] text-muted-foreground">The rating system follows each section's time control.</p>
        )}
      </div>

      {problems.length > 0 && (
        <div className="mt-3 text-xs text-warn-800" data-slot="us-chess-problems">
          <p className="font-semibold">Fix these to make the files:</p>
          <ul className="list-disc pl-5">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
      {report.validationErrors.length > 0 && (
        <p className="mt-2 text-xs text-warn-800">Fix the problems listed below first.</p>
      )}
      {warnings.length > 0 && (
        <div className="mt-3 rounded-md border p-3 text-xs" data-slot="us-chess-warnings">
          <p className="font-semibold text-ink">Check before you upload</p>
          <p className="text-muted-foreground">These do not stop the download.</p>
          <ul className="mt-1 list-disc pl-5 text-ink">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={blocked || saving} onClick={() => makeFiles('zip')}>
          <Download className="mr-1 size-3.5" />{saving ? 'Saving…' : 'Download all three (.zip)'}
        </Button>
        {(['thexport', 'tsexport', 'tdexport'] as const).map((f) => (
          <Button key={f} type="button" size="sm" variant="outline" disabled={blocked || saving} onClick={() => makeFiles(f)}>
            {f.toUpperCase()}.DBF
          </Button>
        ))}
      </div>
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
      <p className="mt-3 text-[11px] text-muted-foreground">
        These files follow US Chess's published 2C upload format. If the upload refuses a file, send the exact
        message it shows to the site team.
      </p>
    </div>
  )
}
