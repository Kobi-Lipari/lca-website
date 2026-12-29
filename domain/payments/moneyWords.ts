// domain/payments/moneyWords.ts
//
// The words for a payment's kind and status, one list for the Money page and its CSV file.

import type { MoneyKind, MoneyStatus } from '../contracts/money'

export const MONEY_KIND_WORDS: Readonly<Record<MoneyKind, string>> = {
  entry: 'Entry fees',
  membership: 'Memberships',
  donation: 'Donations',
  extra: 'Extra charges',
  other: 'Other',
}

export const MONEY_STATUS_WORDS: Readonly<Record<MoneyStatus, string>> = {
  paid: 'Paid',
  refunded: 'Refunded',
  unpaid: 'Not paid',
  failed: 'Failed or released',
}
