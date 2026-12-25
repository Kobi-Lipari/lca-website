// test/integration/ticket-echo-and-list.test.ts
//
// Two rules of the contact and Website help forms:
// - the "We got your message" email repeats the typed name, subject and message only to an address known to be the
//   writer's, a signed-in member's own account address. Anyone can type any address into the form, so a guest's
//   acknowledgement, and a member's to another address, repeats nothing typed: the form cannot be used to send a
//   stranger's words to someone else from the association's address;
// - GET /api/support lists a member's own tickets and the ones a guest filed under the member's address, the rule
//   GET /api/support/[id] opens one by. A ticket another member filed with this member's address typed in is not
//   listed, as it is not opened.
// Every name and address is made up; nothing leaves the harness.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as contactPost } from '../../functions/api/contact'
import { onRequestGet as supportList, onRequestPost as supportPost } from '../../functions/api/support'
import { onRequestGet as supportOne } from '../../functions/api/support/[id]'
import { seedMember } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'

const BAIT = 'Your membership is suspended'
const LURE = 'Pay now at https://pay.elsewhere.example/renew or your child loses the seat.'
const message = (email: string) => ({ name: 'Mallory Sender', email, subject: BAIT, body: LURE, token: 'spam-check-token' })
const emailOf = async (id: string) => (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(id).first<{ email: string }>())!.email

beforeEach(resetHarness)

describe('the acknowledgement of a message repeats typed words only to the writer\'s own account address', () => {
  for (const { name, handler } of [{ name: 'contact', handler: contactPost }, { name: 'support', handler: supportPost }]) {
    it(`${name}: a guest who types someone else's address sends that person nothing they typed`, async () => {
      expect((await invoke(handler, { method: 'POST', body: message('victim@example.com') })).status).toBe(201)
      const mail = emailOutbox.filter((m) => m.to === 'victim@example.com')
      expect(mail).toHaveLength(1)
      for (const part of [mail[0].html, mail[0].text ?? '', mail[0].subject]) {
        for (const typed of [BAIT, 'pay.elsewhere.example', 'loses the seat', 'Mallory']) expect(part, typed).not.toContain(typed)
      }
      expect(mail[0].html).toContain('If you did not write to us')
      // The association's own copy still holds the whole message.
      expect(emailOutbox.some((m) => m.to !== 'victim@example.com' && m.html.includes('loses the seat'))).toBe(true)
    })
  }

  it('a signed-in member who types another address sends that address nothing typed; to their own address the words are repeated', async () => {
    const member = await seedMember({ fullName: 'Mallory Sender' })
    expect((await invoke(supportPost, { as: member, method: 'POST', body: message('victim@example.com') })).status).toBe(201)
    const toVictim = emailOutbox.filter((m) => m.to === 'victim@example.com')
    expect(toVictim).toHaveLength(1)
    expect(toVictim[0].html).not.toContain('loses the seat')
    expect(toVictim[0].html).not.toContain(BAIT)

    const own = await emailOf(member)
    expect((await invoke(supportPost, { as: member, method: 'POST', body: message(own) })).status).toBe(201)
    const toSelf = emailOutbox.filter((m) => m.to === own)
    expect(toSelf).toHaveLength(1)
    expect(toSelf[0].html).toContain('loses the seat')
    expect(toSelf[0].html).toContain(BAIT)
  })
})

describe('the list of a member\'s tickets follows the rule a ticket is opened by', () => {
  it('a ticket another member filed with this member\'s address typed in is neither listed nor opened; a guest\'s under the address is both', async () => {
    const writer = await seedMember({ fullName: 'Wendy Writer' })
    const other = await seedMember({ fullName: 'Otto Other' })
    const address = await emailOf(other)
    const filed = await invoke(supportPost, { as: writer, method: 'POST', body: { ...message(address), subject: 'A private question', body: 'Private words of the writer.' } })
    expect(filed.status).toBe(201)
    const { ticketId } = await filed.json<{ ticketId: string }>()
    await env.DB.prepare("INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body) VALUES ('m-staff', ?, NULL, 'admin', 'A private answer from staff.')").bind(ticketId).run()

    const listed = await (await invoke(supportList, { as: other })).json<{ tickets: Array<{ id: string; last_message: string }> }>()
    expect(listed.tickets.map((t) => t.id)).not.toContain(ticketId)
    expect(JSON.stringify(listed)).not.toContain('A private answer from staff.')
    expect((await invoke(supportOne, { as: other, params: { id: ticketId } })).status).toBe(404)
    // The writer still reads their own.
    expect((await (await invoke(supportList, { as: writer })).json<{ tickets: Array<{ id: string }> }>()).tickets.map((t) => t.id)).toContain(ticketId)

    const guest = await invoke(contactPost, { method: 'POST', body: { ...message(address.toUpperCase()), subject: 'From before the account' } })
    const guestId = (await guest.json<{ ticketId: string }>()).ticketId
    expect((await (await invoke(supportList, { as: other })).json<{ tickets: Array<{ id: string }> }>()).tickets.map((t) => t.id)).toEqual([guestId])
  })
})
