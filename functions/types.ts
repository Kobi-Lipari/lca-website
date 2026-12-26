// functions/types.ts
import type { NameCheck } from '../domain/members/nameParts'
export interface Env {
  DB: D1Database
  /** Cloudflare Pages' binding to the site's built files; absent where the runtime gives none, as in a test. */
  ASSETS?: Fetcher
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
  STRIPE_SECRET_KEY: string
  STRIPE_WEBHOOK_SECRET: string
  RESEND_API_KEY: string
  FROM_EMAIL: string
  CONTACT_EMAIL: string
  SUPPORT_EMAIL: string
  REPLY_TO_EMAIL?: string
  /** Canonical public origin for links in outgoing mail. See utils/site. */
  SITE_URL?: string
  /**
   * R2 bucket holding club logos. Bound in wrangler.toml as CLUB_LOGOS — it
   * has always existed at runtime, it was just missing from this type, which
   * is why typecheck:functions failed on the two logo routes.
   */
  CLUB_LOGOS: R2Bucket
  /**
   * R2 bucket holding scoresheet photos (WS15): scans/<jobId>/<page> for 30 days after the scan, and
   * kept/<gameId>/<page> while the owner keeps the photo with the game. Bound in wrangler.toml as SCANS, to
   * lca-scans in production and lca-scans-preview on previews. Optional so a deployment without the binding answers
   * the scanner's upload with a clear 503.
   */
  SCANS?: R2Bucket
  /**
   * R2 bucket holding the mail archive's original messages, mail/YYYY/MM/<id>.eml, written by the lca-mail-archive Worker
   * (workers/mail-archive) and read by the Mail archive page's routes. Bound in wrangler.toml as MAIL_ARCHIVE, to
   * lca-mail-archive, once the bucket exists (held until then, as SCANS is). Optional so a site without the binding answers
   * the archive's routes with a clear 503 instead of failing.
   */
  MAIL_ARCHIVE?: R2Bucket
  /**
   * Key for the vision model behind the scoresheet scanner. A Cloudflare
   * secret in production and a line in .dev.vars locally. Optional so a
   * deployment without it serves a clear 503 from /api/scan instead of
   * failing at the model call.
   */
  ANTHROPIC_API_KEY?: string
  /**
   * The key the links in optional email are signed with (functions/utils/mail/links.ts), and, only while it is being
   * changed, the key before it, so links signed under the old key keep opening. Secrets of the production environment
   * alone, set by hand; never on the Preview environment, where no link is signed and every link answers that it isn't
   * working.
   */
  MAIL_LINK_SECRET?: string
  MAIL_LINK_SECRET_PREVIOUS?: string
  /**
   * The secret the expiring tokens in links are signed and sealed with (functions/utils/tokens.ts), and, only while it
   * is being changed, the one before it, so tokens made under the old secret keep reading; nothing is made under it.
   * Set by hand, one value for production and a different one for the Preview environment, each made from 32 random bytes
   * or more. Without it no token is made and every token read answers that the key is missing.
   */
  SIGNING_SECRET?: string
  SIGNING_SECRET_PREVIOUS?: string
  /**
   * Amazon SES's sending key, its id and its secret (functions/utils/mail/ses.ts), for the AWS account. Secrets of
   * the production environment and of the daily-emails worker alone, set by hand; never on the Preview environment, where
   * a message handed to Amazon SES makes no request and is answered as a missing key.
   */
  SES_ACCESS_KEY_ID?: string
  SES_SECRET_ACCESS_KEY?: string
  /**
   * The name of the Amazon SNS topic made for Amazon SES's bounces and spam reports, the one topic whose messages the
   * receiver (functions/api/mail/ses-events.ts) takes. A secret of the production environment of the Pages project
   * alone, set by hand, since the name holds the AWS account number, which stays out of the repository; never on the
   * Preview environment or the daily-emails worker. Without it the receiver answers 404 to everything.
   */
  SES_SNS_TOPIC_ARN?: string
  /**
   * The secret of the spam check's provider (functions/utils/spamCheck.ts), which checks on the server the token a
   * public form's widget hands it. Set by hand, with the site key beside it (VITE_TURNSTILE_SITE_KEY, read by the page),
   * before the first public form goes on. Without it every form that checks refuses in words.
   */
  TURNSTILE_SECRET_KEY?: string
  /**
   * The spam check's public site key, the same value the page is built with. Here it is the switch for the Contact
   * and Website help forms (functions/utils/spamCheck.ts, verifyFormSpamCheck): while it is empty or unset those two
   * endpoints do not ask for a token; once it is set they do, and TURNSTILE_SECRET_KEY must be set beside it.
   */
  VITE_TURNSTILE_SITE_KEY?: string
}

export interface MemberRow {
  id: string
  email: string
  full_name: string
  uscf_id: string | null
  membership_status: string
  membership_expiry: string | null
  role: string
  club_id: string | null
  created_at: string
  /** Set on a child's profile: the parent who manages it (family accounts). */
  guardian_id?: string | null
  uscf_rating?: number | null
  /** US Chess membership expiry from the nightly sync. */
  uscf_expiration?: string | null
  /** The name in two parts (domain/members/nameParts.ts); null until the name is split. */
  first_name?: string | null
  last_name?: string | null
  /** 'auto', 'check' or 'confirmed', or null while the name is not split. */
  name_check?: NameCheck | null
}

export interface ClubRow {
  id: string
  name: string
  city: string
  location: string | null
  description: string | null
  meeting_schedule: string | null
  contact_email: string | null
  created_at: string
}

/**
 * A row of tournaments as `SELECT *` returns it. sections and round_schedule
 * are the legacy JSON text, kept as a mirror of tournament_sections and
 * tournament_schedules: no handler returns them as they are, and none reads
 * sections from here (test/unit/sections-reader-audit.test.ts). A handler
 * answers with toTournamentResponse in functions/utils/events/sectionsRepo.ts.
 */
export interface TournamentRow {
  id: string
  name: string
  location: string
  venue: string | null
  date: string
  end_date: string | null
  entry_fee: number
  sections: string
  rounds: number
  max_players: number | null
  status: string
  description: string | null
  registration_deadline: string | null
  club_id: string | null
  created_by: string | null
  created_at: string
  registration_status: string
  registration_opens_at: string | null
  reminder_1_days_before: number | null
  reminder_1_enabled: number | null
  reminder_2_days_before: number | null
  reminder_2_enabled: number | null
  is_rated: number
  is_visible: number
  round_schedule: string | null
  registration_closes_at: string | null
  custom_details: string | null
  time_control: string | null
  registration_url: string | null
  eligibility: string | null
  organizer: string | null
  pairing_system: string
  early_deadline: string | null
  early_discount: number
  late_after: string | null
  late_fee: number
  member_discount: number
  accelerated: number
  keep_apart: string
  report_settings: string | null
  is_state_championship: number
  requires_lca_membership: number
  /** When the D22 notice went to the LCA admins, at the first publish; null until then (0059). */
  review_notified_at: string | null
  /** 1 while a regional representative's club event waits for an LCA admin's approval (0070). */
  needs_lca_approval: number
  /** When the approval was asked for; null until then (0070). */
  approval_requested_at: string | null
  /** When an LCA admin approved the event; null until then (0070). */
  approved_at: string | null
  /** The LCA admin who approved it, a members id; null until then (0070). */
  approved_by: string | null
  /** The scanner's sheet allowance for the event's directors; null is the default (0098). */
  scan_allowance: number | null
  /** The linked scanned game shown as the Key game; null until one is chosen (0098). */
  key_game_id: string | null
  /** When the event was cancelled, or null for an event that is on (0113). */
  cancelled_at: string | null
  /** 'idle', 'live' or 'finished' (0094). */
  live_state: string
  /** The round last published; null until one is (0094). */
  current_round: number | null
  /** The hall TV layout, 'cycle' or 'all' (0094). */
  tv_layout: string
  /** 1 when the hall TV also shows the standings (0094). */
  tv_show_standings: number
}

export interface RegistrationRow {
  id: string
  tournament_id: string
  member_id: string
  section: string
  payment_status: string
  registered_at: string
}

export interface TournamentDirectorRow {
  tournament_id: string
  member_id: string
  assigned_at: string
}

export interface TournamentGameRow {
  id: string
  tournament_id: string
  round: number
  board: number
  section: string
  white_member_id: string | null
  black_member_id: string | null
  result: string
  created_at: string
}
