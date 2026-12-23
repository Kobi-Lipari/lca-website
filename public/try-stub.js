// Preview only: invented people and answers for looking at pages. Never merged.
(function () {
  var S = localStorage
  var who = S.getItem('try-who')
  if (!who) return
  var KEY = 'sb-pijwjyzlzaysjwvfpcqt-auth-token'
  var now = Date.now()
  var day = function (n) { return new Date(now + n * 864e5).toISOString().slice(0, 10) }
  var b64 = function (o) { return btoa(typeof o === 'string' ? o : JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
  var id = 'fx-try-' + who
  var user = { id: id, aud: 'authenticated', role: 'authenticated', email: 'maya@example.com', email_confirmed_at: new Date(now).toISOString(), phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: 'Maya Fontenot', role: 'member' }, identities: [], factors: [], created_at: new Date(now).toISOString(), updated_at: new Date(now).toISOString() }
  var iat = Math.floor(now / 1000), exp = iat + 86400
  var token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ aud: 'authenticated', exp: exp, iat: iat, sub: id, email: user.email, role: 'authenticated', aal: 'aal1', amr: [{ method: 'password', timestamp: iat }], session_id: 'fx-try', user_metadata: user.user_metadata, app_metadata: user.app_metadata }) + '.' + b64('invented')
  window.trySession = { access_token: token, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'fx-refresh', user: user }
  if (/^#try-(recovery|magiclink)$/.test(location.hash)) history.replaceState(null, '', location.pathname + '#access_token=' + token + '&refresh_token=fx-refresh&expires_in=86400&expires_at=' + exp + '&token_type=bearer&type=' + location.hash.slice(5))
  if (S.getItem('try-plant') === '1') { S.setItem(KEY, JSON.stringify(window.trySession)); S.removeItem('try-plant') }
  var status = who === 'expired' ? 'expired' : who === 'guest' ? 'none' : 'active'
  var member = { id: id, email: user.email, full_name: 'Maya Fontenot', first_name: 'Maya', last_name: 'Fontenot', uscf_id: who === 'guest' ? null : '30188264', uscf_rating: 1412, uscf_rating_updated_at: null, membership_status: status, membership_expiry: status === 'none' ? null : day(status === 'expired' ? -20 : 200), membership_type: status === 'none' ? null : who === 'parent' ? 'family' : 'adult', guardian_id: null, uscf_expiration: day(300), club_id: null, created_at: '2025-01-04 18:00:00', role: 'member' }
  var kids = who === 'parent' ? [['fx-c-1', 'Theo Fontenot'], ['fx-c-2', 'Nora Fontenot']].map(function (k) { return { id: k[0], full_name: k[1], first_name: k[1].split(' ')[0], last_name: 'Fontenot', uscf_id: null, uscf_rating: null, membership_status: 'active', membership_expiry: day(200), membership_type: 'family', created_at: '2025-01-04 18:00:00' } }) : []
  var item = function (viewer, players, over) { return Object.assign({ tournamentId: 'fx-t-1', name: 'Baton Rouge Classic', href: '/tournaments/fx-t-1', viewer: viewer, phase: 'roundInProgress', round: 2, roundsTotal: 4, updatedAt: new Date(now).toISOString(), startDate: day(0), endDate: null, venue: 'Perkins Rowe', status: 'active', resultsComplete: false, players: players, playersSee: 'Round 2 in progress', key: 'fx-t-1:roundInProgress:2' }, over || {}) }
  var mode = who === 'parent' ? { items: [item('guardian', [{ memberId: 'fx-c-1', firstName: 'Theo', section: 'K-5', paid: true, checkedInAt: new Date(now).toISOString(), board: 7, color: 'white', opponent: 'Lena Broussard', opponentRating: 812 }, { memberId: 'fx-c-2', firstName: 'Nora', section: '6-8', paid: true, bye: { round: 2, points: 0.5 }, score: '1.5' }])], pollSeconds: 300 }
    : who === 'member' ? { items: [item('player', [{ memberId: id, firstName: 'Maya', section: 'Open', paid: true, board: 12, color: 'black', opponent: 'Remy Guidry', opponentRating: 1450, score: '1' }])], pollSeconds: 300 } : null
  var ev = function (n, name, d, city, state, org, lca, over) { return Object.assign({ id: 'fx-e-' + n, source: lca ? 'lca' : 'clearinghouse', is_lca: lca ? 1 : 0, name: name, start_date: day(d), end_date: null, city: city, state: state, venue: null, organizer: org, link: lca ? null : 'https://example.org/event', sections: [], status: 'upcoming' }, over || {}) }
  var events = [
    ev(1, 'Pelican Scholastic Open', 24, 'Baton Rouge', 'LA', null, true, { registration_status: 'open', entry_fee: 25, max_players: 60, registered_count: 41, sections: [{ name: 'K-5' }, { name: '6-8' }, { name: '9-12' }] }),
    ev(2, 'Crescent Youth Chess January Meet', 31, 'New Orleans', 'LA', 'Example Chess Club', false),
    ev(3, 'Bayou Scholastic Championship', 45, 'Lafayette', 'LA', 'Example School Chess', false),
    ev(4, 'Northshore Youth Rapid', 58, 'Covington', 'LA', 'Example Chess Club', false),
    ev(5, 'Red River Scholastic Team Match', 66, 'Shreveport', 'LA', 'Example School Chess', false),
    ev(6, 'Gulf Scholastic Classic', 72, 'Biloxi', 'MS', 'Example Coast Chess', false)
  ]
  var champs = [['K-5 State Scholastic Champion', 'Ada Example'], ['6-8 State Scholastic Champion', 'Ben Example'], ['9-12 State Scholastic Champion', 'Cleo Example'], ['K-12 State Scholastic Champion', 'Dev Example']].map(function (c, i) { return { id: 'fx-ch-' + i, year: 2026, title: c[0], champion: c[1], notes: null, tournament_id: null, tournament_name: null, kind: 'scholastic', photo_url: null } })
  var settings = { repEvents: false, memberImport: true, feedStaleNote: true, instagram: false, tournamentResults: false, eventDayCard: { value: 'all', events: [] }, live: { value: 'off', events: [] }, nextMeeting: null }
  var real = window.fetch.bind(window)
  var say = function (st, body) { return Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status: st, headers: { 'Content-Type': 'application/json' } })) }
  window.fetch = function (input, init) {
    var u = new URL(typeof input === 'string' ? input : input.url || String(input), location.origin)
    var m = ((init && init.method) || (input && input.method) || 'GET').toUpperCase()
    if (/supabase\.co$/.test(u.hostname)) {
      if (/\/user$/.test(u.pathname)) return say(200, user)
      if (/\/logout$/.test(u.pathname)) return say(204, null)
      return say(400, { error: 'preview' })
    }
    if (u.origin !== location.origin || u.pathname.indexOf('/api/') !== 0) return real(input, init)
    var signed = !!S.getItem(KEY)
    var p = u.pathname
    if (p === '/api/clearinghouse') return say(200, { tournaments: events })
    if (p === '/api/champions') return say(200, { champions: champs, upcoming: [] })
    if (p === '/api/site-settings') return say(200, settings)
    if (p.indexOf('/api/me') === 0 || p.indexOf('/api/board/my-seats') === 0) {
      if (!signed) return say(401, { error: 'Unauthorized' })
      if (p === '/api/me') return say(200, { member: member, registrations: [], directedTournaments: [], children: kids })
      if (p === '/api/me/children') return say(200, { children: kids })
      if (p === '/api/me/event-mode') return S.getItem('try-offline') === '1' ? Promise.reject(new TypeError('offline')) : mode ? say(200, mode) : say(204, null)
      if (p === '/api/me/media-manager') return say(200, { mediaManager: false, secondFactor: false })
      if (p === '/api/board/my-seats') return say(200, { seats: [], managedClubs: [] })
      return say(200, {})
    }
    if (p === '/api/support' && m === 'GET') return say(200, { tickets: [] })
    if (m !== 'GET') return say(503, { error: 'Nothing is sent from this preview.' })
    return real(input, init)
  }
})()
