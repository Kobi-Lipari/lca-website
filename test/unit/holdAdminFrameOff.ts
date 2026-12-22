// The admin workspace frame ships on. A file that imports this first reads admin pages as they were before it, which is
// what it was written to hold; the frame is read by test/a11y/admin-frame.spec.ts and test/unit/admin-frame.test.ts.
import { FEATURES } from '@/lib/features'

Object.assign(FEATURES, { adminFrame: false })
