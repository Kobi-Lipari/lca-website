// Mock pages for the control room review. Every number, time and role here is made up.
// Nothing is saved or sent: a confirmed change only redraws this page.
const q = new URLSearchParams(location.search)
if (q.get('theme') === 'dark') document.documentElement.classList.add('dark')
const OBSERVER = q.get('view') === 'observer'

const ICON = {
  ok: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="m5 8.2 2 2 4-4.4"/></svg>',
  warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 2 1.5 13.5h13Z"/><path d="M8 6.5v3.2M8 11.6v.2"/></svg>',
  bad: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="m5.5 5.5 5 5m0-5-5 5"/></svg>',
  off: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4" y="3" width="3" height="10" rx="1"/><rect x="9" y="3" width="3" height="10" rx="1"/></svg>',
}
const tag = (tone, words) => `<span class="tag ${tone}">${ICON[tone]}${words}</span>`

const HEALTH = {
  core: [
    { id: 'site', name: 'Website', tone: 'ok', words: 'Working', note: 'Answered in 0.2 seconds. Checked 2 minutes ago.' },
    { id: 'db', name: 'Database', tone: 'ok', words: 'Working', note: 'Last saved copy: today, 3:00 AM.' },
    { id: 'jobs', name: 'Scheduled jobs', tone: 'warn', words: '1 missed', since: 'Missed since Mon, Dec 21 · 6:00 AM', note: 'Monthly club check emails did not run. 7 other jobs ran on time.',
      fix: ['Open Scheduled jobs and read the last run.', 'Press Run now on Monthly club check emails.', 'If it fails again, tell the webmaster.'] },
  ],
  links: [
    { id: 'fb', name: 'Facebook', tone: 'bad', words: 'Failing', since: 'Failing since Sat, Dec 19 · 6:10 AM', note: 'Facebook stopped accepting the saved sign-in. The home page is showing saved posts.',
      fix: ['Sign in to Facebook as a page admin.', 'Make a new page sign-in for the website.', 'The webmaster saves it in the host settings. It is never typed on this page.'] },
    { id: 'ig', name: 'Instagram', tone: 'ok', words: 'Working', note: 'Last new post read yesterday, 7:42 PM.' },
    { id: 'mail', name: 'Email sending', tone: 'ok', words: 'Working', note: '412 sent this week. 3 bounced (0.7%). 0 complaints.' },
    { id: 'arch', name: 'Mail archive', tone: 'ok', words: 'Working', note: 'Last letter filed today, 8:15 AM.' },
    { id: 'pay', name: 'Payments', tone: 'ok', words: 'Working', note: 'Last payment 2 hours ago. Last notice from the payment company 2 hours ago.' },
    { id: 'auth', name: 'Sign-in', tone: 'ok', words: 'Working', note: '38 people signed in today. 0 errors.' },
    { id: 'uschess', name: 'US Chess lookups', tone: 'warn', words: 'Slow', since: 'Slow since today · 9:40 AM', note: '4 of the last 20 lookups timed out. Saved ratings are shown meanwhile.',
      fix: ['Nothing to do yet. This usually clears by itself.', 'If it lasts past tomorrow, check the US Chess site and tell the webmaster.'] },
  ],
  limits: [
    { name: 'Database', used: '212 MB', of: '500 MB', pct: 42 },
    { name: 'Photos and files', used: '3.1 GB', of: '10 GB', pct: 31 },
    { name: 'Emails today', used: '412', of: '3,000', pct: 14 },
    { name: 'Page requests today', used: '84,200', of: '100,000', pct: 84, tone: 'warn' },
  ],
}

const PAUSES = [
  { id: 'p-email', name: 'Email', what: 'All newsletter and group email waits. Receipts and sign-in letters still go out.', on: true, who: 'Webmaster', when: 'Tue, Dec 22 · 4:15 PM', why: 'Checking the bounce list before the January letter.' },
  { id: 'p-signup', name: 'New sign-ups', what: 'Nobody can make a new account. People with an account can still sign in.', on: false, msg: 'Sign-ups are paused for a short while. Please try again later today.' },
  { id: 'p-pay', name: 'Payments', what: 'Membership, entry and donation checkouts close. Nothing already paid is touched.', on: false, msg: 'Online payment is paused for a short while. Nothing has been charged.' },
  { id: 'p-scan', name: 'Scoresheet scanning', what: 'The scanner stops taking new pictures. Saved games stay.', on: false, msg: 'The scanner is resting. Your saved games are safe.' },
  { id: 'p-forms', name: 'Public forms', what: 'Contact, Suggest a club and Website help stop taking messages.', on: false, msg: 'This form is closed for a short while. Please email the association.' },
]

const SWITCHES = [
  { group: 'Events', id: 's-live', name: 'Live tournament pages', on: true, who: 'President', when: 'Fri, Dec 18 · 7:02 PM', why: 'On for the Winter Open.' },
  { group: 'Events', id: 's-card', name: 'Event-day card', on: true, who: 'Webmaster', when: 'Mon, Dec 21 · 9:30 AM', why: 'Ready after the practice event.' },
  { group: 'Events', id: 's-results', name: 'Results button on Tournaments', on: false, who: null },
  { group: 'Privacy', id: 's-short', name: 'Children on rosters as first name and last initial', on: true, who: 'President', when: 'Wed, Dec 2 · 11:14 AM', why: 'Board vote in November.' },
  { group: 'News', id: 's-ig', name: 'Instagram posts in the news feed', on: true, who: 'Media manager', when: 'Thu, Dec 10 · 2:40 PM', why: 'Feed checked on the preview site.' },
  { group: 'News', id: 's-stale', name: 'Note when the Facebook feed is out of date', on: true, who: null },
  { group: 'Members', id: 's-import', name: 'Past member import', on: false, who: 'Webmaster', when: 'Tue, Dec 15 · 5:55 PM', why: 'Import finished. Off until next season.' },
]

const SCHEDULED = [
  { what: 'Turn on Results button on Tournaments', when: 'Mon, Jan 4 · 8:00 AM', who: 'President' },
  { what: 'Take down the site notice', when: 'Sun, Dec 27 · 11:59 PM', who: 'Webmaster' },
  { what: 'Turn email back on', when: 'Thu, Dec 24 · 9:00 AM', who: 'Webmaster' },
]

const JOBS = [
  { name: 'Monthly club check emails', tone: 'warn', words: 'Missed', note: 'Did not run since Mon, Dec 21 · 6:00 AM', act: 'Run now' },
  { name: 'Daily emails', tone: 'warn', words: 'Check', note: 'Ran today, 12:00 AM · 41 sent, 2 failed', act: 'Retry the 2' },
  { name: 'Gulf South event sync', tone: 'ok', words: 'OK', note: 'Ran today, 11:00 AM', act: 'Run now' },
  { name: 'Club report reminders', tone: 'ok', words: 'OK', note: 'Ran today, 6:00 AM · 3 sent', act: 'Run now' },
]

const ALERTS = {
  seats: ['Webmaster', 'President', 'Treasurer'],
  rows: [
    ['The site or database is down', [1, 1, 0]],
    ['A connection has failed for an hour', [1, 0, 0]],
    ['A scheduled job failed or was missed', [1, 0, 0]],
    ['A payment is stuck', [1, 0, 1]],
    ['Bounces pass 2% in a week', [1, 1, 0]],
    ['A use limit passes 80%', [1, 0, 1]],
    ['A control was changed', [1, 1, 0]],
  ],
}

const ADMINS = [
  { seat: 'Webmaster', role: 'Admin', two: true, last: 'Today, 9:12 AM' },
  { seat: 'President', role: 'Admin', two: true, last: 'Yesterday, 6:40 PM' },
  { seat: 'Treasurer', role: 'Admin', two: true, last: 'Fri, Dec 18' },
  { seat: 'Secretary', role: 'Admin', two: false, last: 'Wed, Nov 4' },
  { seat: 'Board member', role: 'Observer (looks only)', two: true, last: 'Mon, Dec 14' },
]

const WELL = {
  members: { joined: 14, lapsed: 6, soon: 9, total: 318, in: [2, 1, 3, 2, 4, 3, 2, 5, 3, 4, 6, 4], out: [1, 0, 2, 1, 1, 0, 2, 1, 3, 1, 1, 2] },
  events: [
    { name: 'New Year Open', date: 'Sat, Jan 9', n: 46, last: 39, cap: 80 },
    { name: 'Scholastic Regional', date: 'Sat, Jan 23', n: 71, last: 88, cap: 120 },
    { name: 'Winter Quads', date: 'Sun, Feb 7', n: 8, last: 22, cap: 40 },
  ],
  stuck: [
    { what: 'Entry fee, New Year Open', note: 'Started 3 hours ago, never finished', act: 'Open' },
    { what: 'Family membership', note: 'Paid yesterday, membership not yet marked', act: 'Open' },
  ],
  messages: { waiting: 5, old: 3, oldest: '9 days' },
  stale: [
    { what: '4 club listings', note: 'Not confirmed by their club in over 12 months' },
    { what: '2 events', note: 'The date has passed and no results are posted' },
    { what: '1 board seat', note: 'Term ended Nov 30 and the page still lists it' },
  ],
}

/* ---------- drawing ---------- */
const NAV = [['Home'], ['Needs attention', 6], ['Members'], ['Tournaments'], ['Clubs'], ['Content'], ['Email'], ['Site health', 0, 1]]
function frame() {
  const bar = document.createElement('div')
  bar.innerHTML = `<header class="bar"><b>LCA admin</b><span class="sp"></span><a class="hide" href="#">View the site</a><a href="#">Account</a></header>
    <label class="sidesel"><span class="sr">Admin section</span><select>${NAV.map((n) => `<option${n[2] ? ' selected' : ''}>${n[0]}</option>`).join('')}</select></label>`
  document.body.prepend(...bar.children)
  const shell = document.querySelector('.shell')
  const side = document.createElement('nav')
  side.className = 'side'
  side.setAttribute('aria-label', 'Admin')
  side.innerHTML = NAV.map((n) => `<a href="#"${n[2] ? ' aria-current="page"' : ''}>${n[0]}${n[1] ? `<span class="count">${n[1]}</span>` : ''}</a>`).join('')
  shell.prepend(side)
  if (OBSERVER) document.querySelectorAll('[data-viewonly]').forEach((el) => { el.hidden = false })
  const note = document.createElement('p')
  note.className = 'mocknote'
  note.textContent = 'Mock page for review. All data is made up. Nothing here is saved or sent.'
  document.querySelector('main').append(note)
}

function overall() {
  const all = [...HEALTH.core, ...HEALTH.links]
  const bad = all.filter((h) => h.tone === 'bad').length
  const warn = all.filter((h) => h.tone === 'warn').length
  const paused = PAUSES.filter((p) => p.on).length
  const tone = bad ? 'bad' : warn ? 'warn' : 'ok'
  const head = bad + warn === 0 ? 'All is well.' : `${bad + warn} ${bad + warn === 1 ? 'thing needs' : 'things need'} a look.`
  const rest = bad + warn === 0 ? 'Every check passed.' : 'Everything else is working.'
  return `<p class="line ${tone}" role="status">${ICON[tone]}<span>${head} <span class="rest">${rest}${paused ? ` ${paused} pause is on.` : ''}</span></span><span class="when">Checked 2 minutes ago</span></p>`
}

function healthRow(h) {
  const fix = h.fix ? `<details class="fix"${q.get('open') ? ' open' : ''}><summary>How to fix it</summary><ol>${h.fix.map((s) => `<li>${s}</li>`).join('')}</ol></details>` : ''
  return `<li><div><p class="name">${h.name}</p>${h.since ? `<p class="since ${h.tone === 'warn' ? 'warn' : ''}">${h.since}</p>` : ''}<p class="note">${h.note}</p></div>${tag(h.tone, h.words)}${fix}</li>`
}
const healthList = (items) => `<ul class="rows">${items.map(healthRow).join('')}</ul>`
const meter = (m) => `<div class="meter"><div class="top"><b>${m.name}</b><span class="muted">${m.used} of ${m.of}</span></div><div class="track" role="img" aria-label="${m.pct}% used"><div class="fill ${m.tone ?? ''}" style="width:${m.pct}%"></div></div></div>`
const meters = () => HEALTH.limits.map(meter).join('')

const dis = OBSERVER ? ' disabled' : ''
const whoLine = (c) => (c.who ? `<p class="who">${c.on && c.pause ? 'Paused' : 'Changed'} by ${c.who} · ${c.when} · <q>${c.why}</q></p>` : '<p class="who">Never changed. Runs as the site was built.</p>')
function sw(c, pause) {
  return `<span class="swwrap"><span data-words="${c.id}">${pause ? (c.on ? 'Paused' : 'Running') : c.on ? 'On' : 'Off'}</span><button type="button" class="sw ${pause ? 'pause' : ''}" role="switch" aria-checked="${c.on}" data-sw="${c.id}" aria-label="${pause ? 'Pause ' : ''}${c.name}"${dis}></button></span>`
}
function pauseRow(p) {
  return `<li data-row="${p.id}"><div><p class="name">${p.name}</p><p class="note">${p.what}</p></div>${sw(p, true)}<div class="wide" data-who="${p.id}">${p.on ? whoLine({ ...p, pause: true }) : ''}</div></li>`
}
const pauseList = () => `<ul class="rows">${PAUSES.map(pauseRow).join('')}</ul>`
function switchGroups() {
  const groups = [...new Set(SWITCHES.map((s) => s.group))]
  return groups.map((g) => `<div class="group"><p class="eyebrow">${g}</p><ul class="rows">${SWITCHES.filter((s) => s.group === g).map((s) => `<li data-row="${s.id}"><div><p class="name">${s.name}</p><div data-who="${s.id}">${whoLine(s)}</div></div>${sw(s)}</li>`).join('')}</ul></div>`).join('')
}
const scheduledList = () => `<ul class="rows">${SCHEDULED.map((s) => `<li><div><p class="name">${s.what}</p><p class="note">${s.when} · set by ${s.who}</p></div><button class="btn sm" type="button"${dis}>Cancel</button></li>`).join('')}</ul><p style="margin-top:12px"><button class="btn sm" type="button"${dis}>Schedule a change</button></p>`
const jobList = () => `<ul class="rows">${JOBS.map((j) => `<li><div><p class="name">${j.name}</p><p class="note">${j.note}</p></div><div class="acts">${tag(j.tone, j.words)}<button class="btn sm" type="button" data-job="${j.name}" data-act="${j.act}"${dis}>${j.act}</button></div></li>`).join('')}</ul>`
const bannerForm = () => `<p class="notice"><b>Showing now:</b> Online entry for the New Year Open closes Thursday at noon.</p>
  <label class="field">Words on the banner<textarea${dis}>Online entry for the New Year Open closes Thursday at noon.</textarea></label>
  <div class="row2"><label class="field">Starts<input value="Mon, Dec 21 · 8:00 AM"${dis}></label><label class="field">Ends<input value="Sun, Dec 27 · 11:59 PM"${dis}></label></div>
  <p style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" type="button"${dis}>Save the banner</button><button class="btn sm" type="button"${dis}>Take it down now</button></p>`
const alertTable = () => `<div class="scroll"><table class="tbl"><thead><tr><th>Alert</th>${ALERTS.seats.map((s) => `<th class="c">${s}</th>`).join('')}</tr></thead><tbody>${ALERTS.rows.map(([name, on]) => `<tr><td>${name}</td>${on.map((v, i) => `<td class="c"><input type="checkbox" aria-label="${name}, ${ALERTS.seats[i]}"${v ? ' checked' : ''}${dis}></td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small muted" style="margin-top:8px">Alerts go by email to the address on each person's account.</p>`
const adminTable = (slim) => `<div class="scroll"><table class="tbl"><thead><tr><th>Seat</th><th>Access</th><th>Second sign-in step</th>${slim ? "" : "<th>Last signed in</th>"}</tr></thead><tbody>${ADMINS.map((a) => `<tr><td>${a.seat}</td><td>${a.role}</td><td>${a.two ? tag('ok', 'On') : tag('warn', 'Not set up')}</td>${slim ? "" : `<td class="muted">${a.last}</td>`}</tr>`).join('')}</tbody></table></div><p class="small muted" style="margin-top:8px">A person without the second step can look but cannot change a control.</p>`

const memberTile = () => { const m = WELL.members; const max = Math.max(...m.in, ...m.out); return `<div class="card"><h2>Memberships</h2><p class="small muted">Last 30 days · ${m.total} active members</p><div class="grid3" style="margin-top:12px;gap:10px"><div><p class="eyebrow">Joined</p><p class="tile-n" style="font-size:26px;font-weight:700">${m.joined}</p></div><div><p class="eyebrow">Lapsed</p><p style="font-size:26px;font-weight:700">${m.lapsed}</p></div><div><p class="eyebrow">Lapse in 30 days</p><p style="font-size:26px;font-weight:700">${m.soon}</p></div></div><div class="bars" role="img" aria-label="Joined and lapsed by week for 12 weeks. Joining is ahead of lapsing in most weeks.">${m.in.map((v, i) => `<i style="height:${(v / max) * 100}%"></i><i class="out" style="height:${(m.out[i] / max) * 100}%;margin-right:4px"></i>`).join('')}</div><div class="legend"><span><i></i>Joined</span><span><i class="out"></i>Lapsed</span><span>12 weeks, oldest first</span></div></div>` }
const eventTile = () => `<div class="card"><h2>Event sign-ups</h2><p class="small muted">Beside the same day last year</p>${WELL.events.map((e) => { const d = e.n - e.last; return `<div class="meter"><div class="top"><b>${e.name}</b><span class="muted">${e.date}</span></div><div class="track" role="img" aria-label="${e.n} of ${e.cap} places"><div class="fill ${d < -10 ? 'warn' : ''}" style="width:${(e.n / e.cap) * 100}%"></div></div><p class="small ${d < -10 ? '' : 'muted'}" style="margin-top:4px">${e.n} entered · ${d >= 0 ? `${d} more than` : `${-d} fewer than`} last year</p></div>` }).join('')}</div>`
const stuckTile = () => `<div class="card"><h2>Stuck payments · ${WELL.stuck.length}</h2><ul class="rows">${WELL.stuck.map((s) => `<li><div><p class="name">${s.what}</p><p class="note">${s.note}</p></div><a class="btn sm" href="#" style="display:inline-flex;align-items:center;text-decoration:none">${s.act}</a></li>`).join('')}</ul></div>`
const messageTile = () => { const m = WELL.messages; return `<div class="card"><h2>Unanswered messages · ${m.waiting}</h2><ul class="rows"><li><div><p class="name">${m.old} have waited more than 3 days</p><p class="note">The oldest has waited ${m.oldest}.</p></div><a class="btn sm" href="#" style="display:inline-flex;align-items:center;text-decoration:none">Open tickets</a></li></ul></div>` }
const staleTile = () => `<div class="card"><h2>Stale listings</h2><ul class="rows">${WELL.stale.map((s) => `<li><div><p class="name">${s.what}</p><p class="note">${s.note}</p></div><a class="btn sm" href="#" style="display:inline-flex;align-items:center;text-decoration:none">See them</a></li>`).join('')}</ul></div>`
const logCard = () => `<div class="card"><h2>Latest control changes</h2><ul class="rows" id="log"><li><div><p class="name">Email paused</p><p class="note">Webmaster · Tue, Dec 22 · 4:15 PM</p></div></li><li><div><p class="name">Event-day card turned on</p><p class="note">Webmaster · Mon, Dec 21 · 9:30 AM</p></div></li></ul><p style="margin-top:8px"><a class="small" href="#">Open the activity log</a></p></div>`

/* ---------- the confirm step ---------- */
function confirmDialog() {
  const d = document.createElement('dialog')
  d.setAttribute('aria-labelledby', 'cf-h')
  d.innerHTML = `<form method="dialog" novalidate><h2 id="cf-h"></h2><p class="small muted" id="cf-what" style="margin-top:4px"></p>
    <ul class="steps"><li>It takes effect right away.</li><li>Your name, the time and your reason go in the activity log.</li><li>The people who get control alerts are told.</li></ul>
    <div id="cf-msg"></div>
    <label class="field">Why are you changing this?<textarea id="cf-why" maxlength="300"></textarea></label>
    <label class="field code">Code from your second sign-in step<input id="cf-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label>
    <p class="err" id="cf-err" hidden></p>
    <div class="acts"><button class="btn" type="button" id="cf-no">Cancel</button><button class="btn go" type="button" id="cf-yes"></button></div></form>`
  document.body.append(d)
  let run = null
  d.querySelector('#cf-no').onclick = () => d.close()
  d.querySelector('#cf-yes').onclick = () => {
    const why = d.querySelector('#cf-why').value.trim()
    const code = d.querySelector('#cf-code').value.trim()
    const err = d.querySelector('#cf-err')
    if (!why) { err.textContent = 'Give a reason first.'; err.hidden = false; return }
    if (!/^\d{6}$/.test(code)) { err.textContent = 'Enter the six digit code from your second sign-in step.'; err.hidden = false; return }
    d.close(); run(why)
  }
  return (title, what, yes, stop, msg, then) => {
    d.querySelector('#cf-h').textContent = title
    d.querySelector('#cf-what').textContent = what
    const b = d.querySelector('#cf-yes'); b.textContent = yes; b.className = `btn ${stop ? 'stop' : 'go'}`
    d.querySelector('#cf-msg').innerHTML = msg ? `<label class="field">What visitors see while it is paused<textarea>${msg}</textarea></label><div class="row2"><label class="field">Turn back on by itself<select><option>In 1 hour</option><option>In 4 hours</option><option>Tomorrow, 8:00 AM</option><option>Not until I do it</option></select></label></div>` : ''
    d.querySelector('#cf-why').value = q.get('why') ?? ''
    d.querySelector('#cf-code').value = ''
    d.querySelector('#cf-err').hidden = true
    run = then
    d.showModal()
  }
}

function wire() {
  const ask = confirmDialog()
  const all = [...PAUSES.map((p) => ({ ...p, pause: true })), ...SWITCHES]
  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-sw]')
    if (s) {
      const c = all.find((x) => x.id === s.dataset.sw)
      const on = s.getAttribute('aria-checked') === 'true'
      const title = c.pause ? (on ? `Turn ${c.name.toLowerCase()} back on?` : `Pause ${c.name.toLowerCase()}?`) : `Turn ${on ? 'off' : 'on'}: ${c.name}?`
      ask(title, c.pause ? c.what : 'This changes the live site for everyone.', c.pause ? (on ? 'Turn back on' : 'Pause it') : on ? 'Turn it off' : 'Turn it on', c.pause && !on, c.pause && !on ? c.msg : null, (why) => {
        const next = !on
        document.querySelectorAll(`[data-sw="${c.id}"]`).forEach((b) => b.setAttribute('aria-checked', String(next)))
        document.querySelectorAll(`[data-words="${c.id}"]`).forEach((w) => { w.textContent = c.pause ? (next ? 'Paused' : 'Running') : next ? 'On' : 'Off' })
        document.querySelectorAll(`[data-who="${c.id}"]`).forEach((w) => { w.innerHTML = c.pause && !next ? '' : whoLine({ on: next, pause: c.pause, who: 'You', when: 'Just now', why }) })
        document.querySelectorAll(`[data-tile="${c.id}"]`).forEach((t) => t.classList.toggle('paused', next))
        const log = document.getElementById('log')
        if (log) log.insertAdjacentHTML('afterbegin', `<li><div><p class="name">${c.name} ${c.pause ? (next ? 'paused' : 'turned back on') : next ? 'turned on' : 'turned off'}</p><p class="note">You · Just now · ${why}</p></div></li>`)
      })
      return
    }
    const j = e.target.closest('[data-job]')
    if (j) ask(`${j.dataset.act}: ${j.dataset.job}?`, 'The job starts now and its run shows in Scheduled jobs.', j.dataset.act, false, null, () => { j.textContent = 'Started'; j.disabled = true })
    const t = e.target.closest('[role="tab"]')
    if (t) showTab(t.dataset.tab)
  })
  if (q.get('ask')) document.querySelector(`[data-sw="${q.get('ask')}"]`)?.click()
}
function showTab(id) {
  document.querySelectorAll('[role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)))
  document.querySelectorAll('[role="tabpanel"]').forEach((p) => { p.hidden = p.id !== `panel-${id}` })
}
