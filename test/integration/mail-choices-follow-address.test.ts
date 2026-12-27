// test/integration/mail-choices-follow-address.test.ts
//
// A member who changes the address on their account keeps what they chose
// about optional email (functions/utils/mail/carryChoices.ts), through the
// real sign-in path (POST /api/me, which writes the new address) and the
// real gate every list send asks, on the D1 database built from the
// migrations. The harness's sign-in service answers `<member id>@test.lca`
// as the account's address, so a member seeded with another address is a
// member whose address has just changed. Made-up people and addresses only.
//
// - An unsubscribe from a list follows the member: the gate refuses list
//   mail to the new address, and the newsletter's count leaves them out.
// - "Stop all optional email" follows, with its time.
// - The source and the time of each choice are kept.
// - An 'in' does not follow, nor a spam report's mark, nor the do-not-send
//   list; event and account mail still reaches the new address.
// - A choice at the new address stays when it is the newer one, and gives
//   way when it is the older.
// - The old address keeps its rows, so a relative who still uses it stays
//   as they chose.
// - Nothing to carry writes nothing: no contact is made for the new address.
// - The same address in other letters or with spaces is no change.
// - A sign-in with no change of address writes nothing to the mail tables.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { onRequestPost as mePost } from '../../functions/api/me'
import { addressChanged, carryChoicesStatements } from '../../functions/utils/mail/carryChoices'
import { openGate } from '../../functions/utils/mail/gate'
import { newsletterCounts } from '../../functions/utils/mail/lists'
import { seedMailContact, seedMember } from './factories'
import { invoke, resetHarness } from './harness'

const OLD = 'player.one@old-mail.lca'
const newAddressOf = (memberId: string) => `${memberId}@test.lca`

const contactAt = (address: string) =>
  env.DB.prepare('SELECT id, optional_off_at, complained_at FROM mail_contacts WHERE address = ?').bind(address)
    .first<{ id: string; optional_off_at: string | null; complained_at: string | null }>()

const choicesAt = async (address: string) =>
  (await env.DB.prepare(
    `SELECT ch.list_id, ch.choice, ch.source, ch.updated_at FROM mail_list_choices ch
       JOIN mail_contacts c ON c.id = ch.contact_id WHERE c.address = ? ORDER BY ch.list_id`,
  ).bind(address).all<{ list_id: string; choice: string; source: string; updated_at: string }>()).results

const mailTables = async () => ({
  contacts: (await env.DB.prepare('SELECT * FROM mail_contacts ORDER BY address').all()).results,
  choices: (await env.DB.prepare('SELECT * FROM mail_list_choices ORDER BY contact_id, list_id').all()).results,
})

/** The member signs in after their address changed: the account's address is now the harness's. */
const signIn = (memberId: string) => invoke(mePost, { method: 'POST', as: memberId, path: '/api/me' })

const emailOf = async (memberId: string) =>
  (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(memberId).first<{ email: string }>())?.email

beforeEach(async () => {
  resetHarness()
  for (const table of ['mail_list_choices', 'mail_contacts', 'mail_do_not_send']) await env.DB.prepare(`DELETE FROM ${table}`).run()
  // Only the member of each case is in the newsletter's audience.
  await env.DB.prepare(`UPDATE members SET membership_status = 'none'`).run()
})

describe('a changed address keeps the member unsubscribed', () => {
  it('carries an unsubscribe to the new address, with its source and time', async () => {
    const id = await seedMember({ email: OLD, fullName: 'Player One' })
    await seedMailContact({ address: OLD, choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', source: 'link', at: '2026-11-02 09:30:00' } } })
    expect(await newsletterCounts(env.DB)).toMatchObject({ addresses: 1, turnedOff: 1, willGet: 0 })

    expect((await signIn(id)).status).toBe(201)

    expect(await emailOf(id)).toBe(newAddressOf(id))
    expect(await choicesAt(newAddressOf(id))).toEqual([
      { list_id: NEWSLETTER_LIST_ID, choice: 'out', source: 'link', updated_at: '2026-11-02 09:30:00' },
    ])
    const gate = await openGate(env.DB, [newAddressOf(id)], NEWSLETTER_LIST_ID)
    expect(gate.refusal(newAddressOf(id), 'optional', NEWSLETTER_LIST_ID)).toBe('opted_out')
    // The newsletter's own count leaves the member out, as it did before the change.
    expect(await newsletterCounts(env.DB)).toMatchObject({ addresses: 1, turnedOff: 1, willGet: 0 })
  })

  it('carries an unsubscribe from one list and leaves the other list on', async () => {
    const id = await seedMember({ email: OLD })
    await seedMailContact({ address: OLD, choices: { [TOURNAMENTS_LIST_ID]: { choice: 'out', source: 'preferences' } } })
    await signIn(id)
    const gate = await openGate(env.DB, [newAddressOf(id)], NEWSLETTER_LIST_ID)
    expect(gate.refusal(newAddressOf(id), 'optional', NEWSLETTER_LIST_ID)).toBeNull()
    const other = await openGate(env.DB, [newAddressOf(id)], TOURNAMENTS_LIST_ID)
    expect(other.refusal(newAddressOf(id), 'optional', TOURNAMENTS_LIST_ID)).toBe('opted_out')
  })

  it('carries "Stop all optional email" with its time', async () => {
    const id = await seedMember({ email: OLD })
    await seedMailContact({ address: OLD, optionalOffAt: '2026-10-20 18:00:00' })
    await signIn(id)
    expect((await contactAt(newAddressOf(id)))?.optional_off_at).toBe('2026-10-20 18:00:00')
    const gate = await openGate(env.DB, [newAddressOf(id)], NEWSLETTER_LIST_ID)
    expect(gate.refusal(newAddressOf(id), 'optional', NEWSLETTER_LIST_ID)).toBe('opted_out')
  })

  it('still lets event and account mail reach the new address', async () => {
    const id = await seedMember({ email: OLD })
    await seedMailContact({ address: OLD, optionalOffAt: '2026-10-20 18:00:00', choices: { [NEWSLETTER_LIST_ID]: { choice: 'out' } } })
    await signIn(id)
    const gate = await openGate(env.DB, [newAddressOf(id)], NEWSLETTER_LIST_ID)
    expect(gate.refusal(newAddressOf(id), 'event')).toBeNull()
  })

  it('leaves the old address as it was, for a relative who still uses it', async () => {
    const id = await seedMember({ email: OLD })
    const relative = await seedMember({ id: 'mem-relative-keeps-old' })
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(OLD, relative).run()
    await seedMailContact({ address: OLD, optionalOffAt: '2026-10-20 18:00:00', choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', at: '2026-11-02 09:30:00' } } })
    await signIn(id)
    expect((await contactAt(OLD))?.optional_off_at).toBe('2026-10-20 18:00:00')
    expect(await choicesAt(OLD)).toEqual([{ list_id: NEWSLETTER_LIST_ID, choice: 'out', source: 'link', updated_at: '2026-11-02 09:30:00' }])
  })
})

describe('what does not follow the member', () => {
  it('does not carry an "in": nothing is written for the new address', async () => {
    const id = await seedMember({ email: OLD })
    await seedMailContact({ address: OLD, choices: { [NEWSLETTER_LIST_ID]: { choice: 'in', source: 'preferences' } } })
    await signIn(id)
    expect(await emailOf(id)).toBe(newAddressOf(id))
    expect(await contactAt(newAddressOf(id))).toBeNull()
  })

  it('does not carry a spam report\'s mark, but carries the unsubscribe the report wrote', async () => {
    const id = await seedMember({ email: OLD })
    await seedMailContact({ address: OLD, complainedAt: '2026-11-05 12:00:00', choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', source: 'complaint', at: '2026-11-05 12:00:00' } } })
    await signIn(id)
    expect((await contactAt(newAddressOf(id)))?.complained_at).toBeNull()
    expect(await choicesAt(newAddressOf(id))).toEqual([{ list_id: NEWSLETTER_LIST_ID, choice: 'out', source: 'complaint', updated_at: '2026-11-05 12:00:00' }])
  })

  it('makes no contact for a spam report\'s mark alone', async () => {
    const id = await seedMember({ email: OLD })
    await seedMailContact({ address: OLD, complainedAt: '2026-11-05 12:00:00' })
    await signIn(id)
    expect(await contactAt(newAddressOf(id))).toBeNull()
  })

  it('does not carry the do-not-send list: a dead old address does not stop the new one', async () => {
    const id = await seedMember({ email: OLD })
    await env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason) VALUES (?, 'bounce')`).bind(OLD).run()
    await signIn(id)
    const gate = await openGate(env.DB, [newAddressOf(id)], NEWSLETTER_LIST_ID)
    expect(gate.refusal(newAddressOf(id), 'optional', NEWSLETTER_LIST_ID)).toBeNull()
    expect(gate.refusal(newAddressOf(id), 'event')).toBeNull()
  })

  it('writes nothing to the mail tables when the old address had no choices', async () => {
    const id = await seedMember({ email: OLD })
    await signIn(id)
    expect(await emailOf(id)).toBe(newAddressOf(id))
    expect(await mailTables()).toEqual({ contacts: [], choices: [] })
  })
})

describe('a choice already made at the new address', () => {
  it('stays when it is newer than the unsubscribe', async () => {
    const id = await seedMember({ id: 'mem-newer-in', email: OLD })
    await seedMailContact({ address: OLD, choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', at: '2026-11-02 09:30:00' } } })
    await seedMailContact({ address: newAddressOf(id), choices: { [NEWSLETTER_LIST_ID]: { choice: 'in', source: 'preferences', at: '2026-12-01 08:00:00' } } })
    await signIn(id)
    expect(await choicesAt(newAddressOf(id))).toEqual([{ list_id: NEWSLETTER_LIST_ID, choice: 'in', source: 'preferences', updated_at: '2026-12-01 08:00:00' }])
  })

  it('gives way when it is older than the unsubscribe', async () => {
    const id = await seedMember({ id: 'mem-older-in', email: OLD })
    await seedMailContact({ address: OLD, choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', source: 'preferences', at: '2026-11-02 09:30:00' } } })
    await seedMailContact({ address: newAddressOf(id), choices: { [NEWSLETTER_LIST_ID]: { choice: 'in', source: 'signup', at: '2026-06-01 08:00:00' } } })
    await signIn(id)
    expect(await choicesAt(newAddressOf(id))).toEqual([{ list_id: NEWSLETTER_LIST_ID, choice: 'out', source: 'preferences', updated_at: '2026-11-02 09:30:00' }])
  })

  it('keeps its own stop-all time and its own unsubscribe', async () => {
    const id = await seedMember({ id: 'mem-own-marks', email: OLD })
    await seedMailContact({ address: OLD, optionalOffAt: '2026-10-20 18:00:00', choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', at: '2026-11-02 09:30:00' } } })
    await seedMailContact({ address: newAddressOf(id), optionalOffAt: '2026-09-01 10:00:00', choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', source: 'preferences', at: '2026-09-01 10:00:00' } } })
    await signIn(id)
    expect((await contactAt(newAddressOf(id)))?.optional_off_at).toBe('2026-09-01 10:00:00')
    expect(await choicesAt(newAddressOf(id))).toEqual([{ list_id: NEWSLETTER_LIST_ID, choice: 'out', source: 'preferences', updated_at: '2026-09-01 10:00:00' }])
  })
})

describe('no change of address', () => {
  it('a sign-in with the same address writes nothing to the mail tables', async () => {
    const id = await seedMember({ id: 'mem-same-address' })
    await seedMailContact({ address: newAddressOf(id), choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', at: '2026-11-02 09:30:00' } } })
    const before = await mailTables()
    await signIn(id)
    await signIn(id)
    expect(await mailTables()).toEqual(before)
  })

  it('reads the same mailbox in other letters or with spaces as no change', () => {
    expect(addressChanged('Player.One@Old-Mail.lca ', 'player.one@old-mail.lca')).toBe(false)
    expect(addressChanged('', 'player.one@old-mail.lca')).toBe(false)
    expect(addressChanged('player.one@old-mail.lca', '')).toBe(false)
    expect(addressChanged(null, undefined)).toBe(false)
    expect(addressChanged('player.one@old-mail.lca', 'player.two@old-mail.lca')).toBe(true)
    expect(carryChoicesStatements(env.DB, ' A@b.lca', 'a@B.lca')).toEqual([])
    expect(carryChoicesStatements(env.DB, 'a@b.lca', 'c@b.lca')).toHaveLength(3)
  })

  it('carries from the old address however it was typed', async () => {
    const id = await seedMember({ email: '  Player.One@Old-Mail.lca ' })
    await seedMailContact({ address: OLD, choices: { [NEWSLETTER_LIST_ID]: { choice: 'out', at: '2026-11-02 09:30:00' } } })
    await signIn(id)
    expect(await choicesAt(newAddressOf(id))).toHaveLength(1)
  })
})
