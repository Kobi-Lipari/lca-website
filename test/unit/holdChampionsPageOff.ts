// State champions ships as a page of its own. A file that imports this first reads the site as it was before it, which is
// what it was written to hold; the page is read by test/unit/champions-own-page.test.tsx and test/a11y/champions-board.spec.ts.
import { FEATURES } from '@/lib/features'

Object.assign(FEATURES, { championsPage: false })
