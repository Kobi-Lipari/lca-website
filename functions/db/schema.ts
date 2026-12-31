// functions/db/schema.ts
//
// The typed description of the D1 database for Drizzle's query builder
// (getDb in ./client.ts) and for drizzle-kit, which diffs it against
// drizzle/meta to write new migrations (npm run db:generate; see
// migrations/README.md). It was introspected with drizzle-kit pull from a
// local SQLite file built by applying migrations/*.sql in order
// (npm run db:local-sqlite), then reviewed by hand.
//
// The migrations are the source of truth. test/unit/schema-drift.test.ts
// compares every table and column here (name, type affinity, NOT NULL,
// default, primary key), every index and every foreign key with that local
// database, in both directions, so a migration that adds a column this file
// lacks fails the tests.
//
// What this file does not model, on purpose:
// - CHECK constraints (status lists and the like on tournaments,
//   registrations, payments, support tickets and messages, email campaigns
//   and recipients, announcements, posts, the feed cache and the old site
//   announcement). They stay in the migrations. Changing one means
//   rebuilding a table, which db:generate refuses (see migrations/README.md).
// - UNIQUE constraints written inside CREATE TABLE (lca_posts.slug,
//   tournament_reminders (member_id, tournament_id),
//   tournament_attendee_reminders (tournament_id, member_id,
//   reminder_number), tournament_games (tournament_id, round, board,
//   section)). SQLite backs them with unnamed indexes that Drizzle cannot
//   name, so declaring them here would make drizzle-kit believe in indexes
//   that do not exist. Named unique indexes (uniqueIndex below) are modelled.
// - The members role triggers (members_role_insert, members_role_update,
//   from 0046 and 0050) and the four triggers of 0053 that keep
//   tournament_sections, tournament_schedules and their rounds in step with
//   the tournaments.sections and round_schedule JSON columns, and fill
//   registrations.section_id and schedule_id, while code still writes only
//   the JSON. Triggers stay in hand-written migrations.
// - NULL in a TEXT primary key. SQLite allows it unless the column says NOT
//   NULL; Drizzle marks every primary key NOT NULL. No row has a NULL id.
//
// By hand after the pull: SQL defaults such as (datetime('now')) and
// (lower(hex(randomblob(8)))) were written out by drizzle-kit as quoted
// strings and are restored as sql`...`; the DEFAULT 0 on the four money
// columns of tournaments was missing; DESC columns and the WHERE of the
// partial index idx_seat_member_current were missing; the CHECK
// constraints it produced were wrong (every table got all of them) and are
// left out. 0/1 flags stay plain integers and dates stay text, because every
// existing query reads them that way.
//
// No runtime code imports this yet. Queries move to Drizzle only when a
// later change rewrites them.
import { sql } from 'drizzle-orm'
import { foreignKey, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

export const clubs = sqliteTable('clubs', {
  id: text().primaryKey(),
  name: text().notNull(),
  city: text().notNull(),
  location: text(),
  description: text(),
  meetingSchedule: text('meeting_schedule'),
  contactEmail: text('contact_email'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  color: text().default('#c8a94a'),
  imageUrl: text('image_url').default(sql`(NULL)`),
  region: text().default(sql`(NULL)`),
  latitude: real(),
  longitude: real(),
  // The club page's columns (WS09, migration 0066). Each is nullable or has a
  // default, and no answer reads them yet: the public answer and today's
  // admin answers name their columns (functions/utils/clubs/publicAnswer.ts
  // and adminAnswer.ts).
  /** The club's address part, /clubs/:slug: made from the name at the first save and kept on rename (domain/clubs/slug.ts). NULL until set; the unique index allows many NULLs. */
  slug: text(),
  /** The one sentence, or the club's own paragraphs. */
  aboutText: text('about_text'),
  /** The meeting statement in the club's own words; empty reads "Schedule not listed". */
  howWeMeetText: text('how_we_meet_text'),
  costText: text('cost_text'),
  welcomeText: text('welcome_text'),
  /** 1 when the club says it plays on weekends; set by the club on its page. */
  weekendPlay: integer('weekend_play').default(0).notNull(),
  /** 1 when the club says it welcomes school players; set by the club on its page. */
  scholasticFriendly: integer('scholastic_friendly').default(0).notNull(),
  /** A contact's public name, such as "Ray A."; contact_email stays private. */
  contactNamePublic: text('contact_name_public'),
  facebookUrl: text('facebook_url'),
  websiteUrl: text('website_url'),
  otherUrl: text('other_url'),
  /** The last save of the club's words. */
  toldUpdatedAt: text('told_updated_at'),
  /** Who made that save. No delete action: the member delete sets it to NULL first. */
  toldBy: text('told_by').references((): AnySQLiteColumn => members.id),
  /** The last monthly check, shown to keepers only. */
  lastConfirmedAt: text('last_confirmed_at'),
  /** Who made that check. No delete action: the member delete sets it to NULL first. */
  confirmedBy: text('confirmed_by').references((): AnySQLiteColumn => members.id),
},
(table) => [
  uniqueIndex('idx_clubs_slug').on(table.slug),
])

export const tournaments = sqliteTable('tournaments', {
  id: text().primaryKey(),
  name: text().notNull(),
  location: text().notNull(),
  venue: text(),
  date: text().notNull(),
  endDate: text('end_date'),
  entryFee: real('entry_fee').default(0).notNull(),
  sections: text().default('[]').notNull(),
  rounds: integer().default(4).notNull(),
  maxPlayers: integer('max_players'),
  status: text().default('upcoming').notNull(),
  description: text(),
  registrationDeadline: text('registration_deadline'),
  clubId: text('club_id').references(() => clubs.id),
  createdBy: text('created_by').references(() => members.id),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  registrationStatus: text('registration_status').default('draft').notNull(),
  registrationOpensAt: text('registration_opens_at'),
  reminder1DaysBefore: integer('reminder_1_days_before').default(7),
  reminder1Enabled: integer('reminder_1_enabled').default(1),
  reminder2DaysBefore: integer('reminder_2_days_before').default(1),
  reminder2Enabled: integer('reminder_2_enabled').default(1),
  isRated: integer('is_rated').default(1).notNull(),
  isVisible: integer('is_visible').default(1).notNull(),
  roundSchedule: text('round_schedule'),
  registrationClosesAt: text('registration_closes_at'),
  customDetails: text('custom_details'),
  timeControl: text('time_control'),
  registrationUrl: text('registration_url').default(sql`(NULL)`),
  eligibility: text().default(sql`(NULL)`),
  organizer: text().default(sql`(NULL)`),
  pairingSystem: text('pairing_system').default('uscf').notNull(),
  earlyDeadline: text('early_deadline'),
  earlyDiscount: real('early_discount').default(0).notNull(),
  lateAfter: text('late_after'),
  lateFee: real('late_fee').default(0).notNull(),
  // Retired (there is no member price): neither read nor written since 0054,
  // kept so no data is dropped.
  memberDiscount: real('member_discount').default(0).notNull(),
  accelerated: integer().default(0).notNull(),
  keepApart: text('keep_apart').default('family').notNull(),
  reportSettings: text('report_settings'),
  isStateChampionship: integer('is_state_championship').default(0).notNull(),
  // Entering needs a current LCA membership (domain/membership/requirement.ts).
  // On by default; club-run events start with it off (0054).
  requiresLcaMembership: integer('requires_lca_membership').default(1).notNull(),
  // When the D22 notice to the LCA admins went, at this event's first publish; it is sent only while NULL (0059).
  reviewNotifiedAt: text('review_notified_at'),
  // A regional representative's club event waits for an LCA admin's approval
  // before it lists (0070): 1 marks the wait, and the three columns after it
  // say when it was asked for, when it was given and by whom. Nothing writes
  // them yet; the public answers leave all four out (MANAGER_ONLY_TOURNAMENT_KEYS).
  needsLcaApproval: integer('needs_lca_approval').default(0).notNull(),
  approvalRequestedAt: text('approval_requested_at'),
  approvedAt: text('approved_at'),
  approvedBy: text('approved_by').references(() => members.id),
  /** The event's address part for the events list and feeds (0093): its id until a rename of the address is wanted. NULL until set; the unique index allows many NULLs. */
  slug: text(),
  // The scanner (WS15, migration 0098). scan_allowance: the sheets the event's directors may scan, set by an LCA admin;
  // null is two sheets for each game in the published pairings. key_game_id: the one linked game the results page
  // shows as the Key game once the event is finalized. Nothing writes either yet; the public answers leave both out
  // (MANAGER_ONLY_TOURNAMENT_KEYS).
  scanAllowance: integer('scan_allowance'),
  keyGameId: text('key_game_id').references((): AnySQLiteColumn => scannedGames.id, { onDelete: 'set null' }),
  // Live mode (0094). live_state is 'idle', 'live' or 'finished' (a CHECK in
  // the migration); publishing a round sets 'live' and current_round.
  liveState: text('live_state').default('idle').notNull(),
  currentRound: integer('current_round'),
  // The hall TV: 'cycle' or 'all' (a CHECK in the migration), and whether it shows standings.
  tvLayout: text('tv_layout').default('cycle').notNull(),
  tvShowStandings: integer('tv_show_standings').default(1).notNull(),
  // When the event was cancelled (0113), as datetime('now') writes it; NULL for an event that is on. A cancelled
  // event keeps every row it had: its entries, payments, pairings and results.
  cancelledAt: text('cancelled_at'),
},
(table) => [
  index('idx_tournaments_club_id').on(table.clubId),
  index('idx_tournaments_status').on(table.status),
  uniqueIndex('idx_tournaments_slug').on(table.slug),
])

// One row per section of a tournament (0052). tournaments.sections, the JSON
// column, stays and stays authoritative until the code reads this table;
// the 0053 triggers copy it here on every write. Rows are archived, never
// deleted, so an entry or a game always finds its section. A null
// fee_regular means the tournament's entry_fee. A null fee_early or
// fee_late means that tier is worked out when read, from the tournament's
// own early_deadline, early_discount, late_after and late_fee; neither is
// ever a stored copy of those columns.
export const tournamentSections = sqliteTable('tournament_sections', {
  id: text().default(sql`(lower(hex(randomblob(8))))`).primaryKey(),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  position: integer().default(0).notNull(),
  name: text().notNull(),
  feeRegular: real('fee_regular'),
  feeEarly: real('fee_early'),
  feeLate: real('fee_late'),
  cap: integer(),
  prizeFund: text('prize_fund'),
  ratingMin: integer('rating_min'),
  ratingMax: integer('rating_max'),
  unratedOk: integer('unrated_ok'),
  gradeMin: integer('grade_min'),
  gradeMax: integer('grade_max'),
  rulesSet: integer('rules_set').default(0).notNull(),
  prizesJson: text('prizes_json'),
  extraJson: text('extra_json'),
  archivedAt: text('archived_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  // Where the section plays, for its card ('Boards 1 to 20, main hall'); left off when empty (0094).
  roomNote: text('room_note'),
},
(table) => [
  index('idx_tournament_sections_tournament_id').on(table.tournamentId),
  uniqueIndex('idx_tournament_sections_live_name').on(table.tournamentId, table.name).where(sql`archived_at IS NULL`),
])

// The round times of a tournament (0052). Every tournament has one live
// primary schedule, filled from tournaments.round_schedule by the 0053
// triggers. A null time_control means the tournament's own.
export const tournamentSchedules = sqliteTable('tournament_schedules', {
  id: text().default(sql`(lower(hex(randomblob(8))))`).primaryKey(),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  position: integer().default(0).notNull(),
  label: text().default('Main schedule').notNull(),
  timeControl: text('time_control'),
  isPrimary: integer('is_primary').default(0).notNull(),
  mergeRound: integer('merge_round'),
  archivedAt: text('archived_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_tournament_schedules_tournament_id').on(table.tournamentId),
  uniqueIndex('idx_tournament_schedules_primary').on(table.tournamentId).where(sql`is_primary = 1 AND archived_at IS NULL`),
])

export const tournamentScheduleRounds = sqliteTable('tournament_schedule_rounds', {
  scheduleId: text('schedule_id').notNull().references(() => tournamentSchedules.id, { onDelete: 'cascade' }),
  round: integer().notNull(),
  date: text(),
  time: text(),
},
(table) => [
  primaryKey({ columns: [table.scheduleId, table.round], name: 'tournament_schedule_rounds_schedule_id_round_pk' }),
])

export const registrations = sqliteTable('registrations', {
  id: text().primaryKey(),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id),
  memberId: text('member_id').notNull().references(() => members.id),
  section: text().notNull(),
  paymentStatus: text('payment_status').default('pending').notNull(),
  registeredAt: text('registered_at').default(sql`(datetime('now'))`).notNull(),
  byeRounds: text('bye_rounds'),
  withdrawnAt: text('withdrawn_at'),
  checkedInAt: text('checked_in_at'),
  ratingAtEntry: integer('rating_at_entry'),
  grade: text(),
  waitlistedAt: text('waitlisted_at'),
  // Filled by the 0053 triggers from section (the name) and the primary
  // schedule. No ON DELETE: section and schedule rows are archived, never
  // deleted, while an entry points at them.
  sectionId: text('section_id').references(() => tournamentSections.id),
  scheduleId: text('schedule_id').references(() => tournamentSchedules.id),
},
(table) => [
  index('idx_registrations_member_id').on(table.memberId),
  index('idx_registrations_tournament_id').on(table.tournamentId),
  index('idx_registrations_section_id').on(table.sectionId),
  index('idx_registrations_schedule_id').on(table.scheduleId),
])

export const clubOfficers = sqliteTable('club_officers', {
  id: text().primaryKey(),
  clubId: text('club_id').notNull().references(() => clubs.id),
  memberId: text('member_id').notNull().references(() => members.id),
  role: text().notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_club_officers_club_id').on(table.clubId),
])

export const clubNews = sqliteTable('club_news', {
  id: text().primaryKey(),
  clubId: text('club_id').notNull().references(() => clubs.id),
  title: text().notNull(),
  newsDate: text('news_date').notNull(),
  excerpt: text().notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  // The last day (YYYY-MM-DD) the post shows on the public lists (0110). Null on a post made before
  // then, which counts as its news date plus 30 days (domain/news/activeWindow.ts).
  activeUntil: text('active_until'),
},
(table) => [
  index('idx_club_news_club_id').on(table.clubId),
])

export const tournamentDirectors = sqliteTable('tournament_directors', {
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  assignedAt: text('assigned_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_tournament_directors_member_id').on(table.memberId),
  primaryKey({ columns: [table.tournamentId, table.memberId], name: 'tournament_directors_tournament_id_member_id_pk' }),
])

export const tournamentReminders = sqliteTable('tournament_reminders', {
  id: text().primaryKey(),
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  email: text().notNull(),
  sentRegistrationOpen: integer('sent_registration_open').default(0).notNull(),
  sentWeekBefore: integer('sent_week_before').default(0).notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  registrationOpenedNotifiedAt: text('registration_opened_notified_at'),
},
(table) => [
  index('idx_tournament_reminders_member_id').on(table.memberId),
  index('idx_tournament_reminders_tournament_id').on(table.tournamentId),
])

export const tournamentAttendeeReminders = sqliteTable('tournament_attendee_reminders', {
  id: text().primaryKey(),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  reminderNumber: integer('reminder_number').notNull(),
  sentAt: text('sent_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_attendee_reminders_tournament_id').on(table.tournamentId),
])

export const contactMessages = sqliteTable('contact_messages', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull(),
  subject: text().notNull(),
  body: text().notNull(),
  status: text().default('unread').notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
})

export const supportTickets = sqliteTable('support_tickets', {
  id: text().primaryKey(),
  memberId: text('member_id').references(() => members.id, { onDelete: 'set null' }),
  name: text().notNull(),
  email: text().notNull(),
  subject: text().notNull(),
  status: text().default('open').notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
  seatId: text('seat_id').references(() => boardMembers.id),
  number: integer(),
  // NULL for an ordinary ticket; else 'listing_report', 'event_report' or 'payout_request' (0059).
  kind: text(),
  // The clearinghouse listing or the tournament the ticket is about (0059).
  aboutId: text('about_id'),
},
(table) => [
  uniqueIndex('idx_support_tickets_number').on(table.number),
  index('idx_support_tickets_seat_id').on(table.seatId),
  index('idx_support_tickets_status').on(table.status),
  index('idx_support_tickets_member_id').on(table.memberId),
])

export const supportMessages = sqliteTable('support_messages', {
  id: text().primaryKey(),
  ticketId: text('ticket_id').notNull().references(() => supportTickets.id, { onDelete: 'cascade' }),
  senderId: text('sender_id'),
  senderType: text('sender_type').notNull(),
  body: text().notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  isNote: integer('is_note').default(0).notNull(),
  loggedBy: text('logged_by').references(() => members.id),
  occurredAt: text('occurred_at'),
},
(table) => [
  index('idx_support_messages_notes').on(table.ticketId, table.isNote),
  index('idx_support_messages_ticket_id').on(table.ticketId),
])

export const boardMembers = sqliteTable('board_members', {
  id: text().default(sql`(lower(hex(randomblob(8))))`).primaryKey(),
  role: text().notNull(),
  name: text().notNull(),
  email: text(),
  sortOrder: integer('sort_order').default(0),
  createdAt: text('created_at').default(sql`(datetime('now'))`),
  slug: text(),
  category: text().default('officer').notNull(),
  isActive: integer('is_active').default(1).notNull(),
  isShared: integer('is_shared').default(0).notNull(),
  photoUrl: text('photo_url'),
  // A short bio of the seat shown on the Board page while no member holds
  // it; a holder's own bio is members.board_bio.
  bio: text(),
  // 1 when the seat is shown publicly (the Board page, the contact form);
  // 0 keeps it off every public read while its holder keeps what it gives.
  isListed: integer('is_listed').default(1).notNull(),
},
(table) => [
  uniqueIndex('idx_board_members_slug').on(table.slug),
])

export const governanceDocuments = sqliteTable('governance_documents', {
  id: text().default(sql`(lower(hex(randomblob(8))))`).primaryKey(),
  category: text().notNull(),
  title: text().notNull(),
  filename: text(),
  fileUrl: text('file_url'),
  docDate: text('doc_date'),
  year: integer(),
  createdAt: text('created_at').default(sql`(datetime('now'))`),
  content: text(),
})

/** External tournaments an admin or a club rep added by hand (0102). Read beside the feed's `clearinghouse` rows, marked as manually added. */
export const manualEvents = sqliteTable('manual_events', {
  id: text().primaryKey(),
  name: text().notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  organizer: text(),
  city: text(),
  state: text(),
  venue: text(),
  ratingSystem: text('rating_system'),
  eligibility: text(),
  contact: text(),
  link: text(),
  /** The member who added it, kept by id with no foreign key so deleting the member leaves the event. */
  createdBy: text('created_by'),
  createdAt: text('created_at').default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`),
  /** When an LCA admin approved it (0103). An entry by an admin is approved on save; one by a club rep stays out of the public read until an admin approves it, and a change by a rep clears it again. */
  reviewedAt: text('reviewed_at'),
  /** The admin who approved it, kept by id with no foreign key. */
  reviewedBy: text('reviewed_by'),
  /** The address of its partner page, /tournaments/p/:slug (0109): made from the title and start date, unique across manual events and the clearinghouse's slugs, never changed by an edit. NULL only before the backfill. */
  slug: text(),
},
(table) => [
  uniqueIndex('idx_manual_events_slug').on(table.slug),
  index('idx_manual_events_start_date').on(table.startDate),
  index('idx_manual_events_state').on(table.state),
])

/** Pairs of external events an admin said are NOT the same event (0103), so the read-time merge leaves them as two cards. */
export const eventMergeOverrides = sqliteTable('event_merge_overrides', {
  /** The two event ids in sorted order joined by "|" (domain/events/dedupe.ts pairKey). */
  pairKey: text('pair_key').primaryKey(),
  createdBy: text('created_by'),
  createdAt: text('created_at').default(sql`(datetime('now'))`),
})

export const clearinghouse = sqliteTable('clearinghouse', {
  id: text().primaryKey(),
  name: text().notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  organizer: text(),
  city: text(),
  state: text(),
  venue: text(),
  ratingSystem: text('rating_system'),
  eligibility: text(),
  contact: text(),
  link: text(),
  isLca: integer('is_lca').default(0),
  syncedAt: text('synced_at').default(sql`(datetime('now'))`),
  /** The partner page's address part, /tournaments/p/:slug (0093): the id the sync makes from the name and start date, so it never changes for a listing. */
  slug: text(),
},
(table) => [
  index('idx_clearinghouse_state').on(table.state),
  index('idx_clearinghouse_start_date').on(table.startDate),
  uniqueIndex('idx_clearinghouse_slug').on(table.slug),
])

export const payments = sqliteTable('payments', {
  id: text().primaryKey(),
  memberId: text('member_id').references(() => members.id),
  amount: real().notNull(),
  type: text().notNull(),
  referenceId: text('reference_id').notNull(),
  status: text().default('pending').notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  stripeSessionId: text('stripe_session_id'),
  stripePaymentIntent: text('stripe_payment_intent'),
  // The payer's name as it was, written when their account is deleted and member_id emptied (0075).
  payerName: text('payer_name'),
  // When a checkout last began for this row (0075); Pay now reuses an older row, so created_at does not say.
  checkoutAt: text('checkout_at'),
  // For a membership priced by age: the line the buyer ticked, saying who the price is for (0114).
  priceConfirmed: text('price_confirmed'),
},
(table) => [
  index('idx_payments_member_id').on(table.memberId),
  // Entries and webhooks find their payment by the entry it pays for and by the Stripe session (0082).
  index('idx_payments_reference_id').on(table.referenceId),
  index('idx_payments_stripe_session_id').on(table.stripeSessionId),
])

export const tournamentGames = sqliteTable('tournament_games', {
  id: text().primaryKey(),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  round: integer().notNull(),
  board: integer().notNull(),
  section: text().notNull(),
  whiteMemberId: text('white_member_id').references(() => members.id),
  blackMemberId: text('black_member_id').references(() => members.id),
  result: text().default('pending').notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  // The section row of `section` (0094, filled for every existing game); `section` stays written beside it.
  sectionId: text('section_id').references(() => tournamentSections.id),
  // The director or admin who confirmed or entered the result, and when (0094).
  resultConfirmedBy: text('result_confirmed_by').references(() => members.id),
  resultConfirmedAt: text('result_confirmed_at'),
},
(table) => [
  index('idx_tournament_games_tournament_id').on(table.tournamentId),
])

// A round shown to the public, one row for each section (0094). Its absence
// means the round is not published for that section; version counts re-publishes.
export const roundPublications = sqliteTable('round_publications', {
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id),
  round: integer().notNull(),
  sectionId: text('section_id').notNull().references(() => tournamentSections.id),
  publishedAt: text('published_at').notNull(),
  publishedBy: text('published_by').references(() => members.id),
  version: integer().default(1).notNull(),
},
(table) => [
  primaryKey({ columns: [table.tournamentId, table.round, table.sectionId], name: 'round_publications_tournament_id_round_section_id_pk' }),
])

// A player's report of a game's result (0094). tournament_games.result stays
// the only result; a report is kept as it was made, and its status says what
// became of it. At most one open report for each game and player.
export const resultReports = sqliteTable('result_reports', {
  id: integer().primaryKey({ autoIncrement: true }),
  gameId: text('game_id').notNull().references(() => tournamentGames.id, { onDelete: 'cascade' }),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id),
  round: integer().notNull(),
  reporterMemberId: text('reporter_member_id').notNull().references(() => members.id),
  reporterSide: text('reporter_side').notNull(),
  result: text().notNull(),
  status: text().default('open').notNull(),
  reportedAt: text('reported_at').default(sql`(datetime('now'))`).notNull(),
  resolvedBy: text('resolved_by').references(() => members.id),
  resolvedAt: text('resolved_at'),
},
(table) => [
  uniqueIndex('idx_result_reports_open').on(table.gameId, table.reporterMemberId).where(sql`status = 'open'`),
  index('idx_result_reports_queue').on(table.tournamentId, table.round, table.status),
])

// The outbox of the site's own queued emails (0101): one row for each message to one person, its dedupe key held
// unique so a message made twice is sent once. status is 'queued', 'sent' or 'failed' (a CHECK in the migration).
export const notifications = sqliteTable('notifications', {
  id: integer().primaryKey({ autoIncrement: true }),
  kind: text().notNull(),
  channel: text().default('email').notNull(),
  memberId: text('member_id').references(() => members.id, { onDelete: 'cascade' }),
  email: text(),
  dedupeKey: text('dedupe_key'),
  payloadJson: text('payload_json').notNull(),
  status: text().default('queued').notNull(),
  attempts: integer().default(0).notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  sentAt: text('sent_at'),
},
(table) => [
  uniqueIndex('notifications_dedupe_key_unique').on(table.dedupeKey),
  // The sender's read (a kind, queued) and the cleanup's (old rows), without scanning the whole outbox (0108).
  index('idx_notifications_kind_status').on(table.kind, table.status),
])

// A row turns round emails off for one person on one entry (0101); no row means they are on.
export const roundAlertOptouts = sqliteTable('round_alert_optouts', {
  registrationId: text('registration_id').notNull().references(() => registrations.id, { onDelete: 'cascade' }),
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  primaryKey({ columns: [table.registrationId, table.memberId], name: 'round_alert_optouts_registration_id_member_id_pk' }),
])

// Whom a person follows (0101): a player, a club or an event. target_kind is 'player', 'club' or 'event' (a CHECK in the migration).
export const follows = sqliteTable('follows', {
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  targetKind: text('target_kind').notNull(),
  targetKey: text('target_key').notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  primaryKey({ columns: [table.memberId, table.targetKind, table.targetKey], name: 'follows_member_id_target_kind_target_key_pk' }),
  // Who follows this player or event, for the round emails' read of followers (0108).
  index('idx_follows_target').on(table.targetKind, table.targetKey),
])

export const emailCampaigns = sqliteTable('email_campaigns', {
  id: text().primaryKey(),
  subject: text().notNull(),
  bodyHtml: text('body_html').notNull(),
  filterJson: text('filter_json').notNull(),
  totalRecipients: integer('total_recipients').default(0).notNull(),
  sentCount: integer('sent_count').default(0).notNull(),
  failedCount: integer('failed_count').default(0).notNull(),
  status: text().default('sending').notNull(),
  createdBy: text('created_by').references(() => members.id),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  completedAt: text('completed_at'),
  /** The list a list campaign goes out on (mail_lists.id, with no foreign key); null for Group email's other audiences. */
  listId: text('list_id'),
  /** Recipients left out at send time because they turned the list off or their address stopped receiving mail after the send was made. */
  skippedCount: integer('skipped_count').default(0).notNull(),
  /**
   * When a send was taken out of the newsletter page's "Your last newsletters" for everyone (migration 0078): the send,
   * its counts, its recipients and its activity rows are all kept; only that list stops showing it. Empty while shown.
   */
  hiddenAt: text('hidden_at'),
},
(table) => [
  index('idx_campaigns_status').on(table.status),
])

export const siteAnnouncement = sqliteTable('site_announcement', {
  id: integer().primaryKey(),
  enabled: integer().default(0).notNull(),
  message: text().default('').notNull(),
  linkUrl: text('link_url'),
  linkLabel: text('link_label'),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
  updatedBy: text('updated_by'),
})

export const facebookFeedCache = sqliteTable('facebook_feed_cache', {
  id: integer().primaryKey(),
  postsJson: text('posts_json').default('[]').notNull(),
  cachedAt: text('cached_at'),
})

export const instagramFeedCache = sqliteTable('instagram_feed_cache', {
  id: integer().primaryKey(),
  postsJson: text('posts_json').default('[]').notNull(),
  cachedAt: text('cached_at'),
})

export const boardSeatAssignments = sqliteTable('board_seat_assignments', {
  id: text().default(sql`(lower(hex(randomblob(8))))`).primaryKey(),
  seatId: text('seat_id').notNull().references(() => boardMembers.id, { onDelete: 'cascade' }),
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  startedAt: text('started_at').default(sql`(datetime('now'))`).notNull(),
  endedAt: text('ended_at'),
  appointedBy: text('appointed_by').references(() => members.id),
  note: text(),
},
(table) => [
  uniqueIndex('idx_seat_member_current').on(table.seatId, table.memberId).where(sql`ended_at IS NULL`),
  index('idx_seat_assignments_member').on(table.memberId, table.endedAt),
])

export const adminAuditLog = sqliteTable('admin_audit_log', {
  id: text().primaryKey(),
  // Both empty once the member who acted is deleted (0075); actor_label then holds their name as it was.
  actorId: text('actor_id').references(() => members.id),
  actorEmail: text('actor_email'),
  actorLabel: text('actor_label'),
  action: text().notNull(),
  targetMemberId: text('target_member_id').references(() => members.id),
  targetLabel: text('target_label'),
  detail: text(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_admin_audit_action').on(table.action, sql`created_at DESC`),
  index('idx_admin_audit_actor').on(table.actorId, sql`created_at DESC`),
  index('idx_admin_audit_created').on(sql`created_at DESC`),
])

export const siteAnnouncements = sqliteTable('site_announcements', {
  id: text().primaryKey(),
  enabled: integer().default(1).notNull(),
  message: text().default('').notNull(),
  linkUrl: text('link_url'),
  linkLabel: text('link_label'),
  tone: text().default('gold').notNull(),
  size: text().default('default').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  startsAt: text('starts_at'),
  endsAt: text('ends_at'),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
  updatedBy: text('updated_by'),
},
(table) => [
  index('idx_announcements_active').on(table.enabled, table.sortOrder),
])

export const uscfRatingHistory = sqliteTable('uscf_rating_history', {
  id: text().primaryKey(),
  memberId: text('member_id').notNull().references(() => members.id),
  ratingSystem: text('rating_system').notNull(),
  rating: integer().notNull(),
  isProvisional: integer('is_provisional').default(0).notNull(),
  gamesPlayed: integer('games_played'),
  ratingFloor: integer('rating_floor'),
  effectiveDate: text('effective_date'),
  recordedAt: text('recorded_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_rating_history_latest').on(table.memberId, table.ratingSystem, sql`recorded_at DESC`),
  index('idx_rating_history_member').on(table.memberId, table.ratingSystem, table.recordedAt),
])

export const scanUsage = sqliteTable('scan_usage', {
  memberId: text('member_id').notNull().references(() => members.id),
  day: text().notNull(),
  count: integer().default(0).notNull(),
},
(table) => [
  primaryKey({ columns: [table.memberId, table.day], name: 'scan_usage_member_id_day_pk' }),
])

/**
 * One upload to the scanner (WS15, migration 0098): its 1 to 3 pages, the reading of each as written, and how the
 * reading went. The photos are in the SCANS bucket under scans/<id>/<page> for 30 days. status and kind are held by
 * CHECKs in the migration.
 */
export const scanJobs = sqliteTable('scan_jobs', {
  id: text().primaryKey(),
  startedBy: text('started_by').notNull().references(() => members.id),
  kind: text().default('player').notNull(),
  gameId: text('game_id').references(() => tournamentGames.id, { onDelete: 'set null' }),
  tournamentId: text('tournament_id').references(() => tournaments.id),
  pages: integer().notNull(),
  status: text().default('reading').notNull(),
  readingJson: text('reading_json'),
  notesJson: text('notes_json'),
  sheetResult: text('sheet_result'),
  sentToTdAt: text('sent_to_td_at'),
  tdResolvedAt: text('td_resolved_at'),
  tdResolvedBy: text('td_resolved_by').references(() => members.id),
  photosDeletedAt: text('photos_deleted_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  finishedAt: text('finished_at'),
},
(table) => [
  index('idx_scan_jobs_status').on(table.status, table.createdAt),
  index('idx_scan_jobs_event').on(table.tournamentId, table.kind),
])

/**
 * A scanned game (WS15, migration 0098): a private draft from the moment its upload lands, owned by one profile.
 * Only me is no share_slug and no linked_at; share_slug is Anyone with the link; linked_at puts a tied game on its
 * event's crosstable. status and result are held by CHECKs in the migration.
 */
export const scannedGames = sqliteTable('scanned_games', {
  id: text().primaryKey(),
  jobId: text('job_id').notNull().references(() => scanJobs.id),
  memberId: text('member_id').notNull().references(() => members.id),
  suggestedMemberId: text('suggested_member_id').references(() => members.id),
  status: text().default('reading').notNull(),
  flagsOpen: integer('flags_open'),
  fixesJson: text('fixes_json'),
  pgn: text(),
  finalFen: text('final_fen'),
  moveCount: integer('move_count'),
  whiteName: text('white_name'),
  blackName: text('black_name'),
  whiteRating: integer('white_rating'),
  blackRating: integer('black_rating'),
  eventName: text('event_name'),
  section: text(),
  round: integer(),
  board: integer(),
  playedOn: text('played_on'),
  result: text(),
  gameId: text('game_id').references(() => tournamentGames.id, { onDelete: 'set null' }),
  /** The tournament game the reading matched the sheet to, offered as "Is this Round 4, Board 6?"; not a tie. */
  suggestedGameId: text('suggested_game_id').references(() => tournamentGames.id, { onDelete: 'set null' }),
  linkedAt: text('linked_at'),
  linkedBy: text('linked_by').references(() => members.id),
  hiddenByOpponentAt: text('hidden_by_opponent_at'),
  hiddenBy: text('hidden_by').references(() => members.id),
  shareSlug: text('share_slug'),
  keepPhoto: integer('keep_photo').default(0).notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  updatedAt: text('updated_at'),
},
(table) => [
  index('idx_scanned_games_member').on(table.memberId, table.createdAt),
  index('idx_scanned_games_job').on(table.jobId),
  uniqueIndex('idx_scanned_games_share_slug').on(table.shareSlug),
  uniqueIndex('idx_scanned_games_linked').on(table.gameId).where(sql`linked_at IS NOT NULL`),
])

/**
 * One row per named setting an admin edits from the site (key, value, who and when). The first user is the annual
 * meeting's join details, key 'annual_meeting', whose value is a small JSON object; see functions/utils/admin/meetingDetails.ts.
 */
export const siteSettings = sqliteTable('site_settings', {
  key: text().primaryKey(),
  value: text().notNull(),
  /** The member's id as it was, with no foreign key: deleting a member must never be blocked by a setting they once saved (the audit row keeps who). */
  updatedBy: text('updated_by'),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
})

export const lcaPosts = sqliteTable('lca_posts', {
  id: text().primaryKey(),
  slug: text().notNull(),
  title: text().notNull(),
  summary: text().default('').notNull(),
  bodyHtml: text('body_html').default('').notNull(),
  imageUrl: text('image_url'),
  linkUrl: text('link_url'),
  linkLabel: text('link_label'),
  status: text().default('draft').notNull(),
  pinned: integer().default(0).notNull(),
  publishedAt: text('published_at'),
  createdBy: text('created_by').references(() => members.id),
  updatedBy: text('updated_by').references(() => members.id),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
  // The News rebuild (0097). The values of category ('results', 'announcements', 'clubs',
  // 'scholastic', 'board') and source ('lca', 'facebook') are one constant in
  // domain/news/categories.ts, checked in code, so a list change is not a table rebuild.
  category: text(),
  source: text().default('lca').notNull(),
  // A mirrored post of the LCA Facebook page: its id, its address, and the times and
  // people that gave it a page of its own (promoted) or took it off the site (hidden).
  facebookPostId: text('facebook_post_id'),
  facebookUrl: text('facebook_url'),
  // When the post went up on Facebook (an ISO time, UTC): what the sync's window is held against.
  facebookCreatedAt: text('facebook_created_at'),
  promotedAt: text('promoted_at'),
  promotedBy: text('promoted_by').references(() => members.id),
  hiddenAt: text('hidden_at'),
  hiddenBy: text('hidden_by').references(() => members.id),
  // The one pin's last day; the pin drops off by itself after it.
  pinnedUntil: text('pinned_until'),
  // The last day (YYYY-MM-DD) the post shows on the public lists (0110). Null on a post made before
  // then, which counts as its own date plus 30 days (domain/news/activeWindow.ts).
  activeUntil: text('active_until'),
},
(table) => [
  index('idx_lca_posts_status_date').on(table.status, table.publishedAt),
  uniqueIndex('idx_lca_posts_facebook').on(table.facebookPostId).where(sql`${table.facebookPostId} IS NOT NULL`),
])

export const emailCampaignRecipients = sqliteTable('email_campaign_recipients', {
  id: text().primaryKey(),
  campaignId: text('campaign_id').notNull().references(() => emailCampaigns.id),
  memberId: text('member_id').references(() => members.id),
  email: text().notNull(),
  status: text().default('pending').notNull(),
  error: text(),
  sentAt: text('sent_at'),
  claimedAt: text('claimed_at'),
  attempts: integer().default(0).notNull(),
  /** The list recipient's contact (mail_contacts.id, with no foreign key); null for today's audiences. */
  contactId: text('contact_id'),
  /** Written just before the message is handed to the mail service; a row with it set is never sent a second time. */
  sendingAt: text('sending_at'),
},
(table) => [
  index('idx_campaign_recipients_pending').on(table.campaignId, table.status),
  index('idx_campaign_recipients_campaign').on(table.campaignId),
])

export const members = sqliteTable('members', {
  id: text().primaryKey(),
  email: text().notNull(),
  fullName: text('full_name').notNull(),
  uscfId: text('uscf_id'),
  // 'none' (an account with no membership), 'active' or 'expired'. The
  // stored default is still 'pending' because changing it would rebuild the
  // table; migration 0057's triggers turn any 'pending' written into 'none'.
  membershipStatus: text('membership_status').default('pending').notNull(),
  membershipExpiry: text('membership_expiry'),
  role: text().default('member').notNull(),
  clubId: text('club_id').references(() => clubs.id),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  uscfRating: integer('uscf_rating'),
  uscfRatingUpdatedAt: text('uscf_rating_updated_at'),
  // When the US Chess lookup last answered for this member, found or not: the nightly pass's queue order. A not-found
  // answer writes this alone, so uscf_rating_updated_at is the time a rating was last confirmed (migration 0091).
  uscfCheckedAt: text('uscf_checked_at'),
  membershipType: text('membership_type').default(sql`(NULL)`),
  guardianId: text('guardian_id').default(sql`(NULL)`),
  uscfExpiration: text('uscf_expiration'),
  photoUrl: text('photo_url'),
  // A short bio for the Board page, shown beside the member's photo on each
  // seat they hold (it follows the person, as photo_url does).
  boardBio: text('board_bio'),
  // The name in two parts (domain/members/nameParts.ts). full_name stays and
  // is written from the parts whenever they are. Both are null until the
  // name is split; a part may be '' for a person with one name.
  firstName: text('first_name'),
  lastName: text('last_name'),
  // How the parts came to be: 'auto', 'check' or 'confirmed' (NAME_CHECKS),
  // or null while the name is not split. Held to those by triggers.
  nameCheck: text('name_check'),
  // The state US Chess holds for the player (two capital letters), written by
  // the rating lookups for the rating report's D_STATE; null when unknown (0092).
  uscfState: text('uscf_state'),
  // A guardian's OK to share a junior's scanned games (WS15, migration 0098): who gave it and when; both null while
  // sharing is not allowed. Only read on a profile with a guardian.
  gameSharingAllowedBy: text('game_sharing_allowed_by'),
  gameSharingAllowedAt: text('game_sharing_allowed_at'),
  // The guardian whose Family membership a household order named this child under (migration 0106). The Family sync
  // keeps the named children covered and fills only the places left by order added; null for everyone else.
  familyCoveredBy: text('family_covered_by'),
},
(table) => [
  index('idx_members_name_check').on(table.nameCheck),
  index('idx_members_guardian_id').on(table.guardianId),
  index('idx_members_club_id').on(table.clubId),
  index('idx_members_role').on(table.role),
  index('idx_members_email').on(table.email),
  foreignKey({
    columns: [table.guardianId],
    foreignColumns: [table.id],
    name: 'members_guardian_id_members_id_fk',
  }),
  foreignKey({
    columns: [table.gameSharingAllowedBy],
    foreignColumns: [table.id],
    name: 'members_game_sharing_allowed_by_members_id_fk',
  }),
])

export const stateChampions = sqliteTable('state_champions', {
  id: text().default(sql`(lower(hex(randomblob(8))))`).primaryKey(),
  year: integer().notNull(),
  title: text().notNull(),
  champion: text().notNull(),
  notes: text(),
  tournamentId: text('tournament_id').references(() => tournaments.id, { onDelete: 'set null' }),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  // Which list the row belongs to: 'state' (the state championship and its
  // titles) or 'scholastic' (the grade-band sections). The values are kept
  // by the code, not a CHECK, so the list can grow without a rebuild.
  kind: text().default('state').notNull(),
  // A photo of the champion, served from this site (/champions/photos/...)
  // or an https address. Shown once per person on the public page.
  photoUrl: text('photo_url'),
},
(table) => [
  index('idx_state_champions_year').on(sql`year DESC`, table.title),
])

export const seatRegions = sqliteTable('seat_regions', {
  seatId: text('seat_id').notNull().references(() => boardMembers.id, { onDelete: 'cascade' }),
  region: text().notNull(),
},
(table) => [
  index('idx_seat_regions_region').on(table.region),
  primaryKey({ columns: [table.seatId, table.region], name: 'seat_regions_seat_id_region_pk' }),
])


// WS16's mail tables (migration 0060). The values of kind, choice, source
// and reason are named in domain/mail/lists.ts and held there by a unit
// test; no CHECK writes them into the database.

/** A list people can be on: LCA's own lists now, a club's in part two. */
export const mailLists = sqliteTable('mail_lists', {
  /** A stable id: 'lca-newsletter' and 'lca-tournaments' now; a club list's id is chosen in part two. */
  id: text().primaryKey(),
  /** 'newsletter', 'tournaments' or 'club'. */
  kind: text().notNull(),
  /** What a person reads: 'LCA newsletter'. */
  name: text().notNull(),
  /** 1 for one of LCA's main mailers, which a spam report made on other mail does not stop (D35). */
  mainMailer: integer('main_mailer').default(0).notNull(),
  /** The club whose list it is; null for LCA's own lists. No cascade, so a later rebuild of clubs never reaches the choices made on a club's list. */
  clubId: text('club_id').references(() => clubs.id),
  /** When the list was made. */
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
})

/** One row per address, a member's or not, so an address with no account can hold a choice, and a family's one address is one choice. */
export const mailContacts = sqliteTable('mail_contacts', {
  /** 32 hex characters, random; not a secret, since a link's signature is what cannot be guessed. */
  id: text().primaryKey(),
  /** The address, trimmed and lowercased. */
  address: text().notNull(),
  /** Set only by the person's own choice, "Stop all optional email from LCA". */
  optionalOffAt: text('optional_off_at'),
  /** Set by a spam report while COMPLAINT_STOPS_OTHER_SENDERS holds; it stops the lists that are not main mailers and is never the person's own choice. */
  complainedAt: text('complained_at'),
  /** When the address was first written here. */
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  uniqueIndex('mail_contacts_address_unique').on(table.address),
])

/** Each person's choice on each list they have made one on. */
export const mailListChoices = sqliteTable('mail_list_choices', {
  /** Whose choice it is. */
  contactId: text('contact_id').notNull().references(() => mailContacts.id, { onDelete: 'cascade' }),
  /** The list it is on. */
  listId: text('list_id').notNull().references(() => mailLists.id, { onDelete: 'cascade' }),
  /** 'in' or 'out'. */
  choice: text().notNull(),
  /** Where it came from: 'link', 'preferences', 'complaint', 'admin' or 'signup'. */
  source: text().notNull(),
  /** When it was last made. */
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('mail_list_choices_list').on(table.listId, table.choice),
  primaryKey({ columns: [table.contactId, table.listId], name: 'mail_list_choices_contact_id_list_id_pk' }),
])

/** The do-not-send list: dead addresses only, to which all mail stops. */
export const mailDoNotSend = sqliteTable('mail_do_not_send', {
  /** The address, trimmed and lowercased. */
  address: text().primaryKey(),
  /** 'bounce', or 'admin' for an address an LCA admin adds by hand in part two. */
  reason: text().notNull(),
  /** The bounce's kind as Amazon names it, such as General, NoEmail, Suppressed or OnAccountSuppressionList, and nothing else of the notification. */
  detail: text(),
  /** When the address was put on the list. */
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
})


// WS09's club tables (migration 0066). Their CHECKs (the kinds, the
// statuses and the connections) are in the migration, as the header says of
// every CHECK. No reference has a delete action: the member delete and the
// club delete clear each one before the row they point at goes
// (functions/api/admin/members/[id].ts and functions/api/admin/clubs/[id].ts).

/** Today's ids and every old slug of a club, each to answer with a move to its page. */
export const clubSlugHistory = sqliteTable('club_slug_history', {
  oldSlug: text('old_slug').primaryKey(),
  clubId: text('club_id').notNull().references(() => clubs.id),
})

/** Where a club meets: at most two places, place 1 the directory's pin. */
export const clubPlaces = sqliteTable('club_places', {
  id: integer().primaryKey({ autoIncrement: true }),
  clubId: text('club_id').notNull().references(() => clubs.id),
  name: text().notNull(),
  street: text(),
  /** Such as "Meeting room past the front desk". */
  note: text(),
  latitude: real(),
  longitude: real(),
  sort: integer().default(0).notNull(),
})

/** Suggest an update (a club's), and Suggest a club and Start a club (no club yet). */
export const clubReports = sqliteTable('club_reports', {
  id: integer().primaryKey({ autoIncrement: true }),
  /** NULL for Suggest a club and Start a club. */
  clubId: text('club_id').references(() => clubs.id),
  /** 'suggestion', 'new_club' or 'start_club'. */
  kind: text().notNull(),
  /** The "What changed?" choice. */
  field: text(),
  message: text().notNull(),
  /** A new club's name, city or ZIP and meeting words. */
  proposedJson: text('proposed_json'),
  region: text(),
  /** Optional on a suggestion. */
  reporterEmail: text('reporter_email'),
  /** 'open', 'applied', 'answered' or 'dismissed'. */
  status: text().default('open').notNull(),
  resolvedBy: text('resolved_by').references(() => members.id),
  resolvedAt: text('resolved_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  /** When an open report, unanswered at 14 days, also went to the LCA admins. */
  escalatedAt: text('escalated_at'),
})

/** A member's request to be named a club's rep. */
export const clubRepRequests = sqliteTable('club_rep_requests', {
  id: integer().primaryKey({ autoIncrement: true }),
  clubId: text('club_id').notNull().references(() => clubs.id),
  memberId: text('member_id').notNull().references(() => members.id),
  /** 'runs_it', 'helps_run_it', 'keeps_page' or 'other'. */
  connection: text().notNull(),
  note: text(),
  /** 'open', 'approved' or 'declined'. */
  status: text().default('open').notNull(),
  decidedBy: text('decided_by').references(() => members.id),
  decidedAt: text('decided_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
})

/**
 * A club's photos (migration 0077, WS09 step 36): at most six, photo 1 (the
 * lowest sort) the cover and the share picture. The caption is the photo's
 * alt text, so it is required. share_crop stays empty: photo 1 is cropped at
 * its centre, and no crop is chosen. No reference has a delete action: the
 * club delete removes a club's rows and their pictures, and the member
 * delete clears added_by.
 */
export const clubPhotos = sqliteTable('club_photos', {
  id: integer().primaryKey({ autoIncrement: true }),
  clubId: text('club_id').notNull().references(() => clubs.id),
  /** The picture's key in the CLUB_LOGOS bucket, photos/{club id}/{a server-made id}.jpg. */
  r2Key: text('r2_key').notNull(),
  caption: text().notNull(),
  shareCrop: text('share_crop'),
  sort: integer().default(0).notNull(),
  addedBy: text('added_by').references(() => members.id),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_club_photos_club').on(table.clubId, table.sort),
])

/**
 * One row for each run of a scheduled job (functions/utils/admin/automations.ts writes it). A run that never closes
 * keeps the outcome 'failed' it was opened with and no finished_at.
 */
export const automationRuns = sqliteTable('automation_runs', {
  id: integer().primaryKey({ autoIncrement: true }),
  /** 'clearinghouse_sync', or 'daily:<phase>' and 'five_minute:<phase>'. */
  job: text().notNull(),
  startedAt: text('started_at').default(sql`(datetime('now'))`).notNull(),
  finishedAt: text('finished_at'),
  /** 'ok', 'partial' or 'failed'. */
  outcome: text().notNull(),
  sentCount: integer('sent_count'),
  failedCount: integer('failed_count'),
  /** One plain line for the admin; never a secret, a token or an email address. */
  detail: text(),
  seenAt: text('seen_at'),
  seenBy: text('seen_by').references(() => members.id),
},
(table) => [
  index('idx_automation_runs_job').on(table.job, table.startedAt),
])

/**
 * The monthly check's mark: one row for each person sent this month's check by the timed run
 * (functions/utils/clubs/monthlyCheck.ts), claimed before the send by an insert the key refuses the second time, and
 * given back when the send is worth another try. `month` is the first Monday's day in Central time, "2026-12-07". No
 * address and no name; the row goes with the member.
 */
export const clubCheckMarks = sqliteTable('club_check_marks', {
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  month: text().notNull(),
},
(table) => [
  primaryKey({ columns: [table.memberId, table.month], name: 'club_check_marks_member_id_month_pk' }),
])


// The newsletter's own page (WS16 part two, migration 0061): where a letter
// lives while it is written. functions/utils/mail/issues.ts reads and writes
// it. A letter's state is read from its columns and never stored: open while
// campaign_id and set_aside_at are both empty, sent once campaign_id is set,
// set aside once set_aside_at is. No mark of a test is kept (decision
// 56, answer 4). A member's id is held by the three _by columns alone, each
// emptied when that account is deleted, so the name shown is read from
// members at each read and never copied here.

/** One letter of a list's newsletter: one open at a time for a list, which everyone who may send it sees and edits. */
export const newsletterIssues = sqliteTable('newsletter_issues', {
  /** 32 hex characters, random, written by the statement that makes the letter. */
  id: text().primaryKey(),
  /** The list it goes out on (mail_lists.id, with no foreign key), as email_campaigns holds a list. */
  listId: text('list_id').notNull(),
  /** The month as the email's band writes it, "December 2026": plain text, empty while the letter is written. */
  monthLabel: text('month_label').default('').notNull(),
  /** The subject: plain text, empty while the letter is written. */
  subject: text().default('').notNull(),
  /** The line an inbox shows under the subject: plain text, empty while the letter is written. */
  preheader: text().default('').notNull(),
  /** The letter as cleanLetterHtml wrote it, never what was sent to the cleaner. */
  bodyHtml: text('body_html').default('').notNull(),
  /** 1 when the letter is made, moved by one by every write to it, so a write made from an older read changes nothing. */
  version: integer().default(1).notNull(),
  /** Who started it. */
  createdBy: text('created_by').references(() => members.id, { onDelete: 'set null' }),
  /** When it was started. */
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  /** Who wrote to it last: a save, or the start that set it aside. */
  updatedBy: text('updated_by').references(() => members.id, { onDelete: 'set null' }),
  /** When it was written to last. */
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
  /** The send it became (email_campaigns.id, with no foreign key), written by the page's send (WS16 part two step 6). */
  campaignId: text('campaign_id'),
  /** When a new letter took its place, its words kept. */
  setAsideAt: text('set_aside_at'),
  /** Sending later (WS16 part two step 7): the instant it is to go, in UTC, in the form of the other times here. */
  sendAt: text('send_at'),
  /** Who gave it that time. */
  scheduledBy: text('scheduled_by').references(() => members.id, { onDelete: 'set null' }),
  /** When the time was given. */
  scheduledAt: text('scheduled_at'),
  /** The 16 characters of the site's link key when the time was given (linkKeyCheck), as a list campaign's filter_json holds them. */
  linkCheck: text('link_check'),
  /** Why a letter given a time was not sent then, in words. */
  heldReason: text('held_reason'),
  /**
   * Sending later (migration 0074): the hash of the words the letter's own Start wrote into it (wordsHash in
   * domain/mail/sendLater.ts), so a scheduled letter nobody changed since is held, not sent. Empty for a letter made by
   * its first save.
   */
  startedWordsHash: text('started_words_hash'),
  /**
   * Sending later (migration 0074): who a scheduled letter goes to, as JSON { alsoEnded, extras }, stored when its time
   * is given, kept by "Do not send it" and emptied by the send. Read on the server only, never taken from the page.
   */
  sendChoice: text('send_choice'),
  /** Pinned templates (WS16 part two step 9): when a sent letter was pinned as a template. */
  pinnedAt: text('pinned_at'),
  /** The name it was pinned under. */
  pinnedName: text('pinned_name'),
  // A club tournament announcement's club and event (WS16 part 3, change B, migration 0076). All five are empty for a
  // newsletter and for a template; a tournament announcement's Start writes the first four in the statement that makes
  // the letter, and the mark copies the club's name and the facts into the campaign.
  /** The club the announcement is for: a club event's own club, or the club chosen for a partner listing; none for one of LCA's own events. */
  clubId: text('club_id').references((): AnySQLiteColumn => clubs.id, { onDelete: 'set null' }),
  /** 'tournament' or 'listing' (EVENT_KINDS in domain/mail/eventFacts.ts); none for a newsletter. */
  eventKind: text('event_kind'),
  /** The event's id in tournaments or clearinghouse, by event_kind, so with no foreign key. */
  eventId: text('event_id'),
  /** The event's facts copied at Start (domain/mail/eventFacts.ts), as JSON. */
  eventJson: text('event_json'),
  /** The representative's request the letter was started from (change F), the one link between the two. */
  requestId: text('request_id').references((): AnySQLiteColumn => announceRequests.id, { onDelete: 'set null' }),
  /**
   * The newsletter's "Add the official LCA logo" (migration 0086): empty or 1 draws the logo at the letter's end, in the
   * sent email, its test and the page's preview; 0, a person's choice, hides it. So every letter, those made before the
   * column among them, shows it unless turned off. A save that does not name it leaves it as it is; a Start and a copy
   * leave it empty. A tournament announcement never shows it.
   */
  showLogo: integer('show_logo'),
},
(table) => [
  uniqueIndex('newsletter_issues_one_open').on(table.listId).where(sql`campaign_id IS NULL AND set_aside_at IS NULL`),
  index('newsletter_issues_event').on(table.eventKind, table.eventId),
])

/**
 * A representative's request that LCA announce an event (decision 96 (5), WS16 part 3, migration 0076), with the whole
 * draft the representative wrote. Created by change B so the migration's number is used once; no handler reads or
 * writes it before change F. status has no CHECK, since a later migration could not rebuild the table to change one:
 * its values are ANNOUNCE_REQUEST_STATUSES in domain/mail/announceRequests.ts, checked in code. At most one open
 * request (asked, or being written) per event. A letter names its request in newsletter_issues.request_id.
 */
export const announceRequests = sqliteTable('announce_requests', {
  id: text().primaryKey(),
  /** 'tournament' or 'listing'. */
  eventKind: text('event_kind').notNull(),
  /** The event's id in tournaments or clearinghouse, with no foreign key. */
  eventId: text('event_id').notNull(),
  clubId: text('club_id').references(() => clubs.id, { onDelete: 'set null' }),
  /** The representative who asked. */
  requestedBy: text('requested_by').references(() => members.id, { onDelete: 'set null' }),
  /** The LCA sender who started a letter from it. */
  startedBy: text('started_by').references(() => members.id, { onDelete: 'set null' }),
  /** Who closed it: sent, withdrawn or declined. */
  closedBy: text('closed_by').references(() => members.id, { onDelete: 'set null' }),
  subject: text().default('').notNull(),
  /** The representative's words, as the letter cleaner wrote them. */
  bodyHtml: text('body_html').default('').notNull(),
  version: integer().default(1).notNull(),
  /** ANNOUNCE_REQUEST_STATUSES, checked in code. */
  status: text().default('asked').notNull(),
  closedReason: text('closed_reason'),
  /** The send it became (email_campaigns.id, with no foreign key). */
  campaignId: text('campaign_id'),
  sentCount: integer('sent_count'),
  sentAt: text('sent_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  uniqueIndex('announce_requests_one_open').on(table.eventKind, table.eventId).where(sql`status IN ('asked', 'being_written')`),
])

/**
 * The shared rate limit behind functions/utils/rateLimit.ts, as the brief's live-mode section writes it: one row for
 * each route, place and hour. `bucket` is a keyed hash of the route, the visitor's network address (or the member's id)
 * and the hour, so the address itself is never stored; `hits` counts the calls in that hour and `window_start` is the
 * hour's start in UTC, "2026-11-17 15:00:00". Rows of an hour that has ended are deleted as calls come in.
 */
export const rateLimits = sqliteTable('rate_limits', {
  bucket: text().primaryKey(),
  hits: integer().notNull(),
  windowStart: text('window_start').notNull(),
})

/**
 * One press of "Email all entrants" on an event's page (functions/api/admin/tournaments/[id]/announce.ts and
 * functions/utils/mail/entrantSends.ts): who started it (a member's id, with no foreign key; the member delete empties it), a fingerprint of its subject and words, which refuses the same message twice within a few minutes, the
 * subject and words themselves, so the five-minute run of workers/daily-emails can finish what the request could not,
 * and its counts. status is 'sending' until no row of it is left, then 'done'. The event's delete takes its sends.
 */
export const entrantSends = sqliteTable('entrant_sends', {
  id: text().primaryKey(),
  tournamentId: text('tournament_id').notNull().references(() => tournaments.id, { onDelete: 'cascade' }),
  /** Null once that member is deleted. */
  startedBy: text('started_by'),
  messageKey: text('message_key').notNull(),
  subject: text().notNull(),
  body: text().notNull(),
  status: text().default('sending').notNull(),
  total: integer().default(0).notNull(),
  sentCount: integer('sent_count').default(0).notNull(),
  failedCount: integer('failed_count').default(0).notNull(),
  leftCount: integer('left_count').default(0).notNull(),
  startedAt: text('started_at').default(sql`(datetime('now'))`).notNull(),
  finishedAt: text('finished_at'),
},
(table) => [
  index('idx_entrant_sends_tournament').on(table.tournamentId, table.startedAt),
  index('idx_entrant_sends_status').on(table.status),
])

/**
 * One entrant of an entrant send: 'pending' until a run claims it, 'sending' while its message is with the mail
 * service, then 'sent' or 'failed'. A row whose claim is older than ten minutes may have gone, so it is never sent
 * again and is counted as not sent.
 */
export const entrantSendRows = sqliteTable('entrant_send_rows', {
  id: integer().primaryKey({ autoIncrement: true }),
  sendId: text('send_id').notNull().references(() => entrantSends.id, { onDelete: 'cascade' }),
  email: text().notNull(),
  status: text().default('pending').notNull(),
  claimedAt: text('claimed_at'),
},
(table) => [
  index('idx_entrant_send_rows_send').on(table.sendId, table.status),
])

/**
 * Mail set off by a person's action that the service turned away for a passing reason, kept to be tried again by the
 * daily-emails worker's five-minute run (functions/utils/mail/kept.ts). Each row is the message as first tried, its
 * address, reply-to, subject and both parts, so the next try is the same email to the same person. `tries` counts the
 * sends made so far; `next_at` is the UTC time the next one may start; `claimed_at` is set by a run before its send, so
 * no two runs send it. A row is deleted once its email goes or finally fails, so no address is kept after that.
 */
export const mailRetries = sqliteTable('mail_retries', {
  id: text().primaryKey(),
  kind: text().notNull(),
  toAddress: text('to_address').notNull(),
  replyTo: text('reply_to'),
  subject: text().notNull(),
  html: text().notNull(),
  bodyText: text('body_text'),
  tries: integer().default(1).notNull(),
  nextAt: text('next_at').notNull(),
  claimedAt: text('claimed_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_mail_retries_next').on(table.nextAt),
])

/**
 * A letter to chosen people waiting to be sent later (Group email, POST /api/admin/campaigns with sendAt, migration
 * 0090). It holds what the letter says and who it goes to, as the people were picked, and no email_campaigns row: the
 * five-minute worker resolves the people and writes the send, its recipient rows and this row's link to it in one batch
 * when its time comes (functions/utils/admin/campaignLater.ts). The migration holds a CHECK on status, as CHECK
 * constraints stay out of this file.
 */
export const emailCampaignSchedules = sqliteTable('email_campaign_schedules', {
  /** "schedule-", the time in base 36, "-" and 8 hex characters. */
  id: text().primaryKey(),
  /** The subject, trimmed, as Send writes it. */
  subject: text().notNull(),
  /** The letter, as Send takes it. */
  bodyHtml: text('body_html').notNull(),
  /** The members picked by hand, by id, as JSON text: an array of strings, each once. */
  memberIds: text('member_ids').default('[]').notNull(),
  /** The addresses typed in, as JSON text: an array of strings, each trimmed, lowercased and once (typedAddresses). */
  extraEmails: text('extra_emails').default('[]').notNull(),
  /** How many people it would go to when the time was given, for Sent; the send counts again when it goes. */
  totalRecipients: integer('total_recipients').default(0).notNull(),
  /** The instant it is to go, in UTC, in the form of the other times here (toSendAt in domain/mail/sendLater.ts). */
  sendAt: text('send_at').notNull(),
  /** Who gave it that time, or changed it last; emptied when that account is deleted. */
  scheduledBy: text('scheduled_by').references(() => members.id, { onDelete: 'set null' }),
  /** When the time was given or last changed. */
  scheduledAt: text('scheduled_at').default(sql`(datetime('now'))`).notNull(),
  /** Who wrote it, and so typed its addresses; emptied when that account is deleted. */
  createdBy: text('created_by').references(() => members.id, { onDelete: 'set null' }),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  /** 'waiting' until its time; then 'sent' (campaign_id is the send), 'held' by the worker, or 'stopped' by a person. */
  status: text().default('waiting').notNull(),
  /** Why it was not sent, in words: held, or stopped. */
  heldReason: text('held_reason'),
  /** When it was sent, held or stopped. */
  endedAt: text('ended_at'),
  /** The send it became (email_campaigns.id, with no foreign key), as newsletter_issues holds its send. */
  campaignId: text('campaign_id'),
  /** How many runs in a row failed to start it; at three it is held, so one bad letter never blocks the rest. */
  startTries: integer('start_tries').default(0).notNull(),
},
(table) => [
  index('idx_campaign_schedules_due').on(table.status, table.sendAt),
  index('idx_campaign_schedules_campaign').on(table.campaignId),
])

/**
 * One household checkout: a payer, the event, one total in integer cents and the plan that made it (the memberships
 * added in the same payment). The row is written pending with the checkout and claimed once when the payment lands
 * (functions/utils/registration/householdOrders.ts). The idempotency key is the browser's, one per attempt, so a
 * double tap returns the same checkout rather than a second one.
 */
export const registrationOrders = sqliteTable('registration_orders', {
  id: text().primaryKey(),
  /** No foreign keys on the payer or the event: deleting a member or an event is never blocked by an old order. */
  payerMemberId: text('payer_member_id').notNull(),
  tournamentId: text('tournament_id').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  /** pending, paid, review (a payment the order could not settle as it stands), expired (Stripe closed the checkout) or cancelled (the payer did). */
  status: text().default('pending').notNull(),
  totalCents: integer('total_cents').notNull(),
  /** The cart's membership plan as JSON, kept so a receipt can be drawn again. */
  planJson: text('plan_json').notNull(),
  stripeSessionId: text('stripe_session_id'),
  checkoutUrl: text('checkout_url'),
  stripePaymentIntent: text('stripe_payment_intent'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
  completedAt: text('completed_at'),
  /** Why an order is held in review, in words an admin reads (migration 0106); null otherwise. */
  reviewReason: text('review_reason'),
},
(table) => [
  uniqueIndex('idx_registration_orders_key').on(table.payerMemberId, table.idempotencyKey),
  index('idx_registration_orders_session').on(table.stripeSessionId),
  // The admin's list of orders held for review reads them by status (migration 0107).
  index('idx_registration_orders_status').on(table.status),
  // An event's delete and an admin's list look an order up by its event (migration 0107).
  index('idx_registration_orders_tournament').on(table.tournamentId),
])

/** The lines of an order, in cents: an entry, an adjustment, a membership or a place a held Family membership covers. */
export const registrationOrderLines = sqliteTable('registration_order_lines', {
  id: integer().primaryKey({ autoIncrement: true }),
  orderId: text('order_id').notNull().references(() => registrationOrders.id, { onDelete: 'cascade' }),
  kind: text().notNull(),
  memberId: text('member_id'),
  registrationId: text('registration_id'),
  paymentId: text('payment_id'),
  label: text().notNull(),
  amountCents: integer('amount_cents').notNull(),
},
(table) => [
  index('idx_registration_order_lines_order').on(table.orderId),
  // Pay now and the settle look an order up from an entry (migration 0107).
  index('idx_registration_order_lines_registration').on(table.registrationId),
  // A member's delete finds the lines that name them (migration 0107).
  index('idx_registration_order_lines_member').on(table.memberId),
])

/** Stripe events already acted on, by their id, so a delivery that comes twice settles once. */
export const stripeEvents = sqliteTable('stripe_events', {
  id: text().primaryKey(),
  type: text().notNull(),
  receivedAt: text('received_at').default(sql`(datetime('now'))`).notNull(),
})

/**
 * Refunds Stripe has reported, one row for each refund (re_…), so several part refunds of one payment add up. Matched
 * to payment records by payment intent when the Money page reads them. 'failed' and 'canceled' money did not go back.
 */
export const stripeRefunds = sqliteTable('stripe_refunds', {
  id: text().primaryKey(),
  paymentIntent: text('payment_intent'),
  chargeId: text('charge_id'),
  amountCents: integer('amount_cents').notNull(),
  status: text().notNull(),
  // When Stripe made the refund, UTC.
  refundedAt: text('refunded_at'),
  recordedAt: text('recorded_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_stripe_refunds_payment_intent').on(table.paymentIntent),
])

/**
 * A US Chess ID saved on a profile whose name is to be compared with the member's (migration 0117,
 * functions/utils/membership/uscfNames.ts), one row for a member at most. `state` is 'waiting' until US Chess has
 * answered, 'differs' when the two names do not go together (uscf_name null when US Chess knows no such ID), and 'fine'
 * once an admin has said so. A name that goes together has no row.
 */
export const uscfNameChecks = sqliteTable('uscf_name_checks', {
  memberId: text('member_id').primaryKey().references(() => members.id, { onDelete: 'cascade' }),
  uscfId: text('uscf_id').notNull(),
  uscfName: text('uscf_name'),
  state: text().notNull(),
  savedAt: text('saved_at').default(sql`(datetime('now'))`).notNull(),
  // The admin's member id; no foreign key, so removing an admin's account is not held up by it.
  markedBy: text('marked_by'),
})

/**
 * What each membership payment added (migration 0116, functions/utils/membership/membershipTerms.ts): the membership
 * before and after each payment ('bought'), and before and after a child was given their guardian's Family membership
 * ('covered', payment_id then being the guardian's payment, or null when it is not known). A refund in full takes a
 * row back (taken_back_at) and works the later ones out again.
 */
export const membershipTerms = sqliteTable('membership_terms', {
  id: integer().primaryKey({ autoIncrement: true }),
  memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  paymentId: text('payment_id'),
  kind: text().notNull(),
  tier: text(),
  // Louisiana's day the time was given on.
  day: text().notNull(),
  beforeStatus: text('before_status').notNull(),
  beforeExpiry: text('before_expiry'),
  beforeType: text('before_type'),
  givenExpiry: text('given_expiry'),
  afterExpiry: text('after_expiry'),
  afterType: text('after_type'),
  takenBackAt: text('taken_back_at'),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
},
(table) => [
  index('idx_membership_terms_member').on(table.memberId),
  index('idx_membership_terms_payment').on(table.paymentId),
])

/**
 * The mail archive (migration 0111): one row for each message that reached an @louisianachess.org address, written by
 * the lca-mail-archive Worker (workers/mail-archive). The message itself is the .eml file at r2_key in the archive's
 * bucket; this row is what the Mail archive page lists and filters. `direction` is 'in' for now (a later change may
 * archive what the site sends). forward_status is 'pending' until the Worker has passed the message on, then 'forwarded',
 * 'partial' (some destinations refused it) or 'failed' (all did, and the Worker handed the message back to be bounced).
 * r2_key is empty when the file could not be stored. Rows are never changed by the site: the page only reads.
 */
export const mailArchive = sqliteTable('mail_archive', {
  /** 32 lowercase hex digits, also the file's name in the bucket. */
  id: text().primaryKey(),
  receivedAt: text('received_at').default(sql`(datetime('now'))`).notNull(),
  direction: text().default('in').notNull(),
  /** The envelope sender and recipient, as Email Routing gave them, lowercased. */
  envelopeFrom: text('envelope_from').default('').notNull(),
  envelopeTo: text('envelope_to').default('').notNull(),
  /** The From, To and Cc headers as the message wrote them, decoded and cut to 1,000 characters. */
  headerFrom: text('header_from'),
  headerTo: text('header_to'),
  headerCc: text('header_cc'),
  subject: text(),
  /** The message's size in bytes. */
  size: integer().default(0).notNull(),
  hasAttachments: integer('has_attachments').default(0).notNull(),
  /** The first 300 characters of the plain text, on one line. */
  snippet: text().default('').notNull(),
  r2Key: text('r2_key'),
  forwardStatus: text('forward_status').default('pending').notNull(),
  /**
   * The first 2,000 characters of the plain text, on one line, which the list's words search reads (migration 0112). The snippet
   * stays the short text the list shows. Empty for a row filed before that migration; the search reads the snippet for those.
   */
  searchText: text('search_text').default('').notNull(),
  /** 1 when the Worker found the message likely junk when it filed it (rule in domain/mail/archive.ts, junkVerdict), else 0. */
  likelyJunk: integer('likely_junk').default(0).notNull(),
},
(table) => [
  index('idx_mail_archive_received').on(table.receivedAt),
  index('idx_mail_archive_to').on(table.envelopeTo, table.receivedAt),
  index('idx_mail_archive_from').on(table.envelopeFrom, table.receivedAt),
])

/**
 * Where the archive Worker passes a message on to, for each address it arrives at (migration 0111): the address,
 * trimmed and lowercased, and its destinations as a JSON list of addresses. The shared inbox always gets a copy and
 * is the whole answer for an address with no row, so a row names only the people beside it. The Mail archive page shows
 * the list; it is changed in the Cloudflare dashboard's database console, never by the site.
 */
export const mailArchiveRoutes = sqliteTable('mail_archive_routes', {
  address: text().primaryKey(),
  destinations: text().default('[]').notNull(),
  updatedAt: text('updated_at').default(sql`(datetime('now'))`).notNull(),
})
