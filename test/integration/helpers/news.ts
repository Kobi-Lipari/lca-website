// test/integration/helpers/news.ts — made-up posts, events and games for the News and results tests.
import { env } from 'cloudflare:test'
import { seedMember, seedRegistration, seedTournament } from '../factories'

let n = 0

export interface PostSeed {
  id?: string
  slug?: string
  title?: string
  summary?: string
  published?: string | null
  category?: string | null
  source?: 'lca' | 'facebook'
  status?: 'draft' | 'published'
  pinned?: number
  pinnedUntil?: string | null
  promoted?: boolean
  hidden?: boolean
  hiddenBy?: string | null
  facebookId?: string | null
  facebookCreatedAt?: string | null
  /** The last day the post shows on the public lists (migration 0110); left out, none, so it counts from its date. */
  activeUntil?: string | null
}

/** One lca_posts row, written straight into the table. Returns the row's id. */
export async function seedPost(opts: PostSeed = {}): Promise<string> {
  n += 1
  const id = opts.id ?? `post-test-${n}`
  const source = opts.source ?? 'lca'
  const facebookId = opts.facebookId === undefined ? (source === 'facebook' ? `fbid${n}` : null) : opts.facebookId
  await env.DB.prepare(
    `INSERT INTO lca_posts (id, slug, title, summary, status, pinned, pinned_until, published_at, category, source,
                            facebook_post_id, facebook_url, facebook_created_at, promoted_at, hidden_at, hidden_by, active_until)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id,
    opts.slug ?? (source === 'facebook' ? `fb-${facebookId}` : `sample-post-${n}`),
    opts.title ?? `Sample post ${n}`,
    opts.summary ?? 'Example words.',
    opts.status ?? 'published',
    opts.pinned ?? 0,
    opts.pinnedUntil ?? null,
    opts.published === undefined ? '2026-10-01' : opts.published,
    opts.category ?? null,
    source,
    facebookId,
    facebookId ? `https://www.facebook.com/example/posts/${facebookId}` : null,
    opts.facebookCreatedAt ?? null,
    opts.promoted ? "2026-10-02 12:00:00" : null,
    opts.hidden ? '2026-10-03 12:00:00' : null,
    opts.hiddenBy === undefined ? null : opts.hiddenBy,
    opts.activeUntil ?? null,
  ).run()
  return id
}

/** Takes away the three posts migration 0037 inserts, so a test counts only its own. */
export async function clearPosts(): Promise<void> {
  await env.DB.prepare('DELETE FROM lca_posts').run()
}

/** Takes away every event, club and club post a test made (events cascade to their games and entries). */
export async function clearEvents(): Promise<void> {
  await env.DB.prepare('DELETE FROM club_news').run()
  await env.DB.prepare('DELETE FROM tournament_games').run()
  await env.DB.prepare('DELETE FROM registrations').run()
  await env.DB.prepare('DELETE FROM tournament_sections').run()
  await env.DB.prepare('DELETE FROM tournaments').run()
}

/**
 * A finished event with players and games: `scores` names who beat whom in
 * one round, so the first name wins. Returns the event's id.
 */
export async function seedFinishedEvent(opts: { id?: string; name: string; date: string; players?: string[]; isVisible?: boolean; status?: 'completed' | 'upcoming' | 'active'; withGames?: boolean }): Promise<string> {
  const names = opts.players ?? ['Avery Sample', 'Riley Example']
  const id = await seedTournament({
    id: opts.id, name: opts.name, date: opts.date, status: opts.status ?? 'completed', isVisible: opts.isVisible, rounds: 1,
    sections: [{ name: 'Open', entryFee: 0 }],
  })
  const ids: string[] = []
  for (const name of names) {
    const memberId = await seedMember({ fullName: name })
    await seedRegistration({ tournamentId: id, memberId, section: 'Open' })
    ids.push(memberId)
  }
  if (opts.withGames !== false && ids.length >= 2) {
    await env.DB.prepare(
      `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result)
       VALUES (?, ?, 1, 1, 'Open', ?, ?, '1-0')`,
    ).bind(`game-${id}`, id, ids[0], ids[1]).run()
  }
  return id
}
