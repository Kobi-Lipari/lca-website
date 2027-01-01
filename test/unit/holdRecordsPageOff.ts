// The records ship as one Records page. A file that imports this first reads Minutes and Bylaws as they were before it, which
// is what it was written to hold; the page is read by test/unit/records-page.test.tsx and test/a11y/records.spec.ts.
import { FEATURES } from '@/lib/features'

Object.assign(FEATURES, { recordsPage: false })
