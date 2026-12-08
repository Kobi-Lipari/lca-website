// src/components/layout/navIcons.ts
//
// The icon drawn for each icon name of the navigation model
// (src/lib/nav.ts): the tab bar's four (src/components/layout/BottomTabs.tsx)
// and the Menu sheet's six tiles (src/components/layout/MobileMenu.tsx),
// each from the site's icon set, lucide-react. A name with no icon here
// fails the type check. A file of its own, not a component's, since the
// lint rule for fast refresh wants a file that exports a component to
// export components alone.
import { GraduationCap, IdCard, Landmark, Menu as MenuIcon, Newspaper, Trophy, User, Users, type LucideIcon } from 'lucide-react'
import type { NavIcon } from '@/lib/nav'

export const NAV_ICONS: { readonly [I in NavIcon]: LucideIcon } = {
  trophy: Trophy,
  users: Users,
  user: User,
  menu: MenuIcon,
  'graduation-cap': GraduationCap,
  newspaper: Newspaper,
  'id-card': IdCard,
  landmark: Landmark,
}
