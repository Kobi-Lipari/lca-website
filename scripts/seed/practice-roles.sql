-- scripts/seed/practice-roles.sql
--
-- Gives the people who signed in on a preview their part in the practice events (practice-load.sql). Who plays which
-- part is one row of site_settings, 'practice.roles': { "player": id, "parent": id, "directors": [ids] }, each id a
-- member's. It can be run at any time: it first hands every part back to the made-up people, then deals them again.
--
--   player     takes Newt Unrated's seat in the event under way, games and all, with a board in the round now on
--   parent     becomes the guardian of Dot Demoiselle and Pip Pawnington, who play in its Scholastic section
--   director   is added to all three events beside Dana Directorson
--
-- Run last by npm run db:practice:load, after scripts/db/preview-guard.ts. Never run it on lca-db.

UPDATE tournament_games SET white_member_id = '7e57a000-0000-4000-8000-000000000012'
 WHERE tournament_id = 'practice-winter-open' AND white_member_id = (SELECT member_id FROM registrations WHERE id = 'practice-reg-a0-12');
UPDATE tournament_games SET black_member_id = '7e57a000-0000-4000-8000-000000000012'
 WHERE tournament_id = 'practice-winter-open' AND black_member_id = (SELECT member_id FROM registrations WHERE id = 'practice-reg-a0-12');
UPDATE registrations SET member_id = '7e57a000-0000-4000-8000-000000000012' WHERE id = 'practice-reg-a0-12';
UPDATE members SET guardian_id = NULL WHERE id IN ('7e57a000-0000-4000-8000-000000000013', '7e57a000-0000-4000-8000-000000000014');
DELETE FROM tournament_directors WHERE tournament_id LIKE 'practice-%' AND member_id <> '7e57a000-0000-4000-8000-000000000002';

UPDATE registrations SET member_id = (SELECT m.id FROM site_settings s JOIN members m ON m.id = s.value ->> '$.player' WHERE s.key = 'practice.roles')
 WHERE id = 'practice-reg-a0-12'
   AND EXISTS (SELECT 1 FROM site_settings s JOIN members m ON m.id = s.value ->> '$.player' WHERE s.key = 'practice.roles');
UPDATE tournament_games SET white_member_id = (SELECT member_id FROM registrations WHERE id = 'practice-reg-a0-12')
 WHERE tournament_id = 'practice-winter-open' AND white_member_id = '7e57a000-0000-4000-8000-000000000012';
UPDATE tournament_games SET black_member_id = (SELECT member_id FROM registrations WHERE id = 'practice-reg-a0-12')
 WHERE tournament_id = 'practice-winter-open' AND black_member_id = '7e57a000-0000-4000-8000-000000000012';
UPDATE members SET guardian_id = (SELECT m.id FROM site_settings s JOIN members m ON m.id = s.value ->> '$.parent' WHERE s.key = 'practice.roles')
 WHERE id IN ('7e57a000-0000-4000-8000-000000000013', '7e57a000-0000-4000-8000-000000000014');
INSERT OR IGNORE INTO tournament_directors (tournament_id, member_id)
SELECT t.id, m.id FROM tournaments t, site_settings s, json_each(s.value, '$.directors') d JOIN members m ON m.id = d.value
 WHERE t.id LIKE 'practice-%' AND s.key = 'practice.roles';
