// test/integration/contracts/member-card-qr.test.ts
//
// The two member card endpoints are in the registry with the methods their files export, and their
// schemas are the ones the endpoints answer (the answers themselves are held to them in
// test/integration/member-card-qr.test.ts).
import { describe, expect, it } from 'vitest'
import { contracts, checkInCardRequestSchema, checkInCardResponseSchema, memberCardResponseSchema } from '../../../domain/contracts'

describe('the member card contracts', () => {
  it('registers GET me/card and POST admin/tournaments/[id]/checkin-card', () => {
    expect(Object.keys(contracts['me/card'])).toEqual(['GET'])
    expect(Object.keys(contracts['admin/tournaments/[id]/checkin-card'])).toEqual(['POST'])
    expect(contracts['me/card'].GET.response).toBe(memberCardResponseSchema)
    expect(contracts['admin/tournaments/[id]/checkin-card'].POST.request).toBe(checkInCardRequestSchema)
    expect(contracts['admin/tournaments/[id]/checkin-card'].POST.response).toBe(checkInCardResponseSchema)
  })

  it('the request takes one token and nothing else; the answers carry no email or id of the member beyond the card\'s own', () => {
    expect(checkInCardRequestSchema.safeParse({ token: 'a' }).success).toBe(true)
    expect(checkInCardRequestSchema.safeParse({ token: 'a', x: 1 }).success).toBe(false)
    expect(Object.keys(checkInCardResponseSchema.shape).sort()).toEqual(['alreadyHere', 'membership', 'name'])
  })
})
