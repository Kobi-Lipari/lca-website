// functions/utils/registration/checkout.ts
//
// The server half of the household checkout's off switch. Functions cannot
// read src/lib/features.ts, so the switch is repeated here as a constant,
// set in the same change that turns `householdCheckout` on, and
// test/unit/household-checkout-switch.test.ts holds the two equal.
//
// While it is false the household routes answer 404, the Stripe webhook
// ignores household orders, and every route that exists today answers and
// sends exactly what it does today.

export const HOUSEHOLD_CHECKOUT_ON = false
