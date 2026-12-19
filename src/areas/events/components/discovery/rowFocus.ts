// src/areas/events/components/discovery/rowFocus.ts
//
// Where the focus goes when the Tournaments page hands it to a list row by its key. Today's rows are buttons that carry the
// key themselves; the shared event row (the eventRow switch) carries it on its wrapper, whose button picks the event, so the
// focus goes to that button.

/** The element to focus for the row with this key: the row itself when it is a button, else its button, else the row. Null when none is drawn. */
export function rowFocusTarget(key: string): HTMLElement | null {
  const row = document.querySelector<HTMLElement>(`[data-event-row="${key}"]`)
  if (!row) return null
  return row.matches('button, a[href], [tabindex]') ? row : (row.querySelector<HTMLElement>('button') ?? row)
}
