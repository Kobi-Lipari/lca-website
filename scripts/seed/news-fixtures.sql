-- scripts/seed/news-fixtures.sql
--
-- Made-up rows for the News pages' browser tests, loaded after scripts/seed/fixtures.sql into the News build's database
-- alone (test/a11y/global-setup.ts, A11Y_NEWS_VARIANT.extraSeeds). The two builds the rest of the suite reads keep
-- the one seed they always had. Every name, link and word here is made up; the links use example.org.
--
-- It adds what the News rebuild reads and the shared seed does not hold: a category on the two seeded posts and an end
-- date on the pin, a post mirrored from a Facebook page that was never promoted (it links out and has no page of its
-- own), one promoted to a story, one an admin hid (it is on no page), and a club's own post.

UPDATE lca_posts SET category = 'board', pinned_until = date('now', '+7 days') WHERE id = 'fx-post-pinned';
UPDATE lca_posts SET category = 'results' WHERE id = 'fx-post-recap';

INSERT INTO lca_posts (id, slug, title, summary, body_html, status, pinned, published_at, source, facebook_post_id, facebook_url, facebook_created_at, category, promoted_at, hidden_at)
VALUES
  ('fx-post-fb', 'fb-fx-1', 'Fixture Facebook post: open tonight.', 'Doors at 6:00 PM. A made-up post for tests.', '<p>Doors at 6:00 PM. A made-up post for tests.</p>',
   'published', 0, date('now', '-3 days'), 'facebook', 'fx-1', 'https://example.org/fixture/posts/fx-1', datetime('now', '-3 days'), NULL, NULL, NULL),
  ('fx-post-fb-promoted', 'fixture-promoted-story', 'Fixture promoted story', 'A made-up Facebook post given a page of its own.', '<p>A made-up Facebook post given a page of its own.</p>',
   'published', 0, date('now', '-9 days'), 'facebook', 'fx-2', 'https://example.org/fixture/posts/fx-2', datetime('now', '-9 days'), 'announcements', datetime('now', '-8 days'), NULL),
  ('fx-post-fb-hidden', 'fb-fx-3', 'Fixture hidden Facebook post', 'A made-up post an admin hid.', '<p>A made-up post an admin hid.</p>',
   'published', 0, date('now', '-12 days'), 'facebook', 'fx-3', 'https://example.org/fixture/posts/fx-3', datetime('now', '-12 days'), NULL, NULL, datetime('now', '-11 days'))
ON CONFLICT(id) DO UPDATE SET
  slug = excluded.slug, title = excluded.title, summary = excluded.summary, body_html = excluded.body_html, status = excluded.status,
  published_at = excluded.published_at, source = excluded.source, facebook_post_id = excluded.facebook_post_id, facebook_url = excluded.facebook_url,
  facebook_created_at = excluded.facebook_created_at, category = excluded.category, promoted_at = excluded.promoted_at, hidden_at = excluded.hidden_at;

INSERT INTO club_news (id, club_id, title, news_date, excerpt)
VALUES ('fx-club-news-1', 'fx-club-capital', 'Fixture club night moves to Thursdays', date('now', '-4 days'), 'A made-up club post for tests. Doors at 7:00 PM.')
ON CONFLICT(id) DO UPDATE SET club_id = excluded.club_id, title = excluded.title, news_date = excluded.news_date, excerpt = excluded.excerpt;
