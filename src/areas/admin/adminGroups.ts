// src/areas/admin/adminGroups.ts
//
// The grouped sidebar of the admin home (WS08, Work-I): Home; Needs attention; How do I…? (the guide); Members; Tournaments; Clubs; Content;
// Board; Email; Site; Audit. Each row opens one of the existing sections, or the home's own: home, needs-attention
// and site. A group with one row is drawn as that row alone. The id of a row is the Admin address after /admin;
// Home is /admin.
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'
import { Activity, Award, Building2, CircleHelp, CreditCard, FileText, Image as ImageIcon, ClipboardList, Crown, Handshake, History, Home, Mail, Megaphone, MessageSquare, Newspaper, Send, Settings, Trophy, Users, Video, type LucideIcon } from 'lucide-react'

export type HomeSection =
  | 'home' | 'needs-attention' | 'site' | 'site-health' | 'guide' | 'meeting' | 'newsletter'
  | 'members' | 'tournaments' | 'external-events' | 'clubs' | 'champions'
  | 'news' | 'announcements' | 'board-seats' | 'support' | 'email' | 'mail-archive' | 'sponsors' | 'site-photos' | 'site-settings' | 'activity' | 'minutes' | 'documents' | 'payments'

export interface HomeItem { id: HomeSection; label: string; icon: LucideIcon }
export interface HomeGroup { label: string; items: HomeItem[] }

/**
 * The groups. `emailLabel` is the mail section's name today (it follows mailOnePage). `archive` adds the Mail archive row to
 * the Email group (mailArchive on, for an LCA admin or a holder of the President or Secretary-Treasurer seat), which has an address of its own.
 * `sponsors` adds the Sponsors row to the Content group (sponsors on, for an LCA admin or a holder of the President or Media manager seat), also with an address of its own.
 * `photos` adds the Site photos row to the Site group (sitePhotos on, for an LCA admin or a holder of the President or Media manager seat), also with an address of its own.
 * `meeting` adds the Annual meeting row to the Content group, for who edits the meeting's details (an LCA admin, or the holder of the President or Media manager seat); its address is /admin/meeting, as before the grouped sidebar.
 * `settings` adds the Site settings row to the Site group (siteSettings on, for an LCA admin, whose page it is alone), also with an address of its own. Until it had a row, the page was reached only by a link on the Audit log and one on Site health.
 */
export function homeGroups(emailLabel: string, mailing: boolean, archive = false, sponsors = false, photos = false, meeting = false, settings = false, payments = false): HomeGroup[] {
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
      ...(payments ? [{ id: 'payments' as const, label: 'Card payments to check', icon: CreditCard }] : []),
    ] },
    { label: 'Clubs', items: [{ id: 'clubs', label: 'Clubs', icon: Building2 }] },
    { label: 'Content', items: [
      { id: 'news', label: 'News posts', icon: Newspaper },
      { id: 'announcements', label: 'Site banners', icon: Megaphone },
      { id: 'champions', label: 'State champions', icon: Crown },
      ...(meeting ? [{ id: 'meeting' as const, label: 'Annual meeting', icon: Video }] : []),
      ...(sponsors ? [{ id: 'sponsors' as const, label: 'Sponsors', icon: Handshake }] : []),
      { id: 'minutes', label: 'Minutes', icon: FileText },
      { id: 'documents', label: 'Bylaws and documents', icon: FileText },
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
    { label: 'Site', items: [...(FEATURES.controlRoom ? [{ id: 'site-health' as const, label: 'Site health', icon: Activity }] : []), { id: 'site', label: 'Scheduled jobs', icon: Settings }, ...(photos ? [{ id: 'site-photos' as const, label: 'Site photos', icon: ImageIcon }] : []), ...(settings ? [{ id: 'site-settings' as const, label: 'Site settings', icon: Settings }] : [])] },
    { label: 'Audit', items: [{ id: 'activity', label: 'Audit log', icon: History }] },
  )
  return groups
}

/** The address of a row. */
export function homePath(id: HomeSection): string {
  if (id === 'home') return '/admin'
  // Minutes and documents are kept on their own public pages, where Admin's viewers also edit them.
  if (id === 'minutes' && FEATURES.recordsPage) return `${navEntry('records').href}#manage`
  if (id === 'minutes') return navEntry('minutes').href ?? '/governance/minutes'
  if (id === 'documents' && FEATURES.recordsPage) return `${navEntry('records').href}#manage`
  if (id === 'documents') return navEntry('bylawsRules').href ?? '/governance/bylaws'
  return `/admin/${id}`
}

/** The eight items of the admin frame's menu (adminFrame). */
type AreaId = 'home' | 'needs-attention' | 'members' | 'tournaments' | 'clubs' | 'content' | 'email' | 'site'

const AREAS: { id: AreaId; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'needs-attention', label: 'Needs attention', icon: ClipboardList },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'tournaments', label: 'Tournaments', icon: Trophy },
  { id: 'clubs', label: 'Clubs', icon: Building2 },
  { id: 'content', label: 'Content', icon: Newspaper },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'site', label: 'Site and audit', icon: Settings },
]

/** The item each page sits under. Every page is named here, so a new one cannot be left out of the folded menu. */
const AREA_OF: Record<HomeSection, AreaId> = {
  home: 'home', guide: 'home',
  'needs-attention': 'needs-attention',
  members: 'members', 'board-seats': 'members', support: 'members',
  tournaments: 'tournaments', 'external-events': 'tournaments', payments: 'tournaments',
  clubs: 'clubs',
  news: 'content', announcements: 'content', champions: 'content', meeting: 'content', sponsors: 'content', minutes: 'content', documents: 'content',
  email: 'email', newsletter: 'email', 'mail-archive': 'email',
  site: 'site', 'site-health': 'site', 'site-photos': 'site', 'site-settings': 'site', activity: 'site',
}

export interface HomeArea { id: AreaId; label: string; icon: LucideIcon; pages: HomeItem[] }

/** The same pages as `groups`, folded under the eight items; an item with no page the person may open is left out. */
export function foldGroups(groups: HomeGroup[]): HomeArea[] {
  const pages = groups.flatMap((g) => g.items)
  return AREAS.map((area) => ({ ...area, pages: pages.filter((p) => AREA_OF[p.id] === area.id) })).filter((area) => area.pages.length > 0)
}
