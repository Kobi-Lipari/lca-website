#!/usr/bin/env node
// scripts/provision-users.mjs
//
// One-off bulk provisioning for LCA launch: creates Supabase Auth users
// (email pre-confirmed) and emits provision.sql with D1 upserts for the
// members table. Nothing is emailed; a member sets a password with "Forgot
// password" on the sign-in page.
//
//   node scripts/provision-users.mjs provision members.tsv            # dry run
//   node scripts/provision-users.mjs provision members.tsv --apply
//   npx wrangler d1 execute lca-db --remote --file=scripts/provision.sql
//
// Without --apply it is a dry run and writes nothing.
//
// Input: a UTF-8 TSV with a header row. Recognized columns (order-free):
//   email (required) · full_name (required) · role (member|club_rep|lca_admin,
//   default member — board members stay 'member' for later promotion) ·
//   club_id (D1 club id, NOT a club name; optional) · uscf_id (optional) ·
//   membership_status (default active) · membership_expiry (YYYY-MM-DD,
//   default 1 year from today) · membership_type (optional, e.g. adult/
//   scholastic/family/senior)
//
// Env vars required:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

// ── CLI parsing ───────────────────────────────────────────────────────────────

const [, , command, tsvPath, ...rest] = process.argv
const DRY_RUN = !rest.includes('--apply')
const SQL_OUT = (() => {
  const arg = rest.find((a) => a.startsWith('--sql-out='))
  return arg ? arg.split('=')[1] : 'scripts/provision.sql'
})()

if (command !== 'provision' || !tsvPath) {
  console.error('Usage: node scripts/provision-users.mjs provision <members.tsv> [--apply]')
  process.exit(1)
}

// ── TSV parsing + validation ──────────────────────────────────────────────────

const VALID_ROLES = new Set(['member', 'club_rep', 'lca_admin', 'tournament_director'])
const VALID_STATUSES = new Set(['active', 'expired', 'pending'])

function oneYearFromNow() {
  const d = new Date()
  d.setFullYear(d.getFullYear() + 1)
  return d.toISOString().slice(0, 10)
}

function parseTsv(path) {
  const raw = readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim()
  const lines = raw.split('\n').filter((l) => l.trim().length > 0)
  if (lines.length < 2) throw new Error('TSV needs a header row and at least one data row')

  const headers = lines[0].split('\t').map((h) => h.trim().toLowerCase())
  const need = ['email', 'full_name']
  for (const col of need) {
    if (!headers.includes(col)) throw new Error(`TSV missing required column: ${col}`)
  }

  const rows = []
  const errors = []
  const seenEmails = new Set()

  lines.slice(1).forEach((line, i) => {
    const cells = line.split('\t')
    const get = (name) => {
      const idx = headers.indexOf(name)
      return idx === -1 ? '' : (cells[idx] ?? '').trim()
    }
    const lineNo = i + 2

    const email = get('email').toLowerCase()
    const full_name = get('full_name')
    const role = get('role') || 'member'
    const membership_status = get('membership_status') || 'active'

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push(`line ${lineNo}: bad email "${email}"`)
    if (seenEmails.has(email)) errors.push(`line ${lineNo}: duplicate email "${email}"`)
    seenEmails.add(email)
    if (!full_name) errors.push(`line ${lineNo}: missing full_name`)
    if (!VALID_ROLES.has(role)) errors.push(`line ${lineNo}: bad role "${role}"`)
    if (!VALID_STATUSES.has(membership_status)) errors.push(`line ${lineNo}: bad membership_status "${membership_status}"`)

    rows.push({
      email,
      full_name,
      role,
      club_id: get('club_id') || null,
      uscf_id: get('uscf_id') || null,
      membership_status,
      membership_expiry: get('membership_expiry') || oneYearFromNow(),
      membership_type: get('membership_type') || null,
    })
  })

  if (errors.length) {
    console.error(`\n✗ ${errors.length} validation error(s):`)
    errors.forEach((e) => console.error('  - ' + e))
    process.exit(1)
  }
  return rows
}

// ── Supabase admin helpers ────────────────────────────────────────────────────

function supabaseAdmin() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

/** Page through every auth user once and build an email → id map. */
async function fetchAllAuthUsers(supabase) {
  const map = new Map()
  let page = 1
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error('listUsers failed: ' + error.message)
    for (const u of data.users) {
      if (u.email) map.set(u.email.toLowerCase(), u.id)
    }
    if (data.users.length < 1000) break
    page++
  }
  return map
}

function sqlString(v) {
  if (v === null || v === undefined) return 'NULL'
  return `'${String(v).replace(/'/g, "''")}'`
}

// ── Provision ────────────────────────────────────────────────────────

async function provision(rows) {
  const supabase = supabaseAdmin()
  console.log('Fetching existing Supabase users…')
  const existing = await fetchAllAuthUsers(supabase)
  console.log(`  ${existing.size} auth users already exist`)

  const toCreate = rows.filter((r) => !existing.has(r.email))
  const alreadyThere = rows.length - toCreate.length
  console.log(`  ${alreadyThere} of ${rows.length} TSV rows already have auth accounts`)
  console.log(`  ${toCreate.length} to create`)

  if (DRY_RUN) {
    toCreate.slice(0, 10).forEach((r) => console.log(`  would create: ${r.email} (${r.full_name}, ${r.role})`))
    if (toCreate.length > 10) console.log(`  … and ${toCreate.length - 10} more`)
    console.log('\ndry run (no --apply): no users created, no SQL written.')
    return
  }

  let created = 0
  const failures = []
  for (const row of toCreate) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: row.email,
      email_confirm: true, // no confirmation email; they set a password with Forgot password
      user_metadata: { full_name: row.full_name, role: row.role, club_id: row.club_id },
    })
    if (error) {
      failures.push(`${row.email}: ${error.message}`)
      continue
    }
    existing.set(row.email, data.user.id)
    created++
    if (created % 25 === 0) console.log(`  created ${created}/${toCreate.length}…`)
  }
  console.log(`✓ created ${created} auth users${failures.length ? `, ${failures.length} FAILED` : ''}`)
  failures.forEach((f) => console.error('  ✗ ' + f))

  // Emit idempotent D1 upserts, keyed on the Supabase auth id (= members.id).
  const stmts = rows
    .filter((r) => existing.has(r.email))
    .map((r) => {
      const id = existing.get(r.email)
      return (
        `INSERT INTO members (id, email, full_name, uscf_id, role, club_id, membership_status, membership_expiry, membership_type)\n` +
        `VALUES (${sqlString(id)}, ${sqlString(r.email)}, ${sqlString(r.full_name)}, ${sqlString(r.uscf_id)}, ${sqlString(r.role)}, ${sqlString(r.club_id)}, ${sqlString(r.membership_status)}, ${sqlString(r.membership_expiry)}, ${sqlString(r.membership_type)})\n` +
        `ON CONFLICT(id) DO UPDATE SET\n` +
        `  full_name = excluded.full_name,\n` +
        `  uscf_id = COALESCE(excluded.uscf_id, members.uscf_id),\n` +
        `  role = excluded.role,\n` +
        `  club_id = COALESCE(excluded.club_id, members.club_id),\n` +
        `  membership_status = excluded.membership_status,\n` +
        `  membership_expiry = excluded.membership_expiry,\n` +
        `  membership_type = COALESCE(excluded.membership_type, members.membership_type);`
      )
    })

  writeFileSync(SQL_OUT, `-- generated by provision-users.mjs on ${new Date().toISOString()}\n-- ${stmts.length} member upserts\n\n` + stmts.join('\n\n') + '\n')
  console.log(`✓ wrote ${stmts.length} upserts to ${SQL_OUT}`)
  console.log(`\nNext: review the file, then apply it once:`)
  console.log(`  npx wrangler d1 execute lca-db --remote --file=${SQL_OUT}`)
}

// ── Main ──────────────────────────────────────────────────────────────────────

const rows = parseTsv(tsvPath)
console.log(`Parsed ${rows.length} valid rows from ${tsvPath}${DRY_RUN ? '  [DRY RUN]' : ''}\n`)

await provision(rows)
