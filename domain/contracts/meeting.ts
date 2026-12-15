// domain/contracts/meeting.ts
// The annual meeting's join details: GET /api/meeting (public, only what is filled in), and GET and PATCH
// /api/admin/meeting (the editors' form: all four fields, empty where not filled in). Rules for each value live in
// domain/meeting/details.ts, which the handler applies; the schemas here only fix the shape.
import { z } from 'zod'
import { MEETING_FIELDS, type MeetingField } from '../meeting/details'

const field = z.string()

/** What the public page receives: each field present only when it is filled in. */
export const publicMeetingResponseSchema = z.strictObject({
  meeting: z.strictObject({ ...Object.fromEntries(MEETING_FIELDS.map((f) => [f, field.optional()])) } as Record<MeetingField, z.ZodOptional<z.ZodString>>),
  /** When the details were last saved ("YYYY-MM-DD HH:MM:SS", UTC), or null while none are saved. */
  updatedAt: z.string().nullable().optional(),
})

const allFields = z.strictObject(Object.fromEntries(MEETING_FIELDS.map((f) => [f, field])) as Record<MeetingField, z.ZodString>)

/** The Admin form's read and the answer to a save. */
export const adminMeetingResponseSchema = z.strictObject({ meeting: allFields })

/** A save: all four fields, an empty one clearing it. */
export const adminMeetingRequestSchema = z.looseObject(Object.fromEntries(MEETING_FIELDS.map((f) => [f, field.nullish()])) as Record<MeetingField, z.ZodOptional<z.ZodNullable<z.ZodString>>>)
