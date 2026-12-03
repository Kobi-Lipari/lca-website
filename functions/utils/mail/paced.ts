// functions/utils/mail/paced.ts
//
// One loop for a group of emails a person starts from the site: "Email all
// entrants" (./entrantSends) and the email to everyone waiting for an
// event's registration to open (../registration/registrationOpenNotify).
// The newsletter and Group email have their own sender, the campaign queue
// in ../admin/campaigns; this loop keeps its pause between sends
// (SEND_INTERVAL_MS in ./plan) and reads each answer by the same rule its
// engine reads them, classifyOnce in ./outcome.
//
// Each address is claimed (when the caller claims), sent, and recorded as
// one of three:
// - sent;
// - failed: an answer about this one address, or one that may have come
//   after the service took the message, so it is not tried again; the loop
//   goes on to the next address;
// - left: the service proved it took nothing (classifyOnce's 'later'). A
//   refusal for sending too fast (tooFast in ./outcome) is first tried
//   again, three times more, after 1, 2 and then 4 seconds; if it still
//   comes, or for any other 'later' (a pause, a key fault, the runtime's
//   limit), every address after it would meet the same, so the loop stops
//   and this address and all after it are left for a later run.
// The loop also stops, leaving the rest, at its deadline or once it has
// made the most calls it may (groupSendRoom in ./plan), checked before
// each address and before each try again. Nothing it leaves
// has been sent, so a later run cannot send anything twice.

import { SEND_INTERVAL_MS, TOO_FAST_WAITS_MS } from './plan'
import { classifyOnce, tooFast } from './outcome'
import type { SendResult } from './send'

/** What became of one address. */
export type PacedVerdict = 'sent' | 'failed' | 'left'

/** Why a loop stopped before its last address: still too fast after its tries, the service refusing for now, or its time or calls used up. */
export type PacedStop = 'too_fast' | 'service' | 'time'

/** What one loop did. sent + failed + left + skipped is the number of addresses it was given. */
export interface PacedTally {
  sent: number
  failed: number
  /** Not sent, and safe to send later: the address that stopped the loop and every one after it. */
  left: number
  /** Claimed by another run before this one could claim it: that run sends it. */
  skipped: number
  stopped: PacedStop | null
}

/** The three steps the caller gives for each address. */
export interface PacedSteps<T> {
  /** Takes the address before its send; false when another run holds it. With no claim every address is sent. */
  claim?: (item: T) => Promise<boolean>
  /** Hands the message to the mail seam. Must not throw: deliver() never does. */
  send: (item: T) => Promise<SendResult>
  /** Writes what became of the address. A left address the loop never reached is not recorded: it was never claimed. */
  record: (item: T, verdict: PacedVerdict, result: SendResult) => Promise<void>
}

export interface PacedOptions {
  /** The time, as Date.now() counts it, after which no send starts. */
  deadline?: number | null
  /** The most calls to the mail service, tries again included. */
  maxSends?: number | null
  /** Waits; a test passes its own so no test waits for real. */
  wait?: (ms: number) => Promise<void>
  now?: () => number
}

const realWait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** How one answer is counted, once any tries again are spent. */
export function verdictOf(result: SendResult): PacedVerdict {
  if (result.ok) return 'sent'
  return classifyOnce(result) === 'later' ? 'left' : 'failed'
}

/** Sends to each address in turn, paced, and says what came of them all. Never throws for one address's fault. */
export async function sendPaced<T>(items: readonly T[], steps: PacedSteps<T>, options: PacedOptions = {}): Promise<PacedTally> {
  const wait = options.wait ?? realWait
  const now = options.now ?? Date.now
  const tally: PacedTally = { sent: 0, failed: 0, left: 0, skipped: 0, stopped: null }
  let calls = 0

  for (const item of items) {
    if (tally.stopped) {
      tally.left++
      continue
    }
    const outOfTime = options.deadline != null && now() >= options.deadline
    const outOfCalls = options.maxSends != null && calls >= options.maxSends
    if (outOfTime || outOfCalls) {
      tally.stopped = 'time'
      tally.left++
      continue
    }
    try {
      if (steps.claim && !(await steps.claim(item))) {
        tally.skipped++
        continue
      }
      if (calls > 0) await wait(SEND_INTERVAL_MS)
      let result = await steps.send(item)
      calls++
      for (const pause of TOO_FAST_WAITS_MS) {
        if (!tooFast(result)) break
        // A try again that would start past the deadline is not made: the address is left, as for any other stop.
        if (options.deadline != null && now() + pause >= options.deadline) break
        if (options.maxSends != null && calls >= options.maxSends) break
        await wait(pause)
        result = await steps.send(item)
        calls++
      }
      const verdict = verdictOf(result)
      await steps.record(item, verdict, result)
      if (verdict === 'sent') tally.sent++
      else if (verdict === 'failed') tally.failed++
      else {
        tally.left++
        tally.stopped = tooFast(result) ? 'too_fast' : 'service'
      }
    } catch (err) {
      // A database fault around one address: it is counted as not sent, and the loop goes on.
      console.error('paced send: one address could not be handled', err instanceof Error ? err.message : err)
      tally.failed++
    }
  }
  return tally
}
