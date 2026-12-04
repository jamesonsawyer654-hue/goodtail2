// Usage: node outreach/check.mjs <slug>   (checks outreach/sites/<slug> locally, desktop + phone)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from './lib/pw.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const dir = path.join(ROOT, 'sites', slug);
const shots = path.join(ROOT, 'leads', slug, 'shots');
fs.mkdirSync(shots, { recursive: true });
const types = { '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(dir) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const problems = [];
for (const [name, vp] of [['desktop', { width: 1366, height: 900 }], ['phone', { width: 390, height: 844, isMobile: true }]]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.isMobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${name}: JS error ${e.message}`));
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    await page.goto(base + f, { waitUntil: 'networkidle' }).catch(() => page.goto(base + f));
    await page.waitForTimeout(500);
    // Scroll through the page so anything that animates in on scroll (design 4) is shown before the screenshot.
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 80)); } scrollTo({ top: 0, behavior: 'instant' }); });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src),
      deadLinks: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => h.endsWith('.html') && !['index.html', 'services.html', 'about.html', 'contact.html'].includes(h)),
    }));
    if (r.over > 1) problems.push(`${name} ${f}: scrolls sideways by ${r.over}px`);
    r.broken.forEach((b) => problems.push(`${name} ${f}: broken image ${b}`));
    r.deadLinks.forEach((b) => problems.push(`${name} ${f}: dead link ${b}`));
    await page.screenshot({ path: path.join(shots, `${f.replace('.html', '')}-${name}.png`), fullPage: true });
  }
  await ctx.close();
}
await browser.close(); srv.close();
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : `OK: ${slug} passes desktop + phone checks`);
process.exit(problems.length ? 1 : 0);
