// src/areas/scanner/useCaptureDevice.ts
//
// What the capture step needs to know about the device (WS15 part 1):
// whether it is a phone or tablet, where the phone's own camera opens from
// a file input (capture="environment"), or a laptop, which gets a drop zone
// with Choose a photo; whether a camera is there at all, so "Camera not
// available here, choose a photo instead." can say so; and whether the
// device is online, since reading needs a connection. Each is read with
// the browser's own events, and reads as a laptop with a camera, online,
// where the browser cannot tell.

import { useEffect, useState, useSyncExternalStore } from 'react'

/** A touch screen as the main pointer: a phone or a tablet. */
const PHONE_QUERY = '(pointer: coarse)'

function phoneQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null
}

function subscribePhone(changed: () => void) {
  const query = phoneQuery()
  query?.addEventListener?.('change', changed)
  return () => query?.removeEventListener?.('change', changed)
}

/** True on a phone or tablet. */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribePhone, () => phoneQuery()?.matches ?? false, () => false)
}

function subscribeOnline(changed: () => void) {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

/** False while the browser says it is offline. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false), () => true)
}

/**
 * Whether the device has a camera: true or false once the browser has said,
 * null until then or where it cannot say (no mediaDevices, as on a page not
 * served over HTTPS), which shows the camera button as before.
 */
export function useCamera(): boolean | null {
  const [camera, setCamera] = useState<boolean | null>(null)
  useEffect(() => {
    let open = true
    const devices = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
    if (!devices || typeof devices.enumerateDevices !== 'function') return
    devices
      .enumerateDevices()
      .then((list) => {
        if (open) setCamera(list.some((d) => d.kind === 'videoinput'))
      })
      .catch(() => {
        // The browser would not say; the camera button stays.
      })
    return () => {
      open = false
    }
  }, [])
  return camera
}
