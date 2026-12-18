// src/areas/admin/components/adminHelpContext.ts
//
// Whether the page is drawn in the new admin's frame (adminHome). The admin page says so; a page drawn alone (the Mail
// archive, Sponsors, Site photos, Site settings) leaves it unset and PageHelp reads the switch.
import { createContext } from 'react'

export const AdminHelpContext = createContext<boolean | null>(null)
