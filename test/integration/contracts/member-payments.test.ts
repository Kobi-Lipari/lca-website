// test/integration/contracts/member-payments.test.ts
//
// The two endpoints of My LCA's Payments list are in the registry with the methods their files
// export, and their schemas are the ones the endpoints answer (the answers themselves are held to
// them in test/integration/member-payments.test.ts). The schemas name what a payment's answer may
// carry, and nothing of Stripe's, no email address and no member id is among it.
import { describe, expect, it } from 'vitest'
import { contracts, memberPaymentReceiptResponseSchema, memberPaymentSchema, memberPaymentsResponseSchema } from '../../../domain/contracts'

const PAYMENT = {
  id: 'pay-made-up-1', kind: 'entry', what: 'Entry: Example Fall Scholastic, K-5', forName: 'Child One', forSelf: false,
  amountCents: 2000, paidAt: '2026-11-03 16:30:00', method: 'card', refunded: false, eventId: 't1',
}

describe('the member payments contracts', () => {
  it('registers GET me/payments and GET me/payments/[id]', () => {
    expect(Object.keys(contracts['me/payments'])).toEqual(['GET'])
    expect(Object.keys(contracts['me/payments/[id]'])).toEqual(['GET'])
    expect(contracts['me/payments'].GET.response).toBe(memberPaymentsResponseSchema)
    expect(contracts['me/payments/[id]'].GET.response).toBe(memberPaymentReceiptResponseSchema)
  })

  it('a payment carries what it was for, for whom, the amount and the day, and nothing else', () => {
    expect(Object.keys(memberPaymentSchema.shape).sort()).toEqual(['amountCents', 'eventId', 'forName', 'forSelf', 'id', 'kind', 'method', 'paidAt', 'refunded', 'what'])
    expect(memberPaymentSchema.safeParse(PAYMENT).success).toBe(true)
    for (const extra of ['stripeSessionId', 'stripePaymentIntent', 'email', 'memberId']) {
      expect(memberPaymentSchema.safeParse({ ...PAYMENT, [extra]: 'x' }).success).toBe(false)
    }
  })

  it('an amount is whole cents above zero', () => {
    for (const amountCents of [0, -500, 12.5]) expect(memberPaymentSchema.safeParse({ ...PAYMENT, amountCents }).success).toBe(false)
  })

  it('the receipt carries the payment and the account\'s name alone', () => {
    expect(Object.keys(memberPaymentReceiptResponseSchema.shape).sort()).toEqual(['accountName', 'payment'])
    expect(memberPaymentReceiptResponseSchema.safeParse({ payment: PAYMENT, accountName: 'Parent One' }).success).toBe(true)
    expect(memberPaymentReceiptResponseSchema.safeParse({ payment: PAYMENT, accountName: 'Parent One', email: 'x' }).success).toBe(false)
  })
})
