// src/areas/workspace/deviceStatus.ts
//
// The console band's words for what the device holds.
import { formatTime } from '@domain/format'
import type { SyncState } from './components/ConsoleStatusBand'

/** The band's words for what the device holds; one place, so the page and its tests agree. */
export function deviceStatusText(d: NonNullable<SyncState['device']>): string {
  const n = d.pending
  if (d.needsSignIn && n > 0) return 'Sign in again to upload; your results are safe on this device'
  if (d.uploading && n > 0) return `Uploading ${n} change${n === 1 ? '' : 's'}…`
  if (n > 0) return `Saved on this device, will upload · ${n} change${n === 1 ? '' : 's'} waiting`
  if (d.savedAt) return `All saved at ${formatTime(d.savedAt)}`
  return 'All saved · every change is kept on this device until it uploads'
}
