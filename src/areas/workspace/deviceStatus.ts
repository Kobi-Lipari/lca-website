// src/areas/workspace/deviceStatus.ts
//
// The console band's words for what the device holds, in the order that matters:
// a change no lasting storage took, an expired sign-in, things to settle, a
// request on its way, a wait before the next try, a change waiting, and last
// "All saved", which is said only when nothing waits and nothing is in flight.
import { formatTime } from '@domain/format'
import type { DeviceSync } from './components/ConsoleStatusBand'

const changes = (n: number) => `${n} change${n === 1 ? '' : 's'}`

export function deviceStatusText(d: DeviceSync): string {
  const n = d.pending
  if (d.unsaved > 0) return 'Not saved to this device: keep this tab open'
  if (d.signIn === 'signin' && n + d.attention > 0) return 'Sign in again to upload; your results are safe on this device'
  if (d.signIn === 'access' && n + d.attention > 0) return 'You may need to sign in again (or your access changed); your results are safe on this device'
  if (d.attention > 0) return `${d.attention} need${d.attention === 1 ? 's' : ''} your attention${n > 0 ? ` · ${changes(n)} waiting` : ''}`
  if (d.phase === 'sending' && n > 0) return `Uploading ${changes(n)}…`
  if (d.phase === 'waiting' && n > 0) return `Saved on this device · waiting to retry in ${d.retrySeconds} s · ${changes(n)} waiting`
  if (n > 0) return `Saved on this device, will upload · ${changes(n)} waiting`
  if (d.phase === 'sending' || d.otherBusy) return 'Saving…'
  if (d.savedAt) return `All saved at ${formatTime(d.savedAt)}`
  return 'All saved · every change is kept on this device until it uploads'
}
