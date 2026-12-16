// The keyless parts of wallet passes and web push (Phase 5). Every identifier and key here is made up.
import { describe, expect, it } from 'vitest'
import { buildApplePass, buildGoogleObject, googleId, WALLET_OWNER_NEEDS } from '@domain/wallet/pass'
import { buildPushPayload, checkSubscription, MAX_PAYLOAD_BYTES, PUSH_COPY, pushControl, PUSH_OWNER_NEEDS } from '@domain/push/payload'

interface PassShape {
  formatVersion: number
  serialNumber: string
  webServiceURL?: string
  barcodes: Array<{ format: string; message: string }>
  generic: { primaryFields: Array<{ value: string }>; secondaryFields: Array<{ key: string }> }
}

const facts = { qrToken: 'sample.token', memberName: 'Avery Sample', membershipLabel: 'Active member', validThrough: 'Dec 31, 2027', uscfId: '12345678' }

describe('wallet pass content', () => {
  it('builds an Apple pass with the QR token, the member and the colours', () => {
    const pass = buildApplePass(facts, 'serial-1', { passTypeIdentifier: 'pass.sample.example', teamIdentifier: 'SAMPLE0000' }) as PassShape
    expect(pass.formatVersion).toBe(1)
    expect(pass.serialNumber).toBe('serial-1')
    expect(pass.barcodes[0]).toMatchObject({ format: 'PKBarcodeFormatQR', message: 'sample.token' })
    expect(pass.generic.primaryFields[0].value).toBe('Avery Sample')
    expect(pass.generic.secondaryFields.map((f: { key: string }) => f.key)).toEqual(['valid', 'uscf'])
    expect(pass.webServiceURL).toBeUndefined()
  })
  it('leaves out the US Chess id unless it is given, and the web service unless both parts are', () => {
    const pass = buildApplePass({ ...facts, uscfId: null }, 's', { passTypeIdentifier: 'p', teamIdentifier: 't', webServiceURL: 'https://example.test/wallet' }) as PassShape
    expect(pass.generic.secondaryFields).toHaveLength(1)
    expect(pass.webServiceURL).toBeUndefined()
    const both = buildApplePass(facts, 's', { passTypeIdentifier: 'p', teamIdentifier: 't', webServiceURL: 'https://example.test/wallet', authenticationToken: 'x'.repeat(16) }) as PassShape
    expect(both.webServiceURL).toBe('https://example.test/wallet')
  })
  it('builds a Google object with ids under the issuer and only safe characters', () => {
    const obj = buildGoogleObject(facts, 'serial 1/a', { issuerId: '3388000000000000000', classSuffix: 'lca_membership' })
    expect(obj.id).toBe('3388000000000000000.serial_1_a')
    expect(obj.classId).toBe('3388000000000000000.lca_membership')
    expect(obj.barcode).toEqual({ type: 'QR_CODE', value: 'sample.token', alternateText: 'Avery Sample' })
    expect(obj.textModulesData.map((m) => m.id)).toEqual(['status', 'valid', 'uscf'])
    expect(googleId('i', 'a b')).toBe('i.a_b')
  })
  it('lists what the owner must supply and carries no key itself', () => {
    expect(WALLET_OWNER_NEEDS.length).toBeGreaterThanOrEqual(2)
    const pass = JSON.stringify(buildApplePass(facts, 's', { passTypeIdentifier: 'p', teamIdentifier: 't' }))
    expect(pass).not.toMatch(/PRIVATE KEY|BEGIN CERTIFICATE/)
  })
})

describe('web push payload', () => {
  it('keeps a site path and clips long text', () => {
    const json = JSON.parse(buildPushPayload({ title: 'T'.repeat(200), body: 'B'.repeat(500), url: '/tournaments/t1/pairings', tag: 'round 1!' }))
    expect(json.title.length).toBeLessThanOrEqual(80)
    expect(json.body.length).toBeLessThanOrEqual(240)
    expect(json.url).toBe('/tournaments/t1/pairings')
    expect(json.tag).toBe('round1')
  })
  it('sends an off-site or odd address to the home page', () => {
    for (const url of ['https://example.test/x', '//example.test', 'javascript:alert(1)', 'tournaments', '/a b', '/\\evil']) {
      expect(JSON.parse(buildPushPayload({ title: 't', body: 'b', url })).url).toBe('/')
    }
  })
  it('stays under the size a push service takes', () => {
    expect(new TextEncoder().encode(buildPushPayload({ title: '€'.repeat(80), body: '€'.repeat(240), url: '/' })).length).toBeLessThanOrEqual(MAX_PAYLOAD_BYTES)
  })
})

describe('checkSubscription', () => {
  const good = { endpoint: 'https://push.example.test/send/abc', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }
  it('accepts a subscription the browser would send', () => {
    expect(checkSubscription(good)).toEqual({ ok: true, value: good })
  })
  it('refuses what is missing, plain http, odd keys and long endpoints', () => {
    for (const bad of [null, 'x', {}, { ...good, endpoint: 'http://push.example.test/x' }, { ...good, endpoint: 'nope' }, { ...good, endpoint: `https://e.test/${'a'.repeat(2100)}` },
      { ...good, keys: { p256dh: 'short', auth: good.keys.auth } }, { ...good, keys: { p256dh: good.keys.p256dh, auth: 'has space and more chars!!' } }, { endpoint: good.endpoint }]) {
      expect(checkSubscription(bad).ok).toBe(false)
    }
  })
})

describe('the permission control', () => {
  it('asks only when asking can work, and says why when it cannot', () => {
    expect(pushControl('default', false)).toEqual({ message: PUSH_COPY.askBody, action: 'ask' })
    expect(pushControl('granted', true)).toEqual({ message: PUSH_COPY.granted, action: 'turn-off' })
    expect(pushControl('granted', false).action).toBe('ask')
    expect(pushControl('denied', false)).toEqual({ message: PUSH_COPY.denied, action: 'none' })
    expect(pushControl('unsupported', false)).toEqual({ message: PUSH_COPY.unsupported, action: 'none' })
  })
  it('words nothing as a text message or a phone number, and lists what the owner supplies', () => {
    expect(Object.values(PUSH_COPY).join(' ')).not.toMatch(/\bSMS\b|text message/i)
    expect(PUSH_OWNER_NEEDS.join(' ')).toMatch(/VAPID/)
  })
})
