// domain/contracts/mailPeople.ts
// The contract of the letter pickers' member search, GET /api/admin/mail/people-search, behind requireListMailer: the
// members whose names hold the search words, by id and name alone. No address and no other field, so a sender who may
// write to members by name, the Media manager seat's holder among them, is never handed anyone's email address.
//
// The response schema is strict, like the other contracts: a key it does not name, an email among them, is refused.
import { z } from 'zod'
import { idSchema } from './common'

/** One member a picker may add: the id a send takes, and the name the picker shows. Nothing else. */
export const mailPersonSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
})

/** GET /api/admin/mail/people-search: one page of matches, by name, then id, and whether there are more after it. */
export const mailPeopleSearchResponseSchema = z.strictObject({
  people: z.array(mailPersonSchema),
  more: z.boolean(),
})

export type MailPerson = z.infer<typeof mailPersonSchema>
export type MailPeopleSearchResponse = z.infer<typeof mailPeopleSearchResponseSchema>
