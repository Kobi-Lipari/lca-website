import { HOME_LIGHTER, HOME_CURRENT } from '/home/user/lca-website/test/home-lighter/setup.ts'
import { buildVariant } from '/home/user/lca-website/test/a11y/global-setup.ts'
const which = process.argv[2]
buildVariant(which === 'current' ? HOME_CURRENT : HOME_LIGHTER)
