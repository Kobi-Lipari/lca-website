# Refunds: design note

Status: option 1 is built (the site notices refunds made in Stripe). Options 2 and 3 are proposals, waiting for a decision.

## Where things stand

- The site never moves money back. A refund is made by hand in the Stripe dashboard.
- "Refunded" on an entry is a flag an LCA admin sets on the event's Registration tab. It moves no money. A refund of the whole payment made in Stripe sets the same flag by itself.
- Money that needs a decision is announced by email to the contact address: paid after a withdrawal, paid twice, paid more or less than the fee, a section moved after payment. If that email is missed, the only trace is a payment row.
- New with this change: the admin page **Card payments to check** (`/admin/payments`) lists unconfirmed checkouts, charges that did not settle an entry, and paid entries that were withdrawn or removed, so those rows no longer depend on the email being read.
- Chargebacks (disputes) are emailed to the contact address when they open and when they close.

## Recorded since this note

The webhook records each refund Stripe reports, and the Money page and its CSV show them. The webhook endpoint in Stripe must send `refund.created`, `refund.updated` and `refund.failed`, besides `charge.refunded` and the dispute events.

## A refunded membership

When a payment that bought a membership is refunded in full in Stripe, or a dispute over the whole of it is lost, the site takes back the time that payment bought. Nobody has to do it by hand.

- **What changes.** The membership goes back to what it was before that payment. If nothing was left, it ends. Time bought with another payment stays: someone who paid for two years and is refunded one keeps the other.
- **Family.** Every child covered by the refunded Family payment is treated the same way. A child's own membership stays.
- **What does not.** A part refund, a dispute that has only been opened, and a dispute that was won change nothing.
- **Once only.** Stripe may report a refund more than once, and a payment may be both disputed and refunded. The time is taken back one time.
- **The record.** Each member changed gets a line in the activity log (Membership refunded), with the membership before and after. The email to the contact address says what happened to each person on the payment.

The site changes a member only when it is certain what the payment added. It keeps a record of that for each membership payment (the `membership_terms` table, migration 0116). It changes nothing, and the email says so by name, when:

- the payment was made before that record was kept, or
- the membership was changed another way after the payment, for example an expiry date set on the member's admin page.

For those, open the member's admin page and set the membership by hand if it should end.

If Stripe later reports that a refund failed, the Money page shows it, but the membership is not given back by itself. Set it on the member's admin page.

## What has to be decided first

1. **Refund policy.** Until when does a withdrawal get money back (for example, until registration closes, or until round 1 is paired)? Is a part kept to cover Stripe's fee, which Stripe does not return on a refund?
2. **Who may refund.** LCA admins only, or event directors for their own events too? Should a refund above a set amount need a second admin?
3. **Where the money goes.** Always back to the card that paid, or may it be kept as credit for a later event?

## Options

### 1. Keep refunds in Stripe, and have the site notice them (built)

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

Option 1 is built. Decide the policy, then build option 2. Leave option 3 until the policy has been used for a season.

## Not changing

- Amounts, currency and quantity stay fixed on the server.
- Settling a payment stays idempotent: a payment already recorded is never recorded twice.
- Test and live Stripe accounts stay separate.
