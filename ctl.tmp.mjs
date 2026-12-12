import { chromium } from 'playwright'
const [,, port, w, h] = process.argv
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: +w, height: +h } })
await page.goto(`http://127.0.0.1:${port}/`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500)
const rows = await page.evaluate(() => {
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],summary'
  return [...document.querySelectorAll(sel)].filter((el) => { const r = el.getBoundingClientRect(); return r.width >= 2 && r.height >= 2 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(el).visibility !== 'hidden' }).map((el) => Math.round(el.getBoundingClientRect().top) + ' ' + el.tagName + ' ' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30))
})
console.log(rows.join('\n')); await b.close()
