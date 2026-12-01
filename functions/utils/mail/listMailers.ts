// functions/utils/mail/listMailers.ts
//
// Who may send the LCA newsletter, written once (ws16-sending-next.md, rule
// 20). requireListMailer in ../auth.ts asks it at each request, and the
// scheduled-jobs worker will ask it of the person who scheduled a letter when
// the letter's time comes, so the two cannot drift. The second factor is not
// part of it: only a signed-in session carries one, so the guard asks for it
// apart, and the worker cannot.
//
// listMailerAnswer is the rule over plain facts; listMailerStanding reads the
// two seats it needs, in the order the guard always has, so an LCA admin reads
// no seat and the Media manager seat is read only when it can count;
// newsletterMailers lists everyone the rule admits now, for the worker's
// email when it holds a scheduled letter. The
// three files it imports import nothing but a type, so the worker takes in no
// other code.

import { MEDIA_MANAGER_SEAT, holdsMediaManagerSeat } from '../admin/mediaManager'
import { OBSERVER_ROLES } from '../admin/observerRoles'
import { holdsPresidentSeat } from '../admin/presidentSeat'

/**
 * How a person stands to the newsletter: one of the three who may send it, or refused, with the refusal the guard
 * gives. 'list_mailers_only' is LIST_MAILERS_ONLY's 403 and 'forbidden' the plain 'Forbidden'.
 */
export type ListMailerStanding = 'lca_admin' | 'president' | 'media_manager' | 'list_mailers_only' | 'forbidden'

/** The facts the rule reads, as plain data. A seat not read counts as not held, which the order below allows. */
export interface ListMailerFacts {
  /** The member's role, as members.role holds it. */
  role: string
  /** Whether they hold the President seat now. */
  president: boolean
  /** Whether they hold the Media manager seat now. */
  mediaManager: boolean
  /** MAIL_LISTS_ON as the caller reads it. */
  listsOn: boolean
}

/**
 * The rule, in the guard's order: an LCA admin; then the President seat's holder, whatever their role; then, only
 * while the newsletter list is switched on, the Media manager seat's holder, whatever their role but an LCA admin's;
 * and anyone else refused, an observer or officer in LIST_MAILERS_ONLY's words and, while the list is on, everyone.
 */
export function listMailerAnswer(facts: ListMailerFacts): ListMailerStanding {
  if (facts.role === 'lca_admin') return 'lca_admin'
  if (facts.president) return 'president'
  if (!facts.listsOn) return (OBSERVER_ROLES as readonly string[]).includes(facts.role) ? 'list_mailers_only' : 'forbidden'
  if (facts.mediaManager) return 'media_manager'
  return 'list_mailers_only'
}

/** Whether a standing may send the newsletter: one of the three. */
export const maySendNewsletter = (standing: ListMailerStanding): boolean =>
  standing === 'lca_admin' || standing === 'president' || standing === 'media_manager'

/**
 * How a member stands to the newsletter now, reading only the seats the rule needs: none for an LCA admin, the
 * President seat for anyone else, and the Media manager seat only after that and while the list is on.
 */
export async function listMailerStanding(db: D1Database, member: { id: string; role: string }, listsOn: boolean): Promise<ListMailerStanding> {
  const facts: ListMailerFacts = { role: member.role, president: false, mediaManager: false, listsOn }
  if (member.role === 'lca_admin') return listMailerAnswer(facts)
  facts.president = await holdsPresidentSeat(db, member.id)
  if (facts.president || !listsOn) return listMailerAnswer(facts)
  facts.mediaManager = await holdsMediaManagerSeat(db, member.id)
  return listMailerAnswer(facts)
}

/** One person who may send the newsletter now, as newsletterMailers reads them. */
export interface NewsletterMailer {
  id: string
  email: string
  fullName: string
  standing: ListMailerStanding
}

/**
 * Everyone who may send the newsletter now, by listMailerAnswer itself: every LCA admin, the President seat's holder
 * and, while the list is on, the Media manager seat's holder, each once, in the order of their addresses. The second
 * factor is not part of it. The scheduled-jobs worker tells them when it holds a scheduled letter (K's decision 90,
 * choice 6). One query, which reads the seats as holdsPresidentSeat and holdsMediaManagerSeat read them.
 */
export async function newsletterMailers(db: D1Database, listsOn: boolean): Promise<NewsletterMailer[]> {
  const seat = (slug: string) =>
    `EXISTS (SELECT 1 FROM board_seat_assignments a JOIN board_members s ON s.id = a.seat_id
              WHERE a.member_id = m.id AND a.ended_at IS NULL AND s.is_active = 1 AND s.slug = ${slug})`
  const { results } = await db
    .prepare(
      `SELECT m.id, m.email, m.full_name, m.role, ${seat("'president'")} AS president, ${seat('?1')} AS media_manager
         FROM members m
        WHERE m.role = 'lca_admin'
           OR m.id IN (SELECT a.member_id FROM board_seat_assignments a JOIN board_members s ON s.id = a.seat_id
                        WHERE a.ended_at IS NULL AND s.is_active = 1 AND s.slug IN ('president', ?1))
        ORDER BY lower(m.email), m.id`,
    )
    .bind(MEDIA_MANAGER_SEAT)
    .all<{ id: string; email: string; full_name: string; role: string; president: number; media_manager: number }>()
  const seen = new Set<string>()
  const mailers: NewsletterMailer[] = []
  for (const row of results ?? []) {
    const standing = listMailerAnswer({ role: row.role, president: row.president === 1, mediaManager: row.media_manager === 1, listsOn })
    const address = row.email.trim().toLowerCase()
    if (!maySendNewsletter(standing) || address === '' || seen.has(address)) continue
    seen.add(address)
    mailers.push({ id: row.id, email: row.email, fullName: row.full_name, standing })
  }
  return mailers
}
