-- scripts/seed/practice-load.sql
--
-- Four made-up events for trying the site's event features on a branch preview, dated from the day it is loaded, so
-- there is always one event under way, one finished and two open for sign-up. Loading again puts all four back as
-- written here. Run by npm run db:practice:load (practice-clear.sql, this file, then practice-roles.sql), after
-- scripts/db/preview-guard.ts, which stops unless the target is lca-db-preview. Never load it into lca-db.
--
--   practice-winter-open   under way: began yesterday, ends tomorrow. Rounds 1 and 2 are played, round 3 is
--                          published, starts within two hours (11:30 PM at the latest) and has two results in.
--                          Rounds 4 and 5 are tomorrow. Two sections, 15 players, sign-up closed.
--   practice-fall-quick    finished, on a Saturday one to two weeks ago: 3 rounds, 6 players.
--   practice-family-day    open for sign-up, on a Saturday three to four weeks ahead: Open ($20) and Scholastic ($10).
--                          Run by LCA, so the family order adds an LCA membership for anyone without one.
--   practice-club-night    open for sign-up a week after that, run by a made-up club, free, no membership needed: the
--                          whole sign-up can be tried without a payment.
--
-- Every person is made up, no one has a US Chess ID, and every address is at example.org. Event ids start "practice-"
-- and member ids "7e57a000-", which is how practice-clear.sql finds them. "Today" is Louisiana's day, six hours
-- behind UTC. No statement holds a semicolon of its own, so the file can be split at each one.

INSERT INTO members (id, email, full_name, first_name, last_name, membership_status, role, uscf_rating)
SELECT '7e57a000-0000-4000-8000-' || printf('%012d', value ->> 0), 'practice' || (value ->> 0) || '@example.org',
       (value ->> 1) || ' ' || (value ->> 2), value ->> 1, value ->> 2, 'none', 'member', value ->> 3
  FROM json_each('[
  [1, "Pat", "Practice", null],
  [2, "Dana", "Directorson", null],
  [3, "Rook", "Testerman", 2011],
  [4, "Bishop", "Sampleton", 1893],
  [5, "Olive", "Mockingham", 1764],
  [6, "Gambit", "Placeholder", 1650],
  [7, "Penny", "Pretendre", 1522],
  [8, "Major", "Makebelieve", 1409],
  [9, "Fianna", "Chetto", 1310],
  [10, "Zug", "Zwangley", 1201],
  [11, "Stella", "Mate", 1105],
  [12, "Newt", "Unrated", null],
  [13, "Dot", "Demoiselle", 955],
  [14, "Pip", "Pawnington", 812],
  [15, "Juno", "Fauxchild", 701],
  [16, "Ike", "Imaginary", 640],
  [17, "Tilly", "Trialrun", 512]
]');

INSERT INTO tournaments (id, slug, name, location, venue, description, created_by, is_rated, is_visible, requires_lca_membership, time_control, entry_fee, max_players, reminder_1_enabled, reminder_2_enabled, date, end_date, rounds, status, registration_status, registration_closes_at, live_state, current_round, sections, round_schedule)
VALUES ('practice-winter-open', 'practice-winter-open', 'Practice Open (made-up, under way)', 'Baton Rouge, LA', 'Pretend Hall',
  'Everything here is made up: the event, the players and the results. It exists only on a test copy of the site.',
  '7e57a000-0000-4000-8000-000000000002', 0, 1, 0, 'G/60;d5', 20, 40, 0, 0,
  date('now', '-6 hours', '-1 day'), date('now', '-6 hours', '+1 day'), 5, 'active', 'closed', date('now', '-6 hours', '-1 day'), 'live', 3,
  json_array(json_object('name', 'Open', 'entryFee', 20), json_object('name', 'Scholastic', 'entryFee', 10, 'gradeMin', 0, 'gradeMax', 12, 'rulesSet', json('true'))),
  json_array(json_object('round', 1, 'date', date('now', '-6 hours', '-1 day'), 'time', '18:00'), json_object('round', 2, 'date', date('now', '-6 hours', '-1 day'), 'time', '20:00'), json_object('round', 3, 'date', date('now', '-6 hours'), 'time', CASE WHEN strftime('%H', 'now', '-6 hours') >= '22' THEN '23:30' ELSE strftime('%H:00', 'now', '-6 hours', '+2 hours') END), json_object('round', 4, 'date', date('now', '-6 hours', '+1 day'), 'time', '10:00'), json_object('round', 5, 'date', date('now', '-6 hours', '+1 day'), 'time', '14:00')));
INSERT INTO tournaments (id, slug, name, location, venue, description, created_by, is_rated, is_visible, requires_lca_membership, time_control, entry_fee, max_players, reminder_1_enabled, reminder_2_enabled, date, end_date, rounds, status, registration_status, registration_closes_at, live_state, current_round, sections, round_schedule)
VALUES ('practice-fall-quick', 'practice-fall-quick', 'Practice Quick (made-up, finished)', 'Baton Rouge, LA', 'Pretend Hall',
  'Everything here is made up: the event, the players and the results. It exists only on a test copy of the site.',
  '7e57a000-0000-4000-8000-000000000002', 0, 1, 0, 'G/60;d5', 20, 40, 0, 0,
  date('now', '-6 hours', '-14 days', 'weekday 6'), date('now', '-6 hours', '-14 days', 'weekday 6'), 3, 'completed', 'closed', date('now', '-6 hours', '-14 days', 'weekday 6'), 'finished', 3,
  json_array(json_object('name', 'Open', 'entryFee', 20)),
  json_array(json_object('round', 1, 'date', date('now', '-6 hours', '-14 days', 'weekday 6'), 'time', '10:00'), json_object('round', 2, 'date', date('now', '-6 hours', '-14 days', 'weekday 6'), 'time', '12:00'), json_object('round', 3, 'date', date('now', '-6 hours', '-14 days', 'weekday 6'), 'time', '14:00')));
INSERT INTO tournaments (id, slug, name, location, venue, description, created_by, is_rated, is_visible, requires_lca_membership, time_control, entry_fee, max_players, reminder_1_enabled, reminder_2_enabled, date, end_date, rounds, status, registration_status, registration_closes_at, live_state, current_round, sections, round_schedule)
VALUES ('practice-family-day', 'practice-family-day', 'Practice Family Day (made-up, sign-up open)', 'Baton Rouge, LA', 'Pretend Hall',
  'Everything here is made up: the event, the players and the results. It exists only on a test copy of the site.',
  '7e57a000-0000-4000-8000-000000000002', 0, 1, 0, 'G/60;d5', 20, 40, 0, 0,
  date('now', '-6 hours', '+21 days', 'weekday 6'), date('now', '-6 hours', '+21 days', 'weekday 6'), 4, 'upcoming', 'open', date('now', '-6 hours', '+21 days', 'weekday 6', '-1 day'), 'idle', NULL,
  json_array(json_object('name', 'Open', 'entryFee', 20), json_object('name', 'Scholastic', 'entryFee', 10, 'gradeMin', 0, 'gradeMax', 12, 'rulesSet', json('true'))),
  json_array(json_object('round', 1, 'date', date('now', '-6 hours', '+21 days', 'weekday 6'), 'time', '10:00'), json_object('round', 2, 'date', date('now', '-6 hours', '+21 days', 'weekday 6'), 'time', '11:30'), json_object('round', 3, 'date', date('now', '-6 hours', '+21 days', 'weekday 6'), 'time', '13:30'), json_object('round', 4, 'date', date('now', '-6 hours', '+21 days', 'weekday 6'), 'time', '15:00')));
INSERT INTO clubs (id, name, city, description) VALUES ('practice-club', 'Practice Chess Club (made-up)', 'Baton Rouge', 'A made-up club that runs one of the practice events. It exists only on a test copy of the site.');
INSERT INTO tournaments (id, slug, name, location, venue, description, created_by, club_id, is_rated, is_visible, requires_lca_membership, time_control, entry_fee, max_players, reminder_1_enabled, reminder_2_enabled, date, end_date, rounds, status, registration_status, registration_closes_at, live_state, current_round, sections, round_schedule)
VALUES ('practice-club-night', 'practice-club-night', 'Practice Club Night (made-up, free sign-up)', 'Baton Rouge, LA', 'Pretend Hall',
  'Everything here is made up: the event, the players and the results. It exists only on a test copy of the site.',
  '7e57a000-0000-4000-8000-000000000002', 'practice-club', 0, 1, 0, 'G/25;d5', 0, 40, 0, 0,
  date('now', '-6 hours', '+28 days', 'weekday 6'), date('now', '-6 hours', '+28 days', 'weekday 6'), 3, 'upcoming', 'open', date('now', '-6 hours', '+28 days', 'weekday 6', '-1 day'), 'idle', NULL,
  json_array(json_object('name', 'Everyone', 'entryFee', 0)),
  json_array(json_object('round', 1, 'date', date('now', '-6 hours', '+28 days', 'weekday 6'), 'time', '18:00'), json_object('round', 2, 'date', date('now', '-6 hours', '+28 days', 'weekday 6'), 'time', '19:00'), json_object('round', 3, 'date', date('now', '-6 hours', '+28 days', 'weekday 6'), 'time', '20:00')));

-- The triggers on tournaments made section and schedule rows of their own; these take their place with known ids.
DELETE FROM tournament_schedule_rounds WHERE schedule_id IN (SELECT id FROM tournament_schedules WHERE tournament_id LIKE 'practice-%');
DELETE FROM tournament_schedules WHERE tournament_id LIKE 'practice-%';
DELETE FROM tournament_sections WHERE tournament_id LIKE 'practice-%';
INSERT INTO tournament_sections (id, tournament_id, position, name, fee_regular, grade_min, grade_max, rules_set) VALUES
  ('practice-a0', 'practice-winter-open', 0, 'Open', 20, NULL, NULL, 0),
  ('practice-a1', 'practice-winter-open', 1, 'Scholastic', 10, 0, 12, 1),
  ('practice-c0', 'practice-fall-quick', 0, 'Open', 20, NULL, NULL, 0),
  ('practice-b0', 'practice-family-day', 0, 'Open', 20, NULL, NULL, 0),
  ('practice-b1', 'practice-family-day', 1, 'Scholastic', 10, 0, 12, 1),
  ('practice-d0', 'practice-club-night', 0, 'Everyone', 0, NULL, NULL, 0);
INSERT INTO tournament_schedules (id, tournament_id, position, label, is_primary) VALUES
  ('practice-a', 'practice-winter-open', 0, 'Main schedule', 1),
  ('practice-c', 'practice-fall-quick', 0, 'Main schedule', 1),
  ('practice-b', 'practice-family-day', 0, 'Main schedule', 1),
  ('practice-d', 'practice-club-night', 0, 'Main schedule', 1);
INSERT INTO tournament_schedule_rounds (schedule_id, round, date, time)
SELECT c.id, value ->> 'round', value ->> 'date', value ->> 'time'
  FROM tournament_schedules c JOIN tournaments t ON t.id = c.tournament_id, json_each(t.round_schedule)
 WHERE t.id LIKE 'practice-%';
INSERT INTO tournament_directors (tournament_id, member_id)
SELECT id, '7e57a000-0000-4000-8000-000000000002' FROM tournaments WHERE id LIKE 'practice-%';

-- Entries: section, player.
INSERT INTO registrations (id, tournament_id, member_id, section, payment_status, rating_at_entry, grade, section_id, schedule_id, registered_at, checked_in_at)
SELECT 'practice-reg-' || (value ->> 0) || '-' || (value ->> 1), s.tournament_id, m.id, s.name, 'paid', m.uscf_rating,
       CASE WHEN s.name = 'Scholastic' THEN '0-12' END, s.id, c.id, datetime(t.date, '-7 days'), datetime(t.date, '+23 hours')
  FROM json_each('[["a0",3],["a0",4],["a0",5],["a0",6],["a0",7],["a0",8],["a0",9],["a0",10],["a0",11],["a0",12],["a1",13],["a1",14],["a1",15],["a1",16],["a1",17],["c0",3],["c0",4],["c0",6],["c0",8],["c0",9],["c0",11]]')
  JOIN tournament_sections s ON s.id = 'practice-' || (value ->> 0)
  JOIN tournaments t ON t.id = s.tournament_id
  JOIN tournament_schedules c ON c.tournament_id = t.id
  JOIN members m ON m.id = '7e57a000-0000-4000-8000-' || printf('%012d', value ->> 1);

-- Games: section, round, board, White, Black, result.
INSERT INTO tournament_games (id, tournament_id, round, board, section, section_id, white_member_id, black_member_id, result, result_confirmed_by, result_confirmed_at)
SELECT 'practice-game-' || (value ->> 0) || '-' || (value ->> 1) || '-' || (value ->> 2), s.tournament_id, value ->> 1, value ->> 2, s.name, s.id,
       '7e57a000-0000-4000-8000-' || printf('%012d', value ->> 3),
       CASE WHEN value ->> 4 IS NOT NULL THEN '7e57a000-0000-4000-8000-' || printf('%012d', value ->> 4) END,
       value ->> 5,
       CASE WHEN value ->> 5 <> 'pending' THEN '7e57a000-0000-4000-8000-000000000002' END,
       CASE WHEN value ->> 5 <> 'pending' THEN datetime('now') END
  FROM json_each('[["c0",1,1,3,8,"1-0"],
  ["c0",1,2,9,4,"0-1"],
  ["c0",1,3,6,11,"1/2-1/2"],
  ["c0",2,1,4,3,"0-1"],
  ["c0",2,2,8,6,"1/2-1/2"],
  ["c0",2,3,11,9,"0-1"],
  ["c0",3,1,3,9,"1/2-1/2"],
  ["c0",3,2,6,4,"0-1"],
  ["c0",3,3,11,8,"0-1"],
  ["a0",1,1,3,8,"1-0"],
  ["a0",1,2,9,4,"0-1"],
  ["a0",1,3,5,10,"1/2-1/2"],
  ["a0",1,4,11,6,"0-1"],
  ["a0",1,5,7,12,"1-0"],
  ["a0",2,1,6,3,"0-1"],
  ["a0",2,2,4,7,"1/2-1/2"],
  ["a0",2,3,8,5,"0-1"],
  ["a0",2,4,10,11,"1-0"],
  ["a0",2,5,12,9,"1-0"],
  ["a0",3,1,3,4,"pending"],
  ["a0",3,2,5,7,"pending"],
  ["a0",3,3,6,10,"1/2-1/2"],
  ["a0",3,4,11,12,"pending"],
  ["a0",3,5,9,8,"pending"],
  ["a1",1,1,13,15,"0-1"],
  ["a1",1,2,16,14,"1/2-1/2"],
  ["a1",1,3,17,null,"bye"],
  ["a1",2,1,14,17,"1/2-1/2"],
  ["a1",2,2,15,16,"1-0"],
  ["a1",2,3,13,null,"bye"],
  ["a1",3,1,17,15,"pending"],
  ["a1",3,2,14,13,"0-1"],
  ["a1",3,3,16,null,"bye"]]')
  JOIN tournament_sections s ON s.id = 'practice-' || (value ->> 0);
INSERT INTO round_publications (tournament_id, round, section_id, published_at, published_by)
SELECT DISTINCT tournament_id, round, section_id, datetime('now'), '7e57a000-0000-4000-8000-000000000002'
  FROM tournament_games WHERE tournament_id LIKE 'practice-%';
