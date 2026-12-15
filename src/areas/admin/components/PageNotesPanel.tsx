// src/areas/admin/components/PageNotesPanel.tsx
//
// The page notes on Admin's Site settings page: one group per page ("Contact page notes", "Membership page notes"),
// each note a text box with Save and Clear. A note shows on its page only when it is filled. The words and limits are
// in domain/settings/pageNotes.ts, so a value the box accepts is one the server accepts.
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { PAGE_NOTE_GROUPS } from '@domain/settings/pageNotes'
import type { AdminPageNote } from '@domain/contracts/siteSettings'

function NoteRow({ note, busy, when, onSave }: { note: AdminPageNote; busy: boolean; when: (stored: string) => string; onSave: (name: string, value: string) => void }) {
  const id = useId()
  const [text, setText] = useState(note.value)
  const filled = note.value !== ''
  return (
    <li className="space-y-2 p-4">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          onSave(note.name, text)
        }}
      >
        <label htmlFor={id} className="block font-semibold text-ink">{note.label}</label>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">{note.help}</p>
        <p className="text-sm text-muted-foreground">
          <span className={filled ? 'font-semibold text-ok' : 'font-semibold text-muted-foreground'}>{filled ? 'Shown on the page' : 'Not shown'}</span>
          {note.changedAt ? `. Changed ${when(note.changedAt)} by ${note.changedBy ?? 'an admin'}.` : '. Nothing has been entered here yet.'}
        </p>
        <Textarea id={id} aria-describedby={`${id}-help`} rows={note.lines ? 4 : 3} maxLength={note.limit} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="min-h-11" disabled={busy || text.trim() === note.value}>Save {note.label.toLowerCase()}</Button>
          {filled && (
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => onSave(note.name, '')}>
              Clear<span className="sr-only"> {note.label.toLowerCase()}</span>
            </Button>
          )}
        </div>
      </form>
    </li>
  )
}

export function PageNotesPanel({ notes, busy, when, onSave }: { notes: AdminPageNote[]; busy: boolean; when: (stored: string) => string; onSave: (name: string, value: string) => void }) {
  return (
    <>
      {PAGE_NOTE_GROUPS.map((group) => {
        const rows = notes.filter((n) => n.group === group)
        if (rows.length === 0) return null
        const id = `settings-notes-${group.toLowerCase().replace(/\s+/g, '-')}`
        return (
          <section key={group} aria-labelledby={id} className="space-y-2">
            <h2 id={id} className="text-lg font-semibold text-ink">{group}</h2>
            <ul className="divide-y divide-border rounded-md border border-border">
              {rows.map((n) => (
                <NoteRow key={`${n.name}:${n.value}`} note={n} busy={busy} when={when} onSave={onSave} />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
