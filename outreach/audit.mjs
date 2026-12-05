// Usage: node outreach/audit.mjs <url> [<url> ...]
// Scores how outdated each site looks (0-100, higher = older) and saves
// the content we can reuse to outreach/leads/<slug>/audit.json + screenshots.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, UA, slugify } from './lib/pw.mjs';

const OUT = new URL('./leads/', import.meta.url).pathname;

async function audit(browser, url) {
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1366, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2500);
  const finalUrl = page.url();
  const html = await page.content();
  const data = await page.evaluate(() => {
    const txt = (el) => (el?.innerText || '').replace(/\s+/g, ' ').trim();
    const q = (s) => [...document.querySelectorAll(s)];
    const body = document.body.innerText;
    const imgs = q('img').map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, w: i.naturalWidth, h: i.naturalHeight }))
      .filter((i) => i.src && !i.src.startsWith('data:') && i.w >= 300 && i.h >= 200);
    const bgImgs = q('*').map((e) => getComputedStyle(e).backgroundImage).filter((b) => b && b.startsWith('url('))
      .map((b) => b.slice(5, -2)).filter((s) => !s.startsWith('data:'));
    const links = q('a[href]').map((a) => ({ text: txt(a), href: a.href })).filter((l) => l.text && l.href.startsWith('http'));
    const host = location.hostname.replace(/^www\./, '');
    const navLinks = links.filter((l) => l.href.includes(host)).slice(0, 40);
    return {
      title: document.title,
      metaDesc: document.querySelector('meta[name=description]')?.content || '',
      viewport: !!document.querySelector('meta[name=viewport]'),
      h1: q('h1').map(txt).filter(Boolean),
      h2: q('h2,h3').map(txt).filter(Boolean).slice(0, 30),
      paragraphs: q('p,li').map(txt).filter((t) => t.length > 40).slice(0, 60),
      phones: [...new Set(body.match(/\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g) || [])],
      emails: [...new Set((body + ' ' + q('a[href^="mailto:"]').map((a) => a.href.slice(7)).join(' ')).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])],
      years: (body.match(/(?:©|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi) || []).join(' '),
      images: imgs, bgImages: [...new Set(bgImgs)].slice(0, 20), navLinks,
      hasForm: !!document.querySelector('form textarea, form input[type=email]'),
      fontTags: q('font,center,marquee,frameset').length,
      layoutTables: q('table').filter((t) => t.querySelectorAll('img').length > 1 || t.offsetWidth > 700).length,
      flash: q('embed,object').length,
      textLen: body.length,
    };
  });
  // Mobile check: does the page scroll sideways on a phone?
  const m = await browser.newContext({ userAgent: UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  const mp = await m.newPage();
  await mp.goto(finalUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  await mp.waitForTimeout(2000);
  const mobile = await mp.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, smallText: [...document.querySelectorAll('p')].filter((p) => parseFloat(getComputedStyle(p).fontSize) < 13).length }));

  const signals = [];
  const add = (pts, why) => signals.push({ pts, why });
  if (!finalUrl.startsWith('https')) add(15, 'No HTTPS (browsers show "Not secure")');
  if (!data.viewport) add(20, 'Not built for phones (no mobile viewport)');
  if (mobile.overflow > 10) add(15, `Page scrolls sideways on a phone (${mobile.overflow}px)`);
  if (mobile.smallText > 3) add(5, 'Text too small on phones');
  const yrs = [...data.years.matchAll(/(\d{4})/g)].map((x) => +x[1]).filter((y) => y > 1990 && y <= 2026);
  const copy = yrs.length ? Math.max(...yrs) : null;
  if (copy && copy <= 2022) add(Math.min(20, (2026 - copy) * 3), `Copyright year ${copy}`);
  if (data.fontTags) add(15, 'Uses 1990s HTML tags (<font>/<center>)');
  if (data.layoutTables) add(10, 'Table-based layout');
  if (data.flash) add(10, 'Flash/embedded objects');
  if (/jquery[.-]?1\.\d/i.test(html)) add(5, 'Very old jQuery');
  if (/generator" content="(?:Microsoft FrontPage|Adobe Dreamweaver|iWeb|Homestead|Web\.com)/i.test(html) || /frontpage|dreamweaver|homestead|godaddy website builder|websitetonight/i.test(html)) add(15, 'Old site builder (FrontPage/Dreamweaver/Homestead-era)');
  if (!data.hasForm) add(5, 'No contact form');
  if (!data.metaDesc) add(5, 'No Google description');
  if (data.images.length < 2) add(5, 'Almost no photos');
  if (/wix\.com|wixstatic/.test(html)) add(0, 'Built on Wix');
  const score = Math.min(100, signals.reduce((a, s) => a + s.pts, 0));

  const slug = slugify(data.title.split(/[|\-–:]/)[0] || new URL(finalUrl).hostname);
  const dir = path.join(OUT, slug);
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, 'old-desktop.png') });
  await mp.screenshot({ path: path.join(dir, 'old-phone.png') });
  const out = { url, finalUrl, status: res?.status(), slug, score, copyright: copy, signals, mobile, ...data, auditedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(dir, 'audit.json'), JSON.stringify(out, null, 2));
  await ctx.close(); await m.close();
  return out;
}

const browser = await chromium.launch();
for (const url of process.argv.slice(2)) {
  try {
    const r = await audit(browser, url);
    console.log(`${String(r.score).padStart(3)}  ${r.slug.padEnd(40)} ${r.finalUrl}\n     ${r.signals.map((s) => s.why).join('; ')}`);
  } catch (e) { console.log(`ERR  ${url}  ${e.message.split('\n')[0]}`); }
}
await browser.close();
