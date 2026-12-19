// @vitest-environment jsdom
//
// Where the Tournaments page puts the focus for a row by its key: today's row is a button that carries the key; the shared
// event row (eventRow) carries it on its wrapper, whose button picks the event, so the focus goes to that button.
import { afterEach, describe, expect, it } from 'vitest'
import { rowFocusTarget } from '@/areas/events/components/discovery/rowFocus'

afterEach(() => { document.body.innerHTML = '' })

describe('rowFocusTarget', () => {
  it('is the row itself when the row is a button', () => {
    document.body.innerHTML = '<button data-event-row="a">A</button>'
    expect(rowFocusTarget('a')).toBe(document.querySelector('button'))
  })

  it('is the button inside a wrapper that carries the key, the shared event row', () => {
    document.body.innerHTML = '<div data-event-row="a"><button id="pick">A</button><a href="/x">Register</a></div>'
    expect(rowFocusTarget('a')).toBe(document.getElementById('pick'))
    document.querySelector<HTMLElement>('[data-event-row]')!.focus()
    expect(document.activeElement).toBe(document.body)
    rowFocusTarget('a')!.focus()
    expect(document.activeElement).toBe(document.getElementById('pick'))
  })

  it('is the wrapper when it holds no button, and null when no row has the key', () => {
    document.body.innerHTML = '<div data-event-row="a"><span>A</span></div>'
    expect(rowFocusTarget('a')).toBe(document.querySelector('div'))
    expect(rowFocusTarget('b')).toBeNull()
  })
})
