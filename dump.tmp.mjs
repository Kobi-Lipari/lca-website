import { chromium } from 'playwright'
const [,, port, w, h] = process.argv
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: +w, height: +h } })
await page.goto(`http://127.0.0.1:${port}/`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500)
const out = await page.evaluate(() => {
  const vh = innerHeight, res = []
  const wk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = wk.nextNode(); n; n = wk.nextNode()) {
    const t = n.textContent.replace(/\s+/g,' ').trim(); if (!t) continue
    const p = n.parentElement; if (p.closest('script,style')) continue; let hid=false; for (let e=p;e&&e!==document.documentElement;e=e.parentElement){const c=getComputedStyle(e); if(c.display==='none'||c.visibility==='hidden'||(c.position==='absolute'&&parseFloat(c.width)<=2&&parseFloat(c.height)<=2&&c.overflow!=='visible')){hid=true;break}} if(hid) continue
    const r = document.createRange(); r.selectNodeContents(n)
    const rs = [...r.getClientRects()].filter(x => x.width >= 2 && x.height >= 2)
    if (!rs.length) continue
    if (rs.some(x => x.bottom > 0 && x.top < vh)) res.push(`${Math.round(rs[0].top)} ${getComputedStyle(p).fontSize} ${t}`)
  }
  return res
})
console.log(out.join('\n')); await b.close()
