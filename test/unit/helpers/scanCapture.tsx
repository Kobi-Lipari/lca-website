// test/unit/helpers/scanCapture.tsx
//
// Shared by the new scanner's page tests (scan-states, scan-upload-flow and
// scan-switch): the sign-in states the page tells apart, the page drawn
// inside them, and the ways a test hands it a photo or a device. Every
// person here is made up.
import type { ReactNode } from 'react'
import { fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const person = (member: Record<string, unknown> | null, extra: Partial<Record<keyof AuthContextValue, unknown>> = {}) =>
  ({
    user: member ? { id: 'fx-m-scan' } : null,
    member,
    session: null,
    role: 'member',
    seats: [],
    managedClubs: [],
    isBoardMember: false,
    directedTournamentIds: [],
    loading: false,
    memberLoading: false,
    ...extra,
  }) as unknown as AuthContextValue

const memberRow = (status: string, expiry: string | null) => ({
  id: 'fx-m-scan',
  role: 'member',
  full_name: 'Avery Fontenot',
  email: 'avery@example.com',
  membership_status: status,
  membership_expiry: expiry,
})

export const AUTH = {
  loading: person(null, { loading: true }),
  signedOut: person(null),
  memberLoading: person(null, { user: { id: 'fx-m-scan' }, memberLoading: true }),
  active: person(memberRow('active', '2099-12-31')),
  noMembership: person(memberRow('none', null)),
  expired: person(memberRow('expired', '2025-08-31')),
  /** Marked active, but it ended before today. */
  endedActive: person(memberRow('active', '2020-01-31')),
}

/** Draws a page inside the sign-in state and a router at the address given. */
export function showIn(auth: AuthContextValue, page: ReactNode, at = '/scanner') {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[at]}>{page}</MemoryRouter>
    </AuthContext.Provider>,
  )
}

export const photoFile = (name = 'sheet.jpg', type = 'image/jpeg') => new File(['fixture image bytes'], name, { type })

/** Chooses a file with the photo library input (the laptop's Choose a photo, or the phone's). */
export function chooseFile(container: HTMLElement, file: File) {
  const inputs = [...container.querySelectorAll<HTMLInputElement>('input[data-slot="library-input"]')]
  if (inputs.length === 0) throw new Error('no photo library input on the page')
  fireEvent.change(inputs[inputs.length - 1], { target: { files: [file] } })
}

/** A phone (a touch screen as the main pointer) or a laptop, as the page asks matchMedia. */
export function deviceIs(kind: 'phone' | 'laptop') {
  window.matchMedia = ((query: string) => ({
    matches: kind === 'phone' && query === '(pointer: coarse)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

/** Whether the device has a camera, as enumerateDevices says; undefined takes mediaDevices away. */
export function cameraIs(present: boolean | undefined) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: present === undefined ? undefined : { enumerateDevices: async () => (present ? [{ kind: 'videoinput' }] : [{ kind: 'audioinput' }]) },
  })
}

/** Online or not, as navigator.onLine says, with the event the page listens for. */
export function onlineIs(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}
