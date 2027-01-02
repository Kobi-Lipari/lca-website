// test/a11y/dashboard-rail.spec.ts
//
// My LCA with the rail on (decision 126, steps 3 to 6: dashboardRail, shipped on),
// on a computer's width (1280) and a tablet's (1024), in light and in dark, in
// both test builds, for a member with a child and a payment pending, a brand
// new member and a member with nothing waiting. Axe finds nothing at WCAG 2.2
// AA; there is one h1, a navigation named "My LCA sections" with the open item
// marked current, the counts are spoken in the items' names, there is one gold
// button on the page, every link and button in the rail and the content is 44
// pixels tall, the skip link comes first, choosing an item moves the focus to
// its heading and puts it in the address, and the page never scrolls sideways.
// Step 5 adds the role items (My club, Clubs in your region, Review queue, Board inbox, Events you
// direct, Waiting for an admin and Email) for the people who hold the roles, light and dark, and the old role addresses.
// Step 4 adds the Account items (Profile, Security, Support) at 1280 and 768,
// light and dark, the old addresses ?tab=profile, #security and ?tab=support
// opening them, and the tabs page still drawn for ?view=classic. Step 6 adds the
// phone at 390 and 360 pixels, light and dark, with axe: one bar at the window's foot, the section bar, whose last tab
// is Menu with the site's chrome on (a11y-on), opening the Menu sheet with the role groups and Account first, and More
// with the chrome off (a11y-off), where the site has no tab bar and no such sheet.
//
// dashboardRail ships on, so the switches file the build serves is checked
// to hold it on exactly once. The
// people are those of test/unit/fixtures/railPersonas.ts (made up), answered
// in the browser at the day those fixtures are set on (the page's clock is
// fixed there); nothing reaches a database and no payment call is made.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona, type NavPersona } from '../unit/fixtures/navPersonas'
import { NOW, railCase, type RailPersonaKey } from '../unit/fixtures/railPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const KEYS: RailPersonaKey[] = ['parent-pending', 'new-member', 'member']

/** Checks that the build's switches file holds dashboardRail on, once, and serves it unchanged. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/dashboardRail:!0/g) ?? []
    if (found.length !== 1) throw new Error(`expected dashboardRail:!0 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text })
  })
}

/** The person of a fixture case, with its member and its entries as the case gives them. */
function personFor(key: RailPersonaKey): NavPersona {
  const c = railCase(key)
  const base = navPersona(key === 'parent-pending' ? 'parent' : 'active-member', NOW)
  const answers = base.answers!
  const member = { ...answers.me.member, ...c.facts.member! }
  return { ...base, answers: { ...answers, synced: { member }, me: { ...answers.me, member, registrations: [...(c.facts.registrations ?? [])] } } } as NavPersona
}

async function open(page: Page, baseURL: string, key: RailPersonaKey, address = '/dashboard') {
  return openAs(page, baseURL, personFor(key), key === 'member', address)
}

async function openAs(page: Page, baseURL: string, person: NavPersona, noTickets: boolean, address = '/dashboard') {
  await switchOn(page)
  await page.clock.setFixedTime(NOW)
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ children: person.answers?.me.children ?? [] }),
  }))
  // Support's tickets: made up, one answered and one resolved, so the list and its count are drawn.
  await page.route((url) => url.pathname === '/api/support', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ tickets: noTickets ? [] : [
      { id: 'fx-tk-1', subject: 'Question about my entry', status: 'answered', last_message: 'Thanks, it is fixed.', message_count: 2, updated_at: '2026-12-07 15:00:00' },
      { id: 'fx-tk-2', subject: 'Receipt for my membership', status: 'resolved', last_message: 'Sent.', message_count: 3, updated_at: '2026-11-20 12:00:00' },
    ] }),
  }))
  const visit = await signInAs(page, person, baseURL)
  await page.goto(address)
  await waitForMemberAnswers(visit)
  return visit
}

/** With the site's chrome on (the a11y-on build) the phone bar's last tab is Menu; with it off, More. */
const chromeBuild = () => test.info().project.name === 'a11y-on'
const lastTab = () => (chromeBuild() ? 'Menu' : 'More')
/** The part of the open sheet that holds My LCA's own groups: all of it where the sheet is My LCA's own. */
const ownPart = (page: Page) => page.getByRole('dialog').locator(chromeBuild() ? '[data-slot="menu-sheet-page"]' : ':scope')
/** The group names of the open sheet. */
const groupNames = (page: Page) => page.getByRole('dialog').locator(chromeBuild() ? '[data-slot="menu-sheet-page"] h3' : 'p[id^="rail-sheet-"]')

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 1024]) {
    test.describe(`the rail at ${width} pixels, ${scheme}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
      })

      for (const key of KEYS) {
        test(`${key}: clean under axe, named landmarks, at most one gold button, 44 pixel targets, no sideways scroll`, async ({ page, baseURL }) => {
          const visit = await open(page, baseURL!, key)
          const nav = page.getByRole('navigation', { name: 'My LCA sections' })
          await expect(nav).toBeVisible({ timeout: 15_000 })
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
          await expect(page.getByRole('heading', { level: 1 })).toHaveText('My LCA')
          await expect(page.getByRole('heading', { level: 2, name: 'Home' })).toBeVisible()
          await expect(nav.getByRole('link', { name: /^Home/ })).toHaveAttribute('aria-current', 'page')
          // With an entry coming up: To do, then Coming up. With none: the membership card for whoever has one, then the next LCA tournaments.
          const unentered = key === 'member' || key === 'new-member'
          await expect(page.getByRole('heading', { level: 3, name: 'To do' })).toHaveCount(key === 'member' ? 0 : 1)
          await expect(page.getByRole('heading', { level: 3, name: unentered ? 'Next LCA tournaments' : 'Coming up' })).toBeVisible()
          await expect(page.getByRole('region', { name: 'Your membership card' })).toHaveCount(key === 'member' ? 1 : 0)
          if (key === 'parent-pending') {
            await expect(nav.getByRole('link', { name: 'Registrations, 2 with payment pending' })).toBeVisible()
            await expect(page.getByRole('button', { name: /^Pay now, / }).first()).toBeEnabled()
          }
          if (key === 'new-member') await expect(page.locator('#my-lca-content').getByRole('link', { name: 'Join LCA' })).toBeVisible()
          if (key === 'member') await expect(page.getByText(/Nothing is waiting on you/)).toBeVisible()
          // The one gold button is what waits, to pay or to join; with nothing waiting there is none (docs/style/buttons.md).
          expect(await page.locator('#my-lca-content a.bg-lca-gold, #my-lca-content button.bg-lca-gold').count()).toBe(key === 'member' ? 0 : 1)
          // The rail's width is 232 pixels, with the content beside it.
          const rail = await nav.boundingBox()
          const content = await page.locator('#my-lca-content').boundingBox()
          expect(Math.round(rail!.width)).toBe(232)
          expect(content!.x).toBeGreaterThan(rail!.x + rail!.width)
          // 44 pixel targets, in the rail and in the content.
          const small = await page.locator('nav[aria-label="My LCA sections"] a, #my-lca-content a:not(p a), #my-lca-content button').evaluateAll((els) =>
            els.filter((el) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().height < 43.5).map((el) => `${el.textContent?.trim()} ${el.getBoundingClientRect().height}`))
          expect(small).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
          expect(await axeFaults(page)).toEqual([])
          expect(visit.signInCalls).toEqual([])
          // No payment call is made by drawing the page.
          expect(visit.apiErrors.filter((e) => /\/pay\b/.test(e))).toEqual([])
        })
      }
    })
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 768]) {
    test.describe(`the Account items at ${width} pixels, ${scheme}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
      })

      for (const key of ['parent-pending', 'member'] as RailPersonaKey[]) {
        for (const [item, address, extra] of [
          ['Profile', '/dashboard?tab=profile', 'Edit'],
          ['Security', '/dashboard?tab=security', 'Change password'],
          ['Support', '/dashboard?tab=support', null],
        ] as const) {
          test(`${key}: ${item} is clean under axe, one h1, its name an h2, 44 pixel targets, no sideways scroll`, async ({ page, baseURL }) => {
            const visit = await open(page, baseURL!, key, address)
            const nav = page.getByRole('navigation', { name: 'My LCA sections' })
            await expect(nav).toBeVisible({ timeout: 15_000 })
            await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
            await expect(page.getByRole('heading', { level: 2, name: item })).toBeVisible()
            await expect(nav.getByRole('link', { name: new RegExp(`^${item}`) })).toHaveAttribute('aria-current', 'page')
            await expect(nav.getByRole('link', { name: /^Home/ })).not.toHaveAttribute('aria-current', 'page')
            // The group is named Account and holds the four items: these three and Payments (memberPayments).
            await expect(nav.getByText('Account', { exact: true })).toBeVisible()
            await expect(nav.locator('ul[aria-labelledby="rail-group-account"] a')).toHaveCount(4)
            if (item === 'Profile') await expect(page.getByRole('heading', { level: 3, name: 'Profile' })).toBeVisible()
            if (item === 'Security') {
              await expect(page.getByRole('heading', { level: 3, name: 'Security' })).toBeVisible()
              await expect(page.getByRole('link', { name: 'Manage two-factor' })).toHaveAttribute('href', '/account/security')
            }
            if (item === 'Support') {
              await expect(page.getByRole('heading', { level: 3, name: 'My Support Tickets' })).toBeVisible()
              await expect(page.getByRole('link', { name: /New ticket/ })).toHaveAttribute('href', '/support?new=1')
            }
            const small = await page.locator('nav[aria-label="My LCA sections"] a, #my-lca-content a:not(p a), #my-lca-content button').evaluateAll((els) =>
              els.filter((el) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().height < 43.5).map((el) => `${el.textContent?.trim()} ${el.getBoundingClientRect().height}`))
            expect(small).toEqual([])
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
            expect(await axeFaults(page)).toEqual([])
            // The form each card opens is clean too.
            if (extra) {
              await page.getByRole('button', { name: extra }).click()
              if (item === 'Security') await expect(page.getByLabel('Current Password')).toBeVisible()
              else await expect(page.getByRole('button', { name: /Save/ })).toBeVisible()
              expect(await axeFaults(page)).toEqual([])
              expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
            }
            // Drawing the page and opening a form makes no sign in call.
            expect(visit.signInCalls).toEqual([])
          })
        }
      }
    })
  }
}

test.describe('the rail, keys and focus', () => {
  test.use({ reducedMotion: 'reduce' })
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  test('the skip link is first, choosing an item moves the focus to its heading and the address, Back returns', async ({ page, baseURL }) => {
    await open(page, baseURL!, 'parent-pending')
    await expect(page.getByRole('navigation', { name: 'My LCA sections' })).toBeVisible({ timeout: 15_000 })
    // It is the first stop of the page's own content: ahead of the rail and everything in it .
    const skip = page.getByRole('link', { name: 'Skip to My LCA content' })
    expect(await skip.evaluate((el) => {
      const first = document.querySelector('nav[aria-label="My LCA sections"] a, #my-lca-content a, #my-lca-content button')!
      return !!(el.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)
    })).toBe(true)
    await skip.focus()
    await expect(skip).toBeFocused()
    expect(await skip.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none')
    await page.keyboard.press('Enter')
    await expect(page.locator('#my-lca-content')).toBeFocused()

    await page.getByRole('link', { name: /^Registrations/ }).click()
    await expect(page).toHaveURL(/\/dashboard\?tab=registrations$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Registrations' })).toBeFocused()
    await expect(page.getByRole('link', { name: /^Registrations/ })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 3, name: 'Upcoming' })).toBeVisible()

    await page.getByRole('link', { name: 'Family' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Family' })).toBeFocused()
    await expect(page.getByRole('group', { name: 'Your children' }).getByRole('button')).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'Open Robin’s page' })).toHaveAttribute('href', '/family/fx-m-child-1')

    await page.goBack()
    await expect(page.getByRole('heading', { level: 2, name: 'Registrations' })).toBeVisible()
  })

  test('an old address still lands: #registrations, ?tab=membership, ?tab=profile, #security and ?tab=support open their items, ?view=classic draws the tabs page', async ({ page, baseURL }) => {
    await open(page, baseURL!, 'member', '/dashboard#registrations')
    await expect(page.getByRole('heading', { level: 2, name: 'Registrations' })).toBeVisible({ timeout: 15_000 })
    await page.goto('/dashboard?tab=membership')
    await expect(page.getByRole('heading', { level: 2, name: 'Membership' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 3, name: 'US Chess membership' })).toBeVisible()
    for (const [address, name] of [['/dashboard?tab=profile', 'Profile'], ['/dashboard#security', 'Security'], ['/dashboard?tab=support', 'Support']] as const) {
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('navigation', { name: 'My LCA sections' }).getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('tablist', { name: 'My LCA' })).toHaveCount(0)
    }
    await page.goto('/dashboard?view=classic&tab=profile')
    await expect(page.getByRole('tablist', { name: 'My LCA' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('navigation', { name: 'My LCA sections' })).toHaveCount(0)
    // The temporary "More of My LCA" item is gone.
    await page.goto('/dashboard')
    await expect(page.getByRole('navigation', { name: 'My LCA sections' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('link', { name: 'More of My LCA' })).toHaveCount(0)
  })

})

// Step 5: the role groups, drawn from the page's own role cards, for the people who hold the roles (made up).
const ROLE_ITEMS = [
  ['club-rep', 'My club', '/dashboard?tab=club', 'My club'],
  ['regional-rep', 'Clubs in your region', '/dashboard#region-clubs', 'Region'],
  ['regional-rep', 'Review queue', '/dashboard?tab=region', 'Region'],
  ['officer', 'Board inbox', '/dashboard?tab=board', 'Board'],
  ['director', 'Events you direct', '/dashboard?tab=tournaments', 'Tournaments'],
  ['admin', 'Waiting for an admin', '/dashboard?tab=admin', 'Admin'],
  ['admin', 'Email', '/dashboard#newsletter-card-heading', 'Admin'],
] as const

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the role items at 1280 pixels, ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 })
    })

    for (const [key, item, address, group] of ROLE_ITEMS) {
      test(`${key}: ${item} is clean under axe, one h1, its name an h2, in the ${group} group, 44 pixel targets, no sideways scroll`, async ({ page, baseURL }) => {
        const visit = await openAs(page, baseURL!, navPersona(key, NOW), true, address)
        const nav = page.getByRole('navigation', { name: 'My LCA sections' })
        await expect(nav).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        await expect(page.getByRole('heading', { level: 2, name: item })).toBeVisible()
        await expect(nav.getByRole('link', { name: new RegExp(`^${item}`) })).toHaveAttribute('aria-current', 'page')
        await expect(nav.locator('p[id^="rail-group-"]', { hasText: new RegExp(`^${group}$`) })).toBeVisible()
        await expect(nav.getByRole('link', { name: 'More of My LCA' })).toHaveCount(0)
        await expect(page.getByRole('tablist', { name: 'My LCA' })).toHaveCount(0)
        const small = await page.locator('nav[aria-label="My LCA sections"] a, #my-lca-content a:not(p a), #my-lca-content button').evaluateAll((els) =>
          els.filter((el) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().height < 43.5).map((el) => `${el.textContent?.trim()} ${el.getBoundingClientRect().height}`))
        expect(small).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(await axeFaults(page)).toEqual([])
        expect(visit.signInCalls).toEqual([])
      })
    }
  })
}

test.describe('the role items, old addresses', () => {
  test.use({ colorScheme: 'light', reducedMotion: 'reduce' })
  test('?tab=roles and the role anchors open their items; a person with no role has none', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openAs(page, baseURL!, navPersona('club-rep', NOW), true, '/dashboard?tab=roles')
    await expect(page.getByRole('heading', { level: 2, name: 'My club' })).toBeVisible({ timeout: 15_000 })
    for (const [address, name] of [['/dashboard#role-club', 'My club'], ['/dashboard?tab=club', 'My club']] as const) {
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible({ timeout: 15_000 })
    }
    await page.goto('/dashboard?view=classic&tab=roles')
    await expect(page.getByRole('tablist', { name: 'My LCA' })).toBeVisible({ timeout: 15_000 })
  })

  test('a member with no role sees no role group, and a role address opens Home', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openAs(page, baseURL!, personFor('member'), true, '/dashboard?tab=roles')
    const nav = page.getByRole('navigation', { name: 'My LCA sections' })
    await expect(nav).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 2, name: 'Home' })).toBeVisible()
    for (const group of ['Admin', 'Board', 'Region', 'Tournaments', 'My club', 'Mail']) await expect(nav.getByText(group, { exact: true })).toHaveCount(0)
  })
})

test.describe('Pay now on the rail starts the existing payment call from the entry', () => {
  test.use({ reducedMotion: 'reduce' })
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  /** The pay call answered in the browser with a made-up https page answered in the browser: nothing is written, nothing outside is asked. */
  async function mockPay(page: Page, baseURL: string, mode: 'ok' | 'fail' | 'hold') {
    const own = new URL(baseURL).origin
    const asked: string[] = []
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => { release = resolve })
    const isPay = (url: URL) => url.origin === own && /^\/api\/registrations\/[^/]+\/pay$/.test(url.pathname)
    // The payment address must be https, so the made-up page has its own https address; the route answers it and nothing leaves the browser.
    const payPage = 'https://pay.fixture.test'
    const isPage = (url: URL) => url.origin === payPage && url.pathname === '/fx-payment-page'
    await page.route(isPay, async (route) => {
      asked.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
      if (mode === 'hold') await held
      if (mode === 'fail') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Payment is not available right now.' }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ paymentUrl: `${payPage}/fx-payment-page?session=fx-rail` }) })
    })
    await page.route(isPage,
      (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Payment</title><h1>A made-up payment page</h1></html>' }))
    // Removes exactly the two routes above (the same predicate references), and no other route of the page.
    const stop = async () => {
      await page.unroute(isPay)
      await page.unroute(isPage)
    }
    return { asked, release, stop }
  }

  test('Home: one press asks once, the buttons are off while it is out, and this tab goes to the payment page', async ({ page, baseURL }) => {
    const pay = await mockPay(page, baseURL!, 'hold')
    await open(page, baseURL!, 'parent-pending')
    const buttons = page.locator('#my-lca-content').getByRole('button', { name: /Pay now( for \w+)?, / })
    await expect(buttons.first()).toBeEnabled({ timeout: 15_000 })
    await buttons.first().dblclick()
    await expect(buttons.first()).toBeDisabled()
    await expect(buttons.nth(1)).toBeDisabled()
    await expect(page.getByRole('status').filter({ hasText: 'Opening the payment page' })).toBeVisible()
    // The request is made after the click, so wait for it rather than read it straight away.
    await expect.poll(() => pay.asked).toEqual([expect.stringMatching(/^POST \/api\/registrations\/.+\/pay$/)])
    pay.release()
    await expect(page.getByRole('heading', { name: 'A made-up payment page' })).toBeVisible()
    expect(pay.asked).toHaveLength(1)
  })

  test('Registrations: a failure shows one alert with Try again, and Try again goes on to the payment page', async ({ page, baseURL }) => {
    await open(page, baseURL!, 'parent-pending', '/dashboard?tab=registrations')
    await expect(page.getByRole('heading', { level: 2, name: 'Registrations' })).toBeVisible({ timeout: 15_000 })
    const failing = await mockPay(page, baseURL!, 'fail')
    const buttons = page.locator('#my-lca-content').getByRole('button', { name: /^Pay now( for \w+)?, / })
    await buttons.first().click()
    const alert = page.getByRole('alert')
    await expect(alert).toHaveCount(1)
    await expect(alert).toContainText('Payment is not available right now.')
    await expect(alert).toBeFocused()
    await expect(buttons.first()).toBeEnabled()
    await expect.poll(() => failing.asked.length).toBe(1)
    await failing.stop()
    await mockPay(page, baseURL!, 'ok')
    await alert.getByRole('button', { name: /^Try again, / }).click()
    await expect(page.getByRole('heading', { name: 'A made-up payment page' })).toBeVisible()
  })
})
// Step 6: the phone layout. Under 768 pixels the Me group is a bar of tabs and the other groups are in a More sheet; the
// bar stands in the site's dock above its own tab bar, so the two bars never cover each other or the page.
for (const scheme of ['light', 'dark'] as const) {
  for (const width of [390, 360]) {
    test.describe(`the rail on a phone at ${width} pixels, ${scheme}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
      })

      for (const key of KEYS) {
        test(`${key}: axe finds nothing, one h1, the four tabs and the last at 44 pixels, one bar, no sideways scroll`, async ({ page, baseURL }) => {
          await open(page, baseURL!, key)
          const bar = page.getByRole('navigation', { name: 'My LCA sections' })
          await expect(bar).toBeVisible({ timeout: 15_000 })
          await expect(page.getByRole('tablist', { name: 'My LCA' })).toHaveCount(0)
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
          await expect(bar.getByRole('link', { name: /^Home/ })).toHaveAttribute('aria-current', 'page')
          await expect(bar.getByRole('link')).toHaveCount(4)
          await expect(bar.getByRole('button', { name: lastTab() })).toBeVisible()
          await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
          for (const el of await bar.locator('a, button').all()) {
            const box = (await el.boundingBox())!
            expect(box.width).toBeGreaterThanOrEqual(44)
            expect(box.height).toBeGreaterThanOrEqual(44)
          }
          expect(await axeFaults(page)).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        })
      }

      test('one bar: at the window\'s foot in the dock where the chrome is on, in the flow where it is off, and it covers nothing: the last line scrolls clear', async ({ page, baseURL }) => {
        await open(page, baseURL!, 'parent-pending')
        const bar = page.getByRole('navigation', { name: 'My LCA sections' })
        await expect(bar).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const a = (await bar.boundingBox())!
        if (chromeBuild()) {
          expect(Math.abs(a.y + a.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1)
          expect(await bar.evaluate((el) => !!el.closest('[data-slot="bottom-dock"]'))).toBe(true)
        } else {
          // No dock: the bar is the page's last block, in the flow, inside the window once scrolled to the end.
          expect(a.y + a.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1)
          expect(await bar.evaluate((el) => getComputedStyle(el.parentElement!).position)).not.toBe('fixed')
        }
        const last = await page.evaluate(() => {
          const els = Array.from(document.querySelectorAll('#my-lca-content *')).filter((e) => (e as HTMLElement).offsetHeight > 0)
          return els[els.length - 1].getBoundingClientRect().bottom
        })
        expect(last).toBeLessThanOrEqual(a.y + 1)
      })

      test('the last tab opens a sheet with Account; choosing Profile closes it, opens Profile and moves the focus to its heading; axe finds nothing in the sheet', async ({ page, baseURL }) => {
        await open(page, baseURL!, 'member')
        const bar = page.getByRole('navigation', { name: 'My LCA sections' })
        await expect(bar).toBeVisible({ timeout: 15_000 })
        await bar.getByRole('button', { name: lastTab() }).click()
        const sheet = page.getByRole('dialog')
        await expect(sheet).toBeVisible()
        await expect(groupNames(page).filter({ hasText: /^Account$/ })).toBeVisible()
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
        for (const el of await sheet.locator('a, button').all()) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        expect(await axeFaults(page)).toEqual([])
        await ownPart(page).getByRole('link', { name: 'Profile' }).click()
        await expect(page).toHaveURL(/\/dashboard\?tab=profile$/)
        await expect(sheet).toHaveCount(0)
        await expect(page.getByRole('heading', { level: 2, name: 'Profile' })).toBeFocused()
        await expect(bar.getByRole('button', { name: lastTab() })).toHaveAttribute('aria-current', 'page')
      })

      test('old addresses open their items and ?view=classic draws the tabs page', async ({ page, baseURL }) => {
        await open(page, baseURL!, 'member', '/dashboard?tab=membership')
        await expect(page.getByRole('heading', { level: 2, name: 'Membership' })).toBeVisible({ timeout: 15_000 })
        await page.goto('/dashboard#security')
        await expect(page.getByRole('heading', { level: 2, name: 'Security' })).toBeVisible({ timeout: 15_000 })
        await page.goto('/dashboard?view=classic')
        await expect(page.getByRole('tablist', { name: 'My LCA' })).toBeVisible({ timeout: 15_000 })
      })
    })
  }
}

// Steps 5 and 6 together: on a phone the role items are in the last tab's sheet, after the Me tabs, with Account below them.
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the role items from the last tab's sheet at 390 pixels, ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 800 })
    })

    for (const [key, item, , group] of ROLE_ITEMS) {
      test(`${key}: ${item} is in the ${group} group of the sheet with Account, opens its page, one h1, its name an h2 with the focus, clean under axe`, async ({ page, baseURL }) => {
        const visit = await openAs(page, baseURL!, navPersona(key, NOW), true, '/dashboard')
        const bar = page.getByRole('navigation', { name: 'My LCA sections' })
        await expect(bar).toBeVisible({ timeout: 15_000 })
        await expect(bar.getByRole('link', { name: new RegExp(`^${item}`) })).toHaveCount(0)
        await bar.getByRole('button', { name: lastTab() }).click()
        const sheet = page.getByRole('dialog')
        await expect(sheet).toBeVisible()
        await expect(groupNames(page).filter({ hasText: new RegExp(`^${group}$`) })).toBeVisible()
        for (const account of ['Profile', 'Security', 'Support']) await expect(ownPart(page).getByRole('link', { name: new RegExp(`^${account}`) })).toBeVisible()
        await expect(sheet.getByRole('link', { name: 'More of My LCA' })).toHaveCount(0)
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
        for (const el of await sheet.locator('a, button').all()) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        expect(await axeFaults(page)).toEqual([])
        await ownPart(page).getByRole('link', { name: new RegExp(`^${item}`) }).click()
        await expect(sheet).toHaveCount(0)
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        await expect(page.getByRole('heading', { level: 2, name: item })).toBeFocused()
        await expect(bar.getByRole('button', { name: lastTab() })).toHaveAttribute('aria-current', 'page')
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(await axeFaults(page)).toEqual([])
        expect(visit.signInCalls).toEqual([])
      })
    }
  })
}

// The one bar with the site's chrome on: nothing the site's tab bar led to is lost, at large text, in a short window and
// while a field is being typed in.
test.describe('the one bar on a phone, with the site chrome on', () => {
  test.use({ reducedMotion: 'reduce' })
  test.beforeEach(async ({ page }) => {
    test.skip(!chromeBuild(), 'the site has its tab bar and Menu sheet only with the chrome on')
    await page.setViewportSize({ width: 390, height: 844 })
  })

  const bar = (page: Page) => page.getByRole('navigation', { name: 'My LCA sections' })

  test('Menu shows My LCA\'s groups first, then the site Menu with Home, Search, Tournaments and Clubs; Escape gives the focus back; another page has the tab bar again', async ({ page, baseURL }) => {
    await open(page, baseURL!, 'member')
    await expect(bar(page)).toBeVisible({ timeout: 15_000 })
    const tab = bar(page).getByRole('button', { name: 'Menu' })
    await tab.click()
    const sheet = page.getByRole('dialog', { name: 'Menu' })
    await expect(sheet).toBeVisible()
    // The bar stays in view under the sheet; the open sheet hides it from assistive technology, so it is found by its slot.
    await expect(page.locator('[data-slot="rail-tabs"] [data-slot="menu-tab"]')).toBeInViewport()
    const own = (await sheet.locator('[data-slot="menu-sheet-page"]').boundingBox())!
    const band = (await sheet.locator('[data-slot="menu-sheet-band"]').boundingBox())!
    expect(own.y + own.height).toBeLessThanOrEqual(band.y + 1)
    const sections = sheet.locator('[data-slot="menu-sheet-sections"]')
    await expect(sections.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    await expect(sections.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search')
    await expect(sections.getByRole('button', { name: 'Tournaments' })).toBeVisible()
    await expect(sections.getByRole('button', { name: 'Clubs' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(tab).toBeFocused()
    await tab.click()
    await sheet.locator('[data-slot="menu-sheet-sections"]').getByRole('link', { name: 'Home' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(bar(page)).toHaveCount(0)
  })

  for (const width of [320, 360]) {
    test(`at ${width} pixels with the text at 24 pixels the bar wraps and neither it nor the sheet runs off the window`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 800 })
      await open(page, baseURL!, 'parent-pending')
      await expect(bar(page)).toBeVisible({ timeout: 15_000 })
      await page.evaluate(() => { document.documentElement.style.fontSize = '24px' })
      const inside = async (where: string) => expect(await page.locator(where).evaluateAll((els) => els.filter((el) => {
        const box = el.getBoundingClientRect()
        return box.width > 0 && (box.left < -0.5 || box.right > window.innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1)
      }).map((el) => el.textContent?.trim()))).toEqual([])
      await inside('[data-slot="rail-tabs"] a, [data-slot="rail-tabs"] button')
      for (const el of await bar(page).locator('a, button').all()) await expect(el).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await bar(page).getByRole('button', { name: 'Menu' }).click()
      await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
      await inside('[data-slot="menu-sheet-page"] a')
    })
  }

  test('in a short window the bar is in the flow with its Menu, and the app bar\'s Menu opens the same sheet', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 700, height: 420 })
    await open(page, baseURL!, 'member')
    await expect(bar(page)).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[data-slot="bottom-dock"]')).toHaveCount(0)
    const sheet = page.getByRole('dialog', { name: 'Menu' })
    for (const tab of [bar(page).getByRole('button', { name: 'Menu' }), page.locator('[data-slot="app-bar"] [data-slot="menu-button"]')]) {
      await tab.click()
      await expect(sheet.locator('[data-slot="menu-sheet-page"]').getByRole('link', { name: 'Profile' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect(tab).toBeFocused()
    }
  })

  test('while a field is being typed in the dock goes, and the app bar\'s Menu still has My LCA\'s groups', async ({ page, baseURL }) => {
    await open(page, baseURL!, 'member', '/dashboard?tab=security')
    await expect(bar(page)).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Change password' }).click()
    await page.getByLabel('Current Password').focus()
    await expect(page.locator('[data-slot="bottom-dock"]')).toHaveCount(0)
    await page.locator('[data-slot="app-bar"] [data-slot="menu-button"]').click()
    await expect(page.getByRole('dialog', { name: 'Menu' }).locator('[data-slot="menu-sheet-page"]').getByRole('link', { name: 'Profile' })).toBeVisible()
  })
})
