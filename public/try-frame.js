// Preview only. /try.html?f=flag,-flag&who=member&in=1&dark=1&w=390&h=844&p=/path[&p=/path2]
(function () {
  var q = new URLSearchParams(location.search), S = localStorage
  var KEY = 'sb-pijwjyzlzaysjwvfpcqt-auth-token'
  var flags = {}
  ;(q.get('f') || '').split(',').filter(Boolean).forEach(function (n) { flags[n.replace(/^-/, '')] = n[0] !== '-' })
  S.clear(); sessionStorage.clear()
  S.setItem('try-flags', JSON.stringify(flags))
  S.setItem('try-who', q.get('who') || 'member')
  if (q.get('in') === '1') S.setItem('try-plant', '1')
  if (q.get('scheme')) S.setItem('lca-appearance', q.get('scheme'))
  var paths = q.getAll('p')
  if (!q.get('w')) { location.replace(paths[0]); return }
  var out = document.getElementById('out'), bar = document.getElementById('bar')
  var frames = paths.map(function (p) { var f = document.createElement('iframe'); f.width = q.get('w'); f.height = q.get('h') || 844; f.src = p; f.title = p; f.setAttribute('aria-hidden','true'); out.appendChild(f); return f })
  var add = function (name, run) { var b = document.createElement('button'); b.textContent = name; b.onclick = run; bar.appendChild(b) }
  if (q.get('bar') !== '1') { bar.remove(); return }
  add('Sign in elsewhere', function () { S.setItem(KEY, JSON.stringify(frames[0].contentWindow.trySession)) })
  add('Go offline', function () { S.setItem('try-offline', '1') })
  add('Back online', function () { S.removeItem('try-offline') })
})()
