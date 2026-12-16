// src/areas/admin/mailArchiveAudit.ts
//
// How Admin activity (AuditLogPanel) names the mail archive's three reads (mailArchive): a page of the list looked through, a
// message opened, and an original file downloaded. Each row names the reader as the actor and a message by the first eight
// characters of its id; the server writes no address, subject or word of a message (functions/utils/mail/archiveReads.ts).
import { Download, Eye, Pencil, Trash2, type LucideIcon } from 'lucide-react'

/** The log's filter for the three reads, shown only while mailArchive is on. */
export const MAIL_ARCHIVE_FILTER = { value: 'mail_archive_list,mail_archive_view,mail_archive_download,mail_archive_route_set,mail_archive_route_removed', label: 'Mail archive' }

/** The label, icon and colors of each of the three reads. */
export const MAIL_ARCHIVE_META: Record<string, { label: string; icon: LucideIcon; className: string }> = {
  mail_archive_list: { label: 'Looked through the mail archive', icon: Eye, className: 'bg-info-100 text-info-800' },
  mail_archive_view: { label: 'Opened an archived message', icon: Eye, className: 'bg-info-100 text-info-800' },
  mail_archive_download: { label: 'Downloaded an archived message', icon: Download, className: 'bg-info-100 text-info-800' },
  mail_archive_route_set: { label: 'Saved a forwarding address', icon: Pencil, className: 'bg-info-100 text-info-800' },
  mail_archive_route_removed: { label: 'Removed a forwarding address', icon: Trash2, className: 'bg-bad-100 text-bad-800' },
}

/** The line under an entry's label: a read's page and the names of the filters used or the message's short id, or a forwarding address's name; null for any other action. */
export function mailArchiveWords(action: string, detail: Record<string, unknown>): string | null {
  if (action === 'mail_archive_list') {
    const filters = Array.isArray(detail.filters) ? detail.filters.filter((f): f is string => typeof f === 'string') : []
    return typeof detail.page === 'number' ? `Page ${detail.page}${filters.length ? `, filtered by ${filters.join(', ')}` : ''}` : null
  }
  if (action === 'mail_archive_view' || action === 'mail_archive_download') return typeof detail.id === 'string' ? `Message ${detail.id.slice(0, 8)}` : null
  if (action === 'mail_archive_route_set') {
    const people = typeof detail.people === 'number' ? `${detail.people} ${detail.people === 1 ? 'person' : 'people'}` : null
    return typeof detail.name === 'string' ? `${detail.name}@: ${detail.was === 'added' ? 'added' : 'changed'}${people ? `, passed on to ${people}` : ''}` : null
  }
  if (action === 'mail_archive_route_removed') return typeof detail.name === 'string' ? `${detail.name}@ removed` : null
  return null
}
