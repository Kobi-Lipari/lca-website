// src/areas/admin/adminGroups.ts
//
// The grouped sidebar of the admin home (WS08, Work-I): Home; Needs attention; How do I…? (the guide); Members; Tournaments; Clubs; Content;
// Board; Email; Site; Audit. Each row opens one of the existing sections, or the home's own: home, needs-attention
// and site. A group with one row is drawn as that row alone. The id of a row is the Admin address after /admin;
// Home is /admin.
import { FEATURES } from '@/lib/features'
import { Award, Building2, CircleHelp, FileText, Image as ImageIcon, ClipboardList, Crown, Handshake, History, Home, Mail, Megaphone, MessageSquare, Newspaper, Send, Settings, Trophy, Users, Video, type LucideIcon } from 'lucide-react'

export type HomeSection =
  | 'home' | 'needs-attention' | 'site' | 'guide' | 'meeting' | 'newsletter'
  | 'members' | 'tournaments' | 'external-events' | 'clubs' | 'champions'
  | 'news' | 'announcements' | 'board-seats' | 'support' | 'email' | 'mail-archive' | 'sponsors' | 'site-photos' | 'activity'

export interface HomeItem { id: HomeSection; label: string; icon: LucideIcon }
export interface HomeGroup { label: string; items: HomeItem[] }

/**
 * The groups. `emailLabel` is the mail section's name today (it follows mailOnePage). `archive` adds the Mail archive row to
 * the Email group (mailArchive on, for an LCA admin or a holder of the President or Treasurer seat), which has an address of its own.
 * `sponsors` adds the Sponsors row to the Content group (sponsors on, for an LCA admin or a holder of the President or Media manager seat), also with an address of its own.
 * `photos` adds the Site photos row to the Site group (sitePhotos on, for an LCA admin or a holder of the President or Media manager seat), also with an address of its own.
 * `meeting` adds the Annual meeting row to the Content group, for who edits the meeting's details (an LCA admin, or the holder of the President or Media manager seat); its address is /admin/meeting, as before the grouped sidebar.
 */
export function homeGroups(emailLabel: string, mailing: boolean, archive = false, sponsors = false, photos = false, meeting = false): HomeGroup[] {
  const groups: HomeGroup[] = [
    { label: 'Overview', items: [
      { id: 'home', label: 'Home', icon: Home },
      { id: 'needs-attention', label: 'Needs attention', icon: ClipboardList },
      { id: 'guide', label: 'How do I…?', icon: CircleHelp },
    ] },
    { label: 'Members', items: [{ id: 'members', label: 'Members and export', icon: Users }] },
    { label: 'Tournaments', items: [
      { id: 'tournaments', label: 'Tournaments', icon: Trophy },
      ...(FEATURES.selfServeAdmin ? [{ id: 'external-events' as const, label: 'External tournaments', icon: Trophy }] : []),
    ] },
    { label: 'Clubs', items: [{ id: 'clubs', label: 'Clubs', icon: Building2 }] },
    { label: 'Content', items: [
      { id: 'news', label: 'News posts', icon: Newspaper },
      { id: 'announcements', label: 'Site banners', icon: Megaphone },
      { id: 'champions', label: 'State champions', icon: Crown },
      ...(meeting ? [{ id: 'meeting' as const, label: 'Annual meeting', icon: Video }] : []),
      ...(sponsors ? [{ id: 'sponsors' as const, label: 'Sponsors', icon: Handshake }] : []),
    ] },
    { label: 'Board', items: [
      { id: 'board-seats', label: 'Board seats', icon: Award },
      { id: 'support', label: 'Support tickets', icon: MessageSquare },
    ] },
  ]
  const emailItems: HomeItem[] = [
    ...(mailing ? [{ id: 'email' as const, label: emailLabel, icon: Mail }] : []),
    ...(mailing && FEATURES.mailPage ? [{ id: 'newsletter' as const, label: 'Newsletter', icon: Send }] : []),
    ...(archive ? [{ id: 'mail-archive' as const, label: 'Mail archive', icon: FileText }] : []),
  ]
  if (emailItems.length > 0) groups.push({ label: 'Email', items: emailItems })
  groups.push(
    { label: 'Site', items: [{ id: 'site', label: 'Scheduled jobs', icon: Settings }, ...(photos ? [{ id: 'site-photos' as const, label: 'Site photos', icon: ImageIcon }] : [])] },
    { label: 'Audit', items: [{ id: 'activity', label: 'Audit log', icon: History }] },
  )
  return groups
}

/** The address of a row. */
export const homePath = (id: HomeSection): string => (id === 'home' ? '/admin' : `/admin/${id}`)
