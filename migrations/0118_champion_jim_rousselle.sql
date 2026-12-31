-- 0118_champion_jim_rousselle.sql
--
-- Hand-written data migration. No table, column, index or trigger changes,
-- so functions/db/schema.ts and drizzle/meta are untouched and the file was
-- written without db:generate.
--
-- "James Rousselle", the Louisiana State Champion of 2011 and 2013, is the
-- same person as "Jim Rousselle", champion of 1974, 1976, 1977 and 1984. The
-- 0056 import kept the two names apart as the association's lists have
-- them. The later titles now go under "Jim Rousselle", so his titles stand
-- together and he is counted once. The rows keep their ids, years and
-- photos. Only the name is matched, so a second run changes nothing and an
-- admin's other edits to a row are kept.

UPDATE state_champions SET champion = 'Jim Rousselle' WHERE champion = 'James Rousselle';
