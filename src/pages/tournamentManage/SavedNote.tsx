// src/pages/tournamentManage/SavedNote.tsx

/** "Saved." beside a Save button. It is always there, empty until a save, so a screen reader says the word. */
export function SavedNote({ show }: { show: boolean }) {
  return <p role="status" data-slot="saved-note" className="text-sm font-medium text-ok">{show ? 'Saved.' : ''}</p>
}
