// functions/utils/registration/checkout.ts
//
// The server half of the household checkout's off switch. Functions cannot
// read src/lib/features.ts, so the switch is repeated here as a constant,
// set in the same change that turns `householdCheckout` on, and
// test/unit/household-checkout-switch.test.ts holds the two equal.
//
// While it is false the routes that make an order (POST and GET on
// /api/registrations/household) answer 404, and every route that exists today
// answers and sends exactly what it does today. An order that already exists is
// always settled, read, cancelled or reviewed, whatever this says: the Stripe
// webhook, the order's status route and the admin's review page are not gated,
// because money already taken must be processed.

export const HOUSEHOLD_CHECKOUT_ON = false
