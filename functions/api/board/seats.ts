// functions/api/board/seats.ts
//
// Public seat list for the contact form's recipient picker and the board page.
// Deliberately does NOT select any email address: the whole point of routing
// through seats is that a visitor never sees one. Each holder's short bio
// (members.board_bio) and an unlinked seat's own (board_members.bio) come
// with the photos, for the Board page. A seat's name is written as the site
// writes it (boardRoleLabel): US Chess, in the singular, with an en dash in
// Secretary–Treasurer.

import type { Env } from '../../types'
import { handleOptions, jsonResponse } from '../../utils/response'
import { boardRoleLabel } from '../../../domain/members/boardRole'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  // GROUP_CONCAT rather than one row per holder: a shared seat (two USCF
  // Delegates, say) is still ONE card and ONE entry in the contact dropdown.
  // holder_count is what tells the UI whether to say "Message Adriana" or
  // "Message the delegates".
  const { results } = await context.env.DB.prepare(
    `SELECT s.id,
            s.slug,
            s.role,
            s.category,
            s.sort_order,
            s.is_shared,
            s.photo_url,
            s.bio,
            COALESCE(GROUP_CONCAT(m.full_name, ' & '), s.name) AS holder_name,
            COUNT(a.id) AS holder_count,
            (SELECT MAX(COALESCE(h.ended_at, h.started_at)) FROM board_seat_assignments h WHERE h.seat_id = s.id) AS changed_at
       FROM board_members s
       LEFT JOIN board_seat_assignments a
              ON a.seat_id = s.id AND a.ended_at IS NULL
       LEFT JOIN members m ON m.id = a.member_id
      WHERE s.is_active = 1 AND s.is_listed = 1
      GROUP BY s.id
      ORDER BY s.sort_order ASC, s.role ASC`,
  ).all<Record<string, unknown>>()

  // Each current holder, for photos (a shared seat can have several).
  const held = await context.env.DB.prepare(
    `SELECT a.seat_id, m.id AS member_id, m.full_name AS name, m.photo_url, m.board_bio AS bio
       FROM board_seat_assignments a
       JOIN members m ON m.id = a.member_id
      WHERE a.ended_at IS NULL
      ORDER BY a.started_at`,
  ).all<{ seat_id: string; member_id: string; name: string; photo_url: string | null; bio: string | null }>()
  const bySeat = new Map<string, Array<{ member_id: string; name: string; photo_url: string | null; bio: string | null }>>()
  for (const h of held.results ?? []) {
    bySeat.set(h.seat_id, [...(bySeat.get(h.seat_id) ?? []), { member_id: h.member_id, name: h.name, photo_url: h.photo_url, bio: h.bio }])
  }

  return jsonResponse({ seats: (results ?? []).map((s) => ({ ...s, role: boardRoleLabel(String(s.role ?? '')), holders: bySeat.get(s.id as string) ?? [] })) })
}