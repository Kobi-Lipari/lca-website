// domain/contracts/meeting.ts
// The annual meeting's join details: GET /api/meeting (public, only what is filled in), and GET and PATCH
// /api/admin/meeting (the editors' form: all four fields, empty where not filled in). Rules for each value live in
// domain/meeting/details.ts, which the handler applies; the schemas here only fix the shape.
import { z } from 'zod'

const field = z.string()

/** What the public page receives: each field present only when it is filled in. */
export const publicMeetingResponseSchema = z.strictObject({
  meeting: z.strictObject({ joinUrl: field.optional(), meetingId: field.optional(), passcode: field.optional(), dialIn: field.optional() }),
})

const allFields = z.strictObject({ joinUrl: field, meetingId: field, passcode: field, dialIn: field })

/** The Admin form's read and the answer to a save. */
export const adminMeetingResponseSchema = z.strictObject({ meeting: allFields })

/** A save: all four fields, an empty one clearing it. */
export const adminMeetingRequestSchema = z.looseObject({
  joinUrl: field.nullish(), meetingId: field.nullish(), passcode: field.nullish(), dialIn: field.nullish(),
})
