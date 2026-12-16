// domain/push/payload.ts
//
// Web push, the keyless parts (Phase 5): the notification a person receives,
// a check of the browser's subscription, and the words that ask for
// permission. Sending needs a VAPID key pair and a contact the owner holds;
// none is read or invented here, and nothing here calls out.

export interface PushMessage {
  title: string
  body: string
  /** A path on this site, opened when the notification is tapped. */
  url: string
  /** A tag so a newer notification for the same thing replaces the older one. */
  tag?: string
}

/** Push services refuse payloads over 4096 bytes; stay well under it. */
export const MAX_PAYLOAD_BYTES = 3500

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`)

/** The JSON the service worker reads. Text is clipped, and an off-site or odd address becomes "/". */
export function buildPushPayload(message: PushMessage): string {
  const url = /^\/(?!\/)[^\s\\]*$/.test(message.url) ? message.url : '/'
  const payload: Record<string, string> = {
    title: clip(message.title.trim(), 80),
    body: clip(message.body.trim(), 240),
    url,
  }
  if (message.tag) payload.tag = clip(message.tag.replace(/[^A-Za-z0-9:_-]/g, ''), 64)
  const json = JSON.stringify(payload)
  return new TextEncoder().encode(json).length <= MAX_PAYLOAD_BYTES ? json : JSON.stringify({ title: payload.title, body: '', url })
}

export interface BrowserSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export type SubscriptionCheck = { ok: true; value: BrowserSubscription } | { ok: false; reason: string }

const B64URL = /^[A-Za-z0-9_-]+$/

/** Checks what a browser's PushSubscription.toJSON() sent before it is stored. */
export function checkSubscription(raw: unknown): SubscriptionCheck {
  if (typeof raw !== 'object' || raw === null) return { ok: false, reason: 'No subscription was sent.' }
  const o = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } | null }
  if (typeof o.endpoint !== 'string' || o.endpoint.length > 2048) return { ok: false, reason: 'The endpoint is missing or too long.' }
  let url: URL
  try { url = new URL(o.endpoint) } catch { return { ok: false, reason: 'The endpoint is not an address.' } }
  if (url.protocol !== 'https:') return { ok: false, reason: 'The endpoint must be https.' }
  const p256dh = o.keys?.p256dh
  const auth = o.keys?.auth
  if (typeof p256dh !== 'string' || !B64URL.test(p256dh) || p256dh.length < 80 || p256dh.length > 100) return { ok: false, reason: 'The public key is not valid.' }
  if (typeof auth !== 'string' || !B64URL.test(auth) || auth.length < 20 || auth.length > 30) return { ok: false, reason: 'The auth secret is not valid.' }
  return { ok: true, value: { endpoint: o.endpoint, keys: { p256dh, auth } } }
}

/** The words around the browser's own permission prompt. Asked for after a person chooses to; never on load. */
export const PUSH_COPY = {
  askHeading: 'Get round alerts on this device',
  askBody: 'We send a short alert when your round is posted or your board changes. No ads, and you can turn it off at any time.',
  askButton: 'Turn on alerts',
  working: 'Turning on alerts',
  granted: 'Alerts are on for this device.',
  denied: 'Alerts are blocked in this browser. You can allow them in the site settings of your browser, then come back.',
  unsupported: 'This browser cannot show alerts. Round emails still reach you.',
  turnOff: 'Turn off alerts',
  turnedOff: 'Alerts are off for this device.',
} as const

export type PushPermissionState = 'unsupported' | 'default' | 'granted' | 'denied'

/** What the control should say and do for a permission state. */
export function pushControl(state: PushPermissionState, subscribed: boolean): { message: string; action: 'ask' | 'turn-off' | 'none' } {
  if (state === 'unsupported') return { message: PUSH_COPY.unsupported, action: 'none' }
  if (state === 'denied') return { message: PUSH_COPY.denied, action: 'none' }
  if (state === 'granted' && subscribed) return { message: PUSH_COPY.granted, action: 'turn-off' }
  return { message: PUSH_COPY.askBody, action: 'ask' }
}

/** What the owner must supply before a push can be sent. */
export const PUSH_OWNER_NEEDS: readonly string[] = [
  'A VAPID key pair (public key shipped to the site, private key kept as a secret on the server)',
  'A VAPID contact address (mailto: or https:) for the push services',
  'The push_subscriptions table (a migration) before any subscription is stored',
]
