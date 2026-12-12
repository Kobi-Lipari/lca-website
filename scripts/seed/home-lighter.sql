-- scripts/seed/home-lighter.sql
--
-- Loaded after the shared seed into the two homepage builds of test/home-lighter only: a calendar as full as the live one
-- (eight events in Louisiana, one of them this weekend and one for scholastic players), a second champion and a few more
-- clubs, all made up. Local databases only.
INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, contact, link, is_lca)
VALUES
  ('hl-p-1', 'Sample Weekend Open', date('now', 'weekday 6'), date('now', 'weekday 6', '+1 day'), 'Sample Organizer', 'New Orleans', 'LA', 'Sample Hall', 'US Chess', 'Open to all', 'o1@example.org', 'https://example.org/sample-weekend-open', 0),
  ('hl-p-2', 'Sample Scholastic Challenge', date('now', '+9 days'), date('now', '+9 days'), 'Sample Organizer', 'Lafayette', 'LA', 'Sample School', 'US Chess', 'Grades K-12', 'o2@example.org', 'https://example.org/sample-scholastic-challenge', 0),
  ('hl-p-3', 'Sample Bayou Classic', date('now', '+16 days'), date('now', '+17 days'), 'Sample Organizer', 'Baton Rouge', 'LA', 'Sample Hall', 'US Chess', 'Open to all', 'o3@example.org', 'https://example.org/sample-bayou-classic', 0),
  ('hl-p-4', 'Sample Rapid Night', date('now', '+22 days'), date('now', '+22 days'), 'Sample Organizer', 'Shreveport', 'LA', 'Sample Hall', 'US Chess', 'Open to all', 'o4@example.org', 'https://example.org/sample-rapid-night', 0),
  ('hl-p-5', 'Sample Spring Swiss', date('now', '+38 days'), date('now', '+40 days'), 'Sample Organizer', 'Lake Charles', 'LA', 'Sample Hall', 'US Chess', 'Open to all', 'o5@example.org', 'https://example.org/sample-spring-swiss', 0),
  ('hl-p-6', 'Sample Quick Quads', date('now', '+52 days'), date('now', '+52 days'), 'Sample Organizer', 'Houma', 'LA', 'Sample Hall', 'US Chess', 'Open to all', 'o6@example.org', 'https://example.org/sample-quick-quads', 0)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name, start_date = excluded.start_date, end_date = excluded.end_date, organizer = excluded.organizer,
  city = excluded.city, state = excluded.state, venue = excluded.venue, rating_system = excluded.rating_system,
  eligibility = excluded.eligibility, contact = excluded.contact, link = excluded.link, is_lca = excluded.is_lca;

INSERT INTO state_champions (id, year, title, champion, notes, tournament_id, kind)
VALUES
  ('hl-champ-1', CAST(strftime('%Y', 'now') AS INTEGER) - 1, 'Sample State Champion', 'Sample Champion One', NULL, NULL, 'state'),
  ('hl-champ-2', CAST(strftime('%Y', 'now') AS INTEGER) - 2, 'Sample State Champion', 'Sample Champion Two', NULL, NULL, 'state')
ON CONFLICT(id) DO UPDATE SET
  year = excluded.year, title = excluded.title, champion = excluded.champion, notes = excluded.notes,
  tournament_id = excluded.tournament_id, kind = excluded.kind;
