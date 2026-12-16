// functions/utils/admin/postAudit.ts
//
// The Admin activity rows for News posts and site banners (decision 107): the creation, publishing and deletion of
// a post or a banner, by whoever made it, an LCA admin or the holder of the Media manager seat. Written only while
// MAIL_TOOLS_ON is set, read here at each call; while it is unset these handlers write no row, as before. Each row
// names the post's title or the banner's words, cut to 80 characters, and the row's id; never an address.
import type { MemberRow } from '../../types'
import { MAIL_TOOLS_ON } from '../mail/switches'
import { recordAdminAction, type AdminAction } from './audit'

/** The six actions, each with a label in src/areas/admin/components/AuditLogPanel.tsx. */
export type PostAuditAction = Extract<AdminAction, 'post_create' | 'post_publish' | 'post_delete' | 'banner_create' | 'banner_publish' | 'banner_delete'>

/** How long a row's label may run: the title or the words, cut with no mark. */
const LABEL_LENGTH = 80

/** A banner's label: its words, or its link's words when it has none. */
export function bannerLabel(row: { message?: string | null; link_label?: string | null }): string {
  return (row.message?.trim() || row.link_label?.trim() || '').slice(0, LABEL_LENGTH)
}

/** Writes one row while MAIL_TOOLS_ON is set; never throws, as recordAdminAction never does. */
export async function recordPostAction(
  db: D1Database,
  actor: MemberRow,
  action: PostAuditAction,
  label: string,
  detail: { postId: string } | { bannerId: string },
): Promise<void> {
  if (!MAIL_TOOLS_ON) return
  await recordAdminAction(db, actor, { action, targetLabel: label.slice(0, LABEL_LENGTH), detail })
}
