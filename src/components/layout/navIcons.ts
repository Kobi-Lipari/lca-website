// src/components/layout/navIcons.ts
//
// The icon drawn for each icon name of the navigation model
// (src/lib/nav.ts): the tab bar's five (src/components/layout/BottomTabs.tsx)
// and the Menu sheet's six tiles (src/components/layout/MobileMenu.tsx),
// each from the site's icon set, lucide-react. A name with no icon here
// fails the type check. A file of its own, not a component's, since the
// lint rule for fast refresh wants a file that exports a component to
// export components alone.
import { GraduationCap, IdCard, Landmark, Menu as MenuIcon, Newspaper, Trophy, User, Users, createLucideIcon, type LucideIcon } from 'lucide-react'
import type { NavIcon } from '@/lib/nav'

/**
 * The Home tab's house, lucide's House icon with its own drawing (v1, the same two paths), made here and not imported:
 * the tab bar is in the first load of every page, and importing House would put the icon's file in that load too, one
 * more request for a tab that is off until tabBarHome is on.
 */
const House = createLucideIcon('house', [
  ['path', { d: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8', key: '5wwlr5' }],
  ['path', { d: 'M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', key: 'r6nss1' }],
])

export const NAV_ICONS: { readonly [I in NavIcon]: LucideIcon } = {
  trophy: Trophy,
  users: Users,
  user: User,
  menu: MenuIcon,
  'graduation-cap': GraduationCap,
  newspaper: Newspaper,
  'id-card': IdCard,
  landmark: Landmark,
  house: House,
}
