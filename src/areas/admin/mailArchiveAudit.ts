// src/areas/admin/mailArchiveAudit.ts
//
// How Admin activity (AuditLogPanel) names the mail archive's entries (mailArchive): a page of the list looked through, a
// message opened, an original file or one attachment downloaded, a forwarding address saved or removed, and a message removed.
// Each row names the person as the actor and a message by the first eight characters of its id; the server writes no address,
// subject or word of a message (functions/utils/mail/archiveReads.ts). A removed message's row also holds the reason the admin wrote.
import { Download, Eye, Pencil, Trash2, type LucideIcon } from 'lucide-react'

/** The log's filter for the mail archive's entries, shown only while mailArchive is on. */
export const MAIL_ARCHIVE_FILTER = { value: 'mail_archive_list,mail_archive_view,mail_archive_download,mail_archive_route_set,mail_archive_route_removed,mail_archive_removed', label: 'Mail archive' }

/** The label, icon and colors of each entry. */
export const MAIL_ARCHIVE_META: Record<string, { label: string; icon: LucideIcon; className: string }> = {
  mail_archive_list: { label: 'Looked through the mail archive', icon: Eye, className: 'bg-info-100 text-info-800' },
  mail_archive_view: { label: 'Opened an archived message', icon: Eye, className: 'bg-info-100 text-info-800' },
  mail_archive_download: { label: 'Downloaded an archived message or one of its files', icon: Download, className: 'bg-info-100 text-info-800' },
  mail_archive_removed: { label: 'Removed an archived message', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
  mail_archive_route_set: { label: 'Saved a forwarding address', icon: Pencil, className: 'bg-info-100 text-info-800' },
  mail_archive_route_removed: { label: 'Removed a forwarding address', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
}

/** The line under an entry's label: a read's page and the names of the filters used or the message's short id, or a forwarding address's name; null for any other action. */
export function mailArchiveWords(action: string, detail: Record<string, unknown>): string | null {
  if (action === 'mail_archive_list') {
    const filters = Array.isArray(detail.filters) ? detail.filters.filter((f): f is string => typeof f === 'string') : []
    return typeof detail.page === 'number' ? `Page ${detail.page}${filters.length ? `, filtered by ${filters.join(', ')}` : ''}` : null
  }
  if (action === 'mail_archive_download') {
    if (typeof detail.id !== 'string') return null
    return typeof detail.attachment === 'number' ? `Message ${detail.id.slice(0, 8)}, attachment ${detail.attachment + 1}` : `Message ${detail.id.slice(0, 8)}`
  }
  if (action === 'mail_archive_view') return typeof detail.id === 'string' ? `Message ${detail.id.slice(0, 8)}` : null
  if (action === 'mail_archive_removed') {
    if (typeof detail.id !== 'string') return null
    return typeof detail.reason === 'string' ? `Message ${detail.id.slice(0, 8)} removed. Reason: ${detail.reason}` : `Message ${detail.id.slice(0, 8)} removed`
  }
  if (action === 'mail_archive_route_set') {
    const people = typeof detail.people === 'number' ? `${detail.people} ${detail.people === 1 ? 'person' : 'people'}` : null
    return typeof detail.name === 'string' ? `${detail.name}@: ${detail.was === 'added' ? 'added' : 'changed'}${people ? `, passed on to ${people}` : ''}` : null
  }
  if (action === 'mail_archive_route_removed') return typeof detail.name === 'string' ? `${detail.name}@ removed` : null
  return null
}
