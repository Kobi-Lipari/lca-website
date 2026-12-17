// domain/contracts/sponsors.ts
// The Sponsors group on Admin's Site settings page (sponsors): GET and PUT /api/admin/site-settings/sponsors, an LCA
// admin with the second sign-in step only, and the `sponsors` part of GET /api/site-settings, which anyone may read and
// which is there only while at least one sponsor is active. The words and rules are in domain/settings/sponsors.ts.
import { z } from 'zod'
import { MAX_SPONSORS, SPONSOR_LIMITS } from '../settings/sponsors'

/** One sponsor as saved. The rules (https only, no markup, real days) are checked by cleanSponsorSettings. */
export const sponsorSchema = z.strictObject({
  name: z.string().max(SPONSOR_LIMITS.name),
  link: z.string().max(SPONSOR_LIMITS.link),
  logo: z.string().max(SPONSOR_LIMITS.logo),
  message: z.string().max(SPONSOR_LIMITS.message),
  label: z.string().max(SPONSOR_LIMITS.label),
  activeFrom: z.string().max(10),
  activeUntil: z.string().max(10),
  order: z.number().int().min(0).max(99),
  /** Left out by an older form, which means not set. */
  level: z.string().max(20).optional(),
  /** Left out by an older form, which means no end. */
  showUntil: z.string().max(10).optional(),
})

export const sponsorSettingsSchema = z.strictObject({
  eventSeconds: z.number().int(),
  sponsorSeconds: z.number().int(),
  /** Left out by an older form, which means off. */
  randomOrder: z.boolean().optional(),
  /** The sponsorship package PDF's https address; left out or empty means none. */
  packageUrl: z.string().max(SPONSOR_LIMITS.link).optional(),
  sponsors: z.array(sponsorSchema).max(MAX_SPONSORS),
})

/** The page: the setting (null while none is saved), who last changed it, and which sponsors show today. */
export const adminSponsorsSchema = z.strictObject({
  value: sponsorSettingsSchema.nullable(),
  changedAt: z.string().nullable(),
  changedBy: z.string().nullable(),
  /** How many of the saved sponsors show today. */
  activeNow: z.number().int(),
})

/** One change: the whole setting, or null to clear it. */
export const adminSponsorsRequestSchema = z.strictObject({ value: sponsorSettingsSchema.nullable() })

export const publicSponsorSchema = z.strictObject({
  name: z.string(),
  link: z.string(),
  logo: z.string(),
  message: z.string(),
  label: z.string(),
})

export const publicSponsorsSchema = z.strictObject({
  eventSeconds: z.number().int(),
  sponsorSeconds: z.number().int(),
  randomOrder: z.boolean(),
  items: z.array(publicSponsorSchema).min(1).max(MAX_SPONSORS),
})

export type SponsorValue = z.infer<typeof sponsorSchema>
export type SponsorSettingsValue = z.infer<typeof sponsorSettingsSchema>
export type AdminSponsors = z.infer<typeof adminSponsorsSchema>
export type AdminSponsorsRequest = z.infer<typeof adminSponsorsRequestSchema>

/** The answer to an upload: the site's own address for the stored picture, and its size in pixels. */
export const sponsorLogoUploadResponseSchema = z.strictObject({ logo: z.string(), width: z.number().int(), height: z.number().int() })

/** One removal: the picture's address. The answer says whether a stored picture was deleted (false while a saved sponsor uses it). */
export const sponsorLogoRemoveRequestSchema = z.strictObject({ logo: z.string().max(300) })
export const sponsorLogoRemoveResponseSchema = z.strictObject({ deleted: z.boolean() })
