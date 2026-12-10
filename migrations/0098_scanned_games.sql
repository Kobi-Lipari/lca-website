-- 0098_scanned_games.sql
--
-- Hand-written migration (npm run db:generate -- <name> --custom), staged as
-- drizzle/0036_scanned_games.sql. drizzle/meta now records functions/db/schema.ts as it
-- is, so write the SQL that brings the database to match it. Triggers, data
-- changes and table rebuilds belong here; see migrations/README.md.
--
-- The scanner keeps what it reads (WS15, decision 28). The rule about the
-- photo has changed: from this migration on, a scoresheet photo is kept, in
-- the SCANS bucket under scans/<jobId>/<page> for 30 days after the scan, and
-- then deleted, unless its owner keeps it with the game (kept/<gameId>/<page>,
-- deleted with the game). Migration 0035's note that the images are never
-- stored describes the scanner before WS15; 0035 has run on production and is
-- not edited.
--
-- Additive only: two new tables, their indexes, and four columns added with
-- ALTER TABLE, never a rebuild of members or tournaments, which other tables
-- cascade from. No row is changed.
--
-- scan_jobs: one upload of 1 to 3 pages, each page one scan. reading_json
-- holds each page's reading exactly as written (a RawScan per page), never
-- corrected; legality is worked out in the browser.
-- scanned_games: a private draft from the moment its upload lands. There is
-- no visibility column: Only me is no share_slug and no linked_at; Anyone
-- with the link sets share_slug (16 random characters, a new one each time
-- it is turned on); the crosstable sets linked_at on a tied game, and a
-- tournament game has at most one linked game (idx_scanned_games_linked).
-- suggested_game_id is the tournament game the reading matched the sheet to,
-- offered to the owner to confirm; it is not a tie.
-- members.game_sharing_allowed_by and _at: a guardian's OK to share a
-- junior's games. tournaments.scan_allowance (null: two sheets for each game
-- in the published pairings) and tournaments.key_game_id, the Key game once
-- the event is finalized; nothing writes either yet, and the public answers
-- leave both out for anyone who does not manage the event.
-- Every id, and every column that names a tournament, a game or a member, is
-- TEXT.

CREATE TABLE scan_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  started_by TEXT NOT NULL REFERENCES members(id),
  kind TEXT NOT NULL DEFAULT 'player' CHECK (kind IN ('player', 'director')),
  game_id TEXT REFERENCES tournament_games(id) ON DELETE SET NULL,
  tournament_id TEXT REFERENCES tournaments(id),
  pages INTEGER NOT NULL CHECK (pages BETWEEN 1 AND 3),
  status TEXT NOT NULL DEFAULT 'reading' CHECK (status IN ('reading', 'read', 'unreadable', 'failed')),
  reading_json TEXT,
  notes_json TEXT,
  sheet_result TEXT CHECK (sheet_result IN ('1-0', '0-1', '1/2-1/2')),
  sent_to_td_at TEXT,
  td_resolved_at TEXT,
  td_resolved_by TEXT REFERENCES members(id),
  photos_deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE INDEX idx_scan_jobs_status ON scan_jobs (status, created_at);
CREATE INDEX idx_scan_jobs_event ON scan_jobs (tournament_id, kind);

CREATE TABLE scanned_games (
  id TEXT PRIMARY KEY NOT NULL,
  job_id TEXT NOT NULL REFERENCES scan_jobs(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  suggested_member_id TEXT REFERENCES members(id),
  status TEXT NOT NULL DEFAULT 'reading' CHECK (status IN ('reading', 'unreadable', 'to_check', 'checked')),
  flags_open INTEGER,
  fixes_json TEXT,
  pgn TEXT,
  final_fen TEXT,
  move_count INTEGER,
  white_name TEXT,
  black_name TEXT,
  white_rating INTEGER,
  black_rating INTEGER,
  event_name TEXT,
  section TEXT,
  round INTEGER,
  board INTEGER,
  played_on TEXT,
  result TEXT CHECK (result IN ('1-0', '0-1', '1/2-1/2', '*')),
  game_id TEXT REFERENCES tournament_games(id) ON DELETE SET NULL,
  suggested_game_id TEXT REFERENCES tournament_games(id) ON DELETE SET NULL,
  linked_at TEXT,
  linked_by TEXT REFERENCES members(id),
  hidden_by_opponent_at TEXT,
  hidden_by TEXT REFERENCES members(id),
  share_slug TEXT,
  keep_photo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);
CREATE INDEX idx_scanned_games_member ON scanned_games (member_id, created_at);
CREATE INDEX idx_scanned_games_job ON scanned_games (job_id);
CREATE UNIQUE INDEX idx_scanned_games_share_slug ON scanned_games (share_slug);
CREATE UNIQUE INDEX idx_scanned_games_linked ON scanned_games (game_id) WHERE linked_at IS NOT NULL;

ALTER TABLE members ADD COLUMN game_sharing_allowed_by TEXT REFERENCES members(id);
ALTER TABLE members ADD COLUMN game_sharing_allowed_at TEXT;
ALTER TABLE tournaments ADD COLUMN scan_allowance INTEGER;
ALTER TABLE tournaments ADD COLUMN key_game_id TEXT REFERENCES scanned_games(id) ON DELETE SET NULL;
