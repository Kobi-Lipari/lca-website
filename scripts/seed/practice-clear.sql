-- scripts/seed/practice-clear.sql
--
-- Takes the practice events (practice-load.sql) off the preview database, with everything tried on them: entries,
-- family orders and their test payments, pairings, results, scans, follows, walk-in guests and directors.
-- Run by npm run db:practice:clear, and first by npm run db:practice:load, both after scripts/db/preview-guard.ts,
-- which stops unless the target is lca-db-preview. Never run it on lca-db.
--
-- It owns only ids starting "practice-" (events, all they hold, and one club) and members whose id starts "7e57a000-". Real
-- accounts that signed in on a preview keep their row. Who plays which part ('practice.roles' in site_settings) is
-- kept, so loading again gives each person their part back. No statement holds a semicolon of its own.

UPDATE tournaments SET key_game_id = NULL WHERE id LIKE 'practice-%';
DELETE FROM scanned_games WHERE job_id IN (SELECT id FROM scan_jobs WHERE tournament_id LIKE 'practice-%');
DELETE FROM scan_jobs WHERE tournament_id LIKE 'practice-%';
DELETE FROM result_reports WHERE tournament_id LIKE 'practice-%';
DELETE FROM round_publications WHERE tournament_id LIKE 'practice-%';
DELETE FROM payments WHERE reference_id IN (SELECT id FROM registrations WHERE tournament_id LIKE 'practice-%')
   OR id IN (SELECT l.payment_id FROM registration_order_lines l JOIN registration_orders o ON o.id = l.order_id WHERE o.tournament_id LIKE 'practice-%');
DELETE FROM registration_order_lines WHERE order_id IN (SELECT id FROM registration_orders WHERE tournament_id LIKE 'practice-%');
DELETE FROM registration_orders WHERE tournament_id LIKE 'practice-%';
DELETE FROM tournament_games WHERE tournament_id LIKE 'practice-%';
DELETE FROM registrations WHERE tournament_id LIKE 'practice-%';
DELETE FROM follows WHERE target_key LIKE 'practice-%' OR target_key LIKE '7e57a000-%';
DELETE FROM tournament_directors WHERE tournament_id LIKE 'practice-%';
DELETE FROM tournament_schedule_rounds WHERE schedule_id IN (SELECT id FROM tournament_schedules WHERE tournament_id LIKE 'practice-%');
DELETE FROM tournament_schedules WHERE tournament_id LIKE 'practice-%';
DELETE FROM tournament_sections WHERE tournament_id LIKE 'practice-%';
DELETE FROM tournaments WHERE id LIKE 'practice-%';
UPDATE members SET club_id = NULL WHERE club_id = 'practice-club';
DELETE FROM club_reports WHERE club_id = 'practice-club';
DELETE FROM club_rep_requests WHERE club_id = 'practice-club';
DELETE FROM club_slug_history WHERE club_id = 'practice-club';
DELETE FROM clubs WHERE id = 'practice-club';

-- Walk-ins a tester added are guest members of their own; with their entry gone nothing else holds them.
UPDATE admin_audit_log SET target_member_id = NULL
 WHERE target_member_id LIKE '7e57a000-%'
    OR target_member_id IN (SELECT m.id FROM members m WHERE m.role = 'guest' AND m.id NOT LIKE 'fx-%'
                              AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.member_id = m.id));
DELETE FROM payments WHERE member_id LIKE '7e57a000-%'
    OR member_id IN (SELECT m.id FROM members m WHERE m.role = 'guest' AND m.id NOT LIKE 'fx-%'
                       AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.member_id = m.id));
DELETE FROM uscf_rating_history WHERE member_id LIKE '7e57a000-%';
DELETE FROM members WHERE role = 'guest' AND id NOT LIKE 'fx-%'
   AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.member_id = members.id);
DELETE FROM members WHERE id LIKE '7e57a000-%';
