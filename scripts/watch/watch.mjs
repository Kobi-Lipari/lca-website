// The checks behind .github/workflows/site-watch.yml (docs/runbook.md, "Who finds out when something breaks").
//
//   node scripts/watch/watch.mjs site   reads the live site, GET only
//   node scripts/watch/watch.mjs jobs   reads what the scheduled jobs left in the live database, SELECT only
//
// A check that fails ends the run with an error, which is what makes GitHub send its email. The repository is public, so
// its logs are too: a line here holds job names, times and counts, never a row's words or anything about a person.
// No package is needed; Node's own fetch does the reading.
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const SITE = 'https://www.louisianachess.org'

const HOUR = 3_600_000

export const LIMITS = {
  /** The saved copy of the Facebook posts: how old it may be while Facebook is not answering. */
  facebookCopyHours: 24,
  /** How long the Facebook page may go without a post before someone should look. */
  newestPostDays: 30,
  /** The daily run checks ratings at 12:00 UTC; two days allows for one day when US Chess does not answer. */
  dailyRunHours: 50,
  /** The listing sync runs at 06:00 UTC each day. */
  listingSyncHours: 36,
  /** How long the mail archive may go without keeping a message. */
  quietMailDays: 7,
  /** Emails that did not go, in one day. */
  notSent: 3,
  /** Messages the mail archive could pass on to no one, in one day. */
  notForwarded: 3,
  /** A run still open after this long did not finish. */
  runningHours: 1,
}

/** The same list as EXPECTED_INTERVAL_DAYS in functions/utils/admin/automations.ts; a test holds them equal. */
export const EXPECTED_DAYS = { club_monthly_check: 35 }

const ok = (name, text) => ({ level: 'ok', name, text })
const note = (name, text) => ({ level: 'note', name, text })
const fail = (name, text) => ({ level: 'fail', name, text })

/** A time as the database or the API writes it, as milliseconds; NaN when it is none. One with no zone is UTC. */
export function timeOf(value) {
  if (typeof value !== 'string' || !value) return Number.NaN
  const iso = value.replace(' ', 'T')
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}Z`)
}

const hoursSince = (ms, now) => Math.floor((now - ms) / HOUR)

// ── The live site ──────────────────────────────────────────────────────────────

/** GET with a time limit, tried three times when nothing answers or the server answers 5xx. */
async function read(path, { get, wait, base }) {
  let last
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await get(`${base}${path}`, {
        method: 'GET',
        headers: { 'User-Agent': 'lca-site-watch' },
        signal: AbortSignal.timeout(30_000),
      })
      const text = await res.text()
      last = { status: res.status, text }
      if (res.status < 500) return last
    } catch (err) {
      last = { status: 0, text: '', error: err instanceof Error ? err.name : 'error' }
    }
    if (attempt < 3) await wait(20_000)
  }
  return last
}

const answered = (r) => (r.status ? `answered ${r.status}` : `did not answer (${r.error})`)

function json(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** The Facebook posts' answer: is the copy current, and is there anything new on it. */
export function facebookChecks(answer, now) {
  const name = 'Facebook copy'
  const body = answer.status === 200 ? json(answer.text) : null
  const posts = body?.posts
  if (!Array.isArray(posts) || posts.length === 0) {
    return [fail(name, `/api/facebook-posts ${answered(answer)} with no posts. Check the Facebook page token.`)]
  }
  const out = []
  if (body.stale) {
    const saved = timeOf(body.cachedAt)
    const hours = hoursSince(saved, now)
    if (!Number.isFinite(saved)) out.push(fail(name, 'Facebook is not answering and the saved copy has no date.'))
    else if (hours >= LIMITS.facebookCopyHours) {
      out.push(fail(name, `The Facebook copy has not updated for ${hours} hours. Check the Facebook page token.`))
    } else out.push(note(name, `Facebook did not answer; the saved copy is ${hours} hours old.`))
  } else out.push(ok(name, 'Facebook answered.'))

  const newest = Math.max(...posts.map((p) => timeOf(p.createdAt)).filter(Number.isFinite))
  const days = Math.floor((now - newest) / (24 * HOUR))
  if (!Number.isFinite(newest)) out.push(fail('News freshness', 'No post has a date.'))
  else if (days >= LIMITS.newestPostDays) out.push(fail('News freshness', `The newest Facebook post is ${days} days old.`))
  else out.push(ok('News freshness', `The newest Facebook post is ${days} days old.`))
  return out
}

export async function siteChecks({ get = fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)), now = Date.now(), base = SITE } = {}) {
  const deps = { get, wait, base }
  const out = []

  const health = await read('/api/health', deps)
  out.push(health.status === 200 && json(health.text)?.status === 'ok'
    ? ok('Health', '/api/health is ok.')
    : fail('Health', `/api/health ${answered(health)}.`))

  const home = await read('/', deps)
  out.push(home.status === 200 && home.text.includes('id="root"')
    ? ok('Home page', 'The home page loads.')
    : fail('Home page', `The home page ${answered(home)}${home.status === 200 ? ' but is not the site' : ''}.`))

  // /api/news reads the database, which /api/health does not.
  const news = await read('/api/news', deps)
  out.push(news.status === 200 && Array.isArray(json(news.text)?.latest?.items)
    ? ok('News page', '/api/news answers.')
    : fail('News page', `/api/news ${answered(news)} without the news.`))

  return [...out, ...facebookChecks(await read('/api/facebook-posts', deps), now)]
}

// ── The scheduled jobs ─────────────────────────────────────────────────────────

export const QUERIES = {
  // The daily run's last phase records when it checked each rating (functions/utils/membership/ratingSnapshots.ts).
  daily: 'SELECT MAX(uscf_checked_at) AS newest FROM members',
  notSent: "SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'email_not_sent' AND created_at > datetime('now', '-1 day')",
  runs: `SELECT r.job, r.started_at, r.finished_at, r.outcome, r.seen_at FROM automation_runs r
         JOIN (SELECT MAX(id) AS id FROM automation_runs GROUP BY job) latest ON latest.id = r.id ORDER BY r.job`,
  listing: 'SELECT MAX(synced_at) AS newest FROM clearinghouse WHERE is_lca = 0',
  mail: `SELECT MAX(received_at) AS newest,
                COALESCE(SUM(forward_status = 'failed' AND received_at > datetime('now', '-1 day')), 0) AS failed
         FROM mail_archive`,
}

function agedCheck(name, newest, limitHours, now, what) {
  const at = timeOf(newest)
  if (!Number.isFinite(at)) return fail(name, `${what} has never been recorded.`)
  const hours = hoursSince(at, now)
  return hours >= limitHours ? fail(name, `${what} was last ${hours} hours ago.`) : ok(name, `${what} was ${hours} hours ago.`)
}

/** Each job's latest run, judged as the admin home judges it: a failure stays until it is marked seen. */
export function runChecks(rows, now) {
  const out = []
  for (const row of rows) {
    const name = `Job ${row.job}`
    const hours = hoursSince(timeOf(row.started_at), now)
    const days = EXPECTED_DAYS[row.job]
    if (days !== undefined && hours > days * 24) out.push(fail(name, `It has not run for ${Math.floor(hours / 24)} days.`))
    else if (!row.finished_at && hours < LIMITS.runningHours) out.push(ok(name, 'It is running now.'))
    else if (row.outcome !== 'ok' && !row.seen_at) {
      out.push(fail(name, `Its last run is recorded as ${row.outcome}. See Admin, then mark it seen.`))
    } else out.push(ok(name, 'No unread failure.'))
  }
  return out
}

/** `query(sql)` answers the rows. A query that cannot be run is a failed check of its own, and the others still run. */
export async function jobChecks({ query, now = Date.now() }) {
  const checks = [
    ['Daily emails', QUERIES.daily, (rows) => [agedCheck('Daily emails', rows[0]?.newest, LIMITS.dailyRunHours, now, 'The daily run')]],
    ['Emails not sent', QUERIES.notSent, (rows) => {
      const n = Number(rows[0]?.n ?? 0)
      const text = `${n} email(s) did not go in the last day.`
      return [n >= LIMITS.notSent ? fail('Emails not sent', `${text} See Admin, Activity.`) : ok('Emails not sent', text)]
    }],
    ['Run records', QUERIES.runs, (rows) => runChecks(rows, now)],
    ['Listing sync', QUERIES.listing, (rows) => [agedCheck('Listing sync', rows[0]?.newest, LIMITS.listingSyncHours, now, 'The listing sync')]],
    ['Mail archive', QUERIES.mail, (rows) => {
      const { newest = null, failed = 0 } = rows[0] ?? {}
      // Email Routing is pointed at the archive by hand, so an empty archive may only mean that has not been done.
      if (newest === null) return [note('Mail archive', 'No message has been kept yet, so this is not checked.')]
      const days = Math.floor((now - timeOf(newest)) / (24 * HOUR))
      const out = [days >= LIMITS.quietMailDays
        ? fail('Mail archive', `No message has been kept for ${days} days. Check the Email Routing rules.`)
        : ok('Mail archive', `The newest message kept is ${days} days old.`)]
      if (Number(failed) >= LIMITS.notForwarded) out.push(fail('Mail forwarding', `${failed} message(s) reached no one in the last day.`))
      return out
    }],
  ]

  const out = []
  for (const [name, sql, judge] of checks) {
    try {
      out.push(...judge(await query(sql)))
    } catch (err) {
      out.push(fail(name, `The database could not be read: ${err instanceof Error ? err.message : 'error'}.`))
    }
  }
  return out
}

/** Reads the live database through Cloudflare's API with the token the migration workflow already uses. */
export function d1Query({ account, token, database, get = fetch }) {
  return async (sql) => {
    if (!/^\s*SELECT\b/i.test(sql)) throw new Error('only SELECT is run here')
    const res = await get(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql }),
      signal: AbortSignal.timeout(30_000),
    })
    const body = await res.json().catch(() => null)
    const rows = body?.result?.[0]?.results
    // The API's own words are not repeated: the log is public.
    if (!res.ok || !body?.success || !Array.isArray(rows)) throw new Error(`Cloudflare answered ${res.status}`)
    return rows
  }
}

/** The live database's id, as the email Worker's settings name it. */
export function databaseId(toml = readFileSync('workers/daily-emails/wrangler.toml', 'utf8')) {
  const id = /database_name = "lca-db"\s*\ndatabase_id = "([0-9a-f-]+)"/.exec(toml)?.[1]
  if (!id) throw new Error('No lca-db database_id in workers/daily-emails/wrangler.toml')
  return id
}

// ── The run ────────────────────────────────────────────────────────────────────

/** Prints each result as GitHub reads it, and answers the run's exit code. */
export function report(results, { log = console.log, summary = process.env.GITHUB_STEP_SUMMARY } = {}) {
  const prefix = { ok: 'ok: ', note: '::warning::', fail: '::error::' }
  for (const r of results) log(`${prefix[r.level]}${r.name}: ${r.text}`)
  const failed = results.filter((r) => r.level === 'fail')
  if (summary && failed.length > 0) appendFileSync(summary, `${failed.map((r) => `- **${r.name}**: ${r.text}`).join('\n')}\n`)
  return failed.length > 0 ? 1 : 0
}

export async function run(mode, env = process.env) {
  if (mode === 'site') return report(await siteChecks())
  if (mode === 'jobs') {
    const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = env
    if (!token || !account) {
      return report([note('Scheduled jobs', 'Not checked: CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID is not set.')])
    }
    return report(await jobChecks({ query: d1Query({ account, token, database: databaseId() }) }))
  }
  console.error('Use: node scripts/watch/watch.mjs site|jobs')
  return 2
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv[2])
}
