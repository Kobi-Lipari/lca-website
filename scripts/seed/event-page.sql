-- scripts/seed/event-page.sql
--
-- Extra made-up events for the event page's browser test (test/a11y-event), loaded after fixtures.sql into that
-- test's own database only. Registration closed, full, a waitlist, and an event with no venue, sections or prizes.
DELETE FROM registrations WHERE tournament_id LIKE 'ev-%';
DELETE FROM tournaments WHERE id LIKE 'ev-%';

INSERT INTO tournaments (
  id, name, location, venue, date, end_date, entry_fee, sections, rounds, max_players, status, description,
  registration_status, registration_opens_at, registration_closes_at, is_rated, is_visible, time_control
) VALUES
  ('ev-closed', 'Fixture Closed Classic', 'Baton Rouge, LA', 'Fixture Community Center', date('now', '+12 days'), NULL, 30,
   '[{"name":"Open","entryFee":30,"prizeFund":"$300 based on 20 entries"}]', 4, 40, 'upcoming', 'A made-up event whose registration has closed.',
   'closed', datetime('now', '-20 days'), date('now', '-1 days'), 1, 1, 'G/60;d5'),
  ('ev-full', 'Fixture Full House', 'Monroe, LA', 'Fixture Library', date('now', '+14 days'), NULL, 25,
   '[{"name":"Open","entryFee":25}]', 3, 3, 'upcoming', 'A made-up event with every spot taken.',
   'open', datetime('now', '-10 days'), date('now', '+10 days'), 1, 1, 'G/45;d5'),
  ('ev-wait', 'Fixture Waitlist Open', 'Lafayette, LA', 'Fixture Hall', date('now', '+16 days'), NULL, 25,
   '[{"name":"Open","entryFee":25}]', 3, 2, 'upcoming', 'A made-up full event with one person waiting.',
   'open', datetime('now', '-10 days'), date('now', '+12 days'), 1, 1, 'G/45;d5'),
  ('ev-bare', 'Fixture Bare Bones', 'Shreveport, LA', NULL, date('now', '+20 days'), NULL, 10,
   '[]', 3, NULL, 'upcoming', NULL,
   'open', datetime('now', '-2 days'), date('now', '+18 days'), 0, 1, NULL);

INSERT INTO registrations (id, tournament_id, member_id, section, payment_status, rating_at_entry, registered_at)
VALUES
  ('ev-r-full-1', 'ev-full', 'fx-m-p1', 'Open', 'paid', 1910, datetime('now', '-6 days')),
  ('ev-r-full-2', 'ev-full', 'fx-m-p2', 'Open', 'paid', 1660, datetime('now', '-5 days')),
  ('ev-r-full-3', 'ev-full', 'fx-m-p3', 'Open', 'paid', 1410, datetime('now', '-4 days')),
  ('ev-r-wait-1', 'ev-wait', 'fx-m-p1', 'Open', 'paid', 1910, datetime('now', '-6 days')),
  ('ev-r-wait-2', 'ev-wait', 'fx-m-p2', 'Open', 'paid', 1660, datetime('now', '-5 days'));
INSERT INTO registrations (id, tournament_id, member_id, section, payment_status, rating_at_entry, registered_at, waitlisted_at)
VALUES ('ev-r-wait-3', 'ev-wait', 'fx-m-p3', 'Open', 'pending', 1410, datetime('now', '-3 days'), datetime('now', '-3 days'));
