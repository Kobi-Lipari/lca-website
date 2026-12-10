// src/pages/ScannerPage.tsx
//
// /scanner: the choice between today's scoresheet scanner and the new one
// (WS15), and nothing else. With scanner2 off it draws today's page,
// unchanged, from src/areas/scanner/legacy/TodayScanner.tsx; with it on, the
// new scanner for active LCA members from the scanner area. The page calls
// no fetch: each scanner's calls are in src/areas/scanner/api.ts.

import { NewScanner } from '@/areas/scanner/components/NewScanner'
import { TodayScanner } from '@/areas/scanner/legacy/TodayScanner'
import { FEATURES } from '@/lib/features'

export function ScannerPage() {
  return FEATURES.scanner2 ? <NewScanner /> : <TodayScanner />
}
