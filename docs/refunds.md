# Refunds: design note

Status: proposal, waiting for a decision. Nothing here is built.

## Where things stand

- The site never moves money back. A refund is made by hand in the Stripe dashboard.
- "Refunded" on an entry is a flag an LCA admin sets on the event's Registration tab. It moves no money, and a refund made in Stripe does not change anything on the site, so the two can drift apart.
- Money that needs a decision is announced by email to the contact address: paid after a withdrawal, paid twice, paid more or less than the fee, a section moved after payment. If that email is missed, the only trace is a payment row.
- New with this change: the admin page **Card payments to check** (`/admin/payments`) lists unconfirmed checkouts, charges that did not settle an entry, and paid entries that were withdrawn or removed, so those rows no longer depend on the email being read.
- Chargebacks (disputes) are not seen by the site at all.

## Recorded since this note

The webhook records each refund Stripe reports, and the Money page and its CSV show them. The webhook endpoint in Stripe must send `refund.created`, `refund.updated` and `refund.failed`, besides `charge.refunded` and the dispute events.

## What has to be decided first

1. **Refund policy.** Until when does a withdrawal get money back (for example, until registration closes, or until round 1 is paired)? Is a part kept to cover Stripe's fee, which Stripe does not return on a refund?
2. **Who may refund.** LCA admins only, or event directors for their own events too? Should a refund above a set amount need a second admin?
3. **Where the money goes.** Always back to the card that paid, or may it be kept as credit for a later event?

## Options

### 1. Keep refunds in Stripe, and have the site notice them (recommended first step)

- The webhook listens for Stripe's refund event (`charge.refunded`) and dispute events (`charge.dispute.created`, `charge.dispute.closed`).
- A full refund in the dashboard marks the payment row refunded and the entry refunded; a partial one records a refund row with its amount. A dispute emails the organizers and shows on Card payments to check.
- Nothing new can send money out, so the risk is low. The books and Stripe stop drifting apart.
- Size: small to medium. Needs the two new event types turned on for the webhook endpoint in the Stripe dashboard.

### 2. A Refund button for LCA admins

- On Card payments to check and on the event's Registration tab: choose a payment, full or part amount, and a reason. The site asks Stripe to refund it, records the refund row, marks the entry, writes the activity log and emails the payer.
- Builds on option 1 (the refund event confirms what the button asked for).
- Needs the policy above, a confirmation step, and a cap or a second approval for larger amounts.
- Size: medium.

### 3. Automatic refunds on withdrawal

- A player who withdraws before the policy's deadline is refunded without anyone pressing a button, less any fee kept.
- Most convenient for players, and the most rules to get right: family checkouts (one charge for several entries), entries moved between sections, waitlist offers and household orders all need partial refunds.
- Builds on options 1 and 2. Size: medium to large.

## Recommendation

Build option 1 now, since it only reads what Stripe already did. Decide the policy, then build option 2. Leave option 3 until the policy has been used for a season.

## Not changing

- Amounts, currency and quantity stay fixed on the server.
- Settling a payment stays idempotent: a payment already recorded is never recorded twice.
- Test and live Stripe accounts stay separate.
