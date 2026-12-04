// Usage: node outreach/build.mjs <lead-slug> [--live]
// Reads outreach/leads/<slug>/site.json and writes a 4-page site to outreach/sites/<slug>/ (--live: sites/<slug>-live,
// the finished version the owner gets: no preview banner, visible to Google).
//
// Design 2 (since 2026-12-02): built to look like a site a local designer made for a real business, not a template.
// What + where in the headline, a phone number everywhere, plain lists instead of icon cards, real reviews with names,
// square buttons and one brand color. Leads emailed before the redesign have "design": 1 and are built by the frozen
// build_v1.mjs, so a buyer's finished site always matches the preview they saw.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ME } from './lib/me.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'leads', slug, 'site.json'), 'utf8'));
// Phone-only leads carry a placeholder address (phone-only@invalid) for the pitch tooling; it never goes on the site.
if (/@invalid$/i.test(S.email || '')) delete S.email;
if (S.design === 1 || S.design >= 4) {
  execFileSync('node', [path.join(ROOT, S.design === 1 ? 'build_v1.mjs' : S.design >= 5 ? 'build_v5.mjs' : 'build_v4.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(0);
}
const LIVE = process.argv.includes('--live');
const OUT = path.join(ROOT, 'sites', LIVE ? `${slug}-live` : slug);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });

// Download images so the site never hot-links anyone else's; crop baked-in text away,
// shrink to 1600px and re-encode as JPEG so pages stay light on phones.
async function grab(spec, i) {
  const url = typeof spec === 'string' ? spec : spec?.url;
  if (!url) return null;
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null);
  if (!r?.ok) { console.warn('image failed', url, r?.status); return null; }
  const raw = path.join(OUT, 'img', `raw${i}`);
  const out = path.join(OUT, 'img', `p${i}.jpg`);
  fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  const c = (spec?.crop || []).map(Number);
  const crop = c.length === 4 ? `.crop((${c[0]},${c[1]},${c[0] + c[2]},${c[1] + c[3]}))` : '';
  try {
    execFileSync('python3', ['-I', '-c', `import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB')${crop}\nim.thumbnail((1600,1600))\nim.save(sys.argv[2],quality=82,optimize=True)`, raw, out]);
  } catch { console.warn('image unreadable', url); return null; } finally { fs.rmSync(raw, { force: true }); }
  return `img/p${i}.jpg`;
}
// No photos of their own? Free stock photos for their trade (lib/stock.json), rotated per business.
const STOCK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'stock.json'), 'utf8'));
let sources = S.images || [];
const usingStock = !sources.length && Array.isArray(STOCK[S.stock]);
if (usingStock) {
  const ids = STOCK[S.stock];
  const h = [...slug].reduce((a, c) => a + c.charCodeAt(0), 0);
  const heroId = ids[h % Math.min(2, ids.length)];
  const rest = ids.filter((x) => x !== heroId);
  const r = rest.length ? h % rest.length : 0;
  sources = [heroId, ...rest.slice(r), ...rest.slice(0, r)].map((id) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`);
}
const imgs = [];
for (const [i, u] of sources.entries()) imgs.push(await grab(u, i));
const pic = (n) => imgs[n] || imgs.find((x, i) => x && i > 0) || imgs[0];

// ---------- words ----------
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const digits = (p) => p.replace(/\D/g, '').slice(-10);
const tel = (p) => 'tel:+1' + digits(p);
const sms = (p) => 'sms:+1' + digits(p);
const SMALL = new Set(['and', 'or', 'of', 'in', 'for', 'the', 'a', 'to', '&', 'on', 'at']);
const titleCase = (t = '') => t.split(' ').map((w, i) => (i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
const listJoin = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] || '');
const where = S.subtitle || `${S.city}, ${S.state || 'MA'}`;
const trade = titleCase(S.trade || 'local services');
const logo = S.logoName || S.name.replace(/,?\s+(LLC|L\.L\.C\.|Inc\.?|Co\.?)$/i, '');
const h1 = S.h1 || `${trade} in ${where}`;
// "Call or text" only when the business itself says it takes texts.
const textOk = S.text ?? /\btext\b/i.test([S.ctaText, S.intro, ...(S.about?.paragraphs || [])].join(' '));
const callWord = textOk ? 'Call or text' : 'Call';
const callBtn = S.quote ? 'Call for a free quote' : `Call ${S.phone}`;
const areaLine = S.areaLine || (S.areas?.length ? `Serving ${listJoin(S.areas)}` : S.address ? S.address : `Serving ${where}`);
const reviews = S.reviews || [];
const stars = (n) => (n ? `<span class="stars" aria-label="${n} out of 5 stars">${'★'.repeat(n)}</span>` : '');
// Restaurants: S.menu = [{ title, note?, items: [{ name, desc?, price? }] }] from their own menu. The Services page becomes
// the Menu page (same file name) and lists it in full, prices as they publish them.
const MENU = S.menu?.length ? S.menu : null;
const pages = [['index.html', 'Home'], ['services.html', MENU ? 'Menu' : 'Services'], ['about.html', 'About'], ['contact.html', 'Contact']];

// ---------- look ----------
// Two type styles: "work" (trades: condensed, uppercase headings, like truck lettering) and "care" (groomers,
// cleaners, salons: friendly rounded sans). One brand color plus one button color, taken from site.json.
const STYLE = S.style || (/groom|pet|maid|house ?clean|salon|barber|bak|cake|tutor|photo|nail|spa|cleaning/i.test(`${S.stock} ${S.trade}`) && !/pressure|window|gutter|soft ?wash/i.test(S.trade || '') ? 'care' : 'work');
const FONT = {
  work: { head: "'Barlow Condensed',Arial Narrow,sans-serif", body: "'Barlow',system-ui,sans-serif", css: 'family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600;700' },
  care: { head: "'Nunito',system-ui,sans-serif", body: "'Nunito Sans',system-ui,sans-serif", css: 'family=Nunito:wght@700;800&family=Nunito+Sans:wght@400;600;700' },
}[STYLE];
const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
const lum = (c) => {
  const n = parseInt(c.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ink = (c) => (lum(c) > 0.33 ? '#15181b' : '#ffffff');
const brand = hex(S.accent, '#1f3a5f');
const cta = hex(S.accent2, '#d9822b');

const css = `
:root{--brand:${brand};--brand-ink:${ink(brand)};--cta:${cta};--cta-ink:${ink(cta)};--ink:#1b1f23;--muted:#58606a;--line:#e2e5e9;--alt:color-mix(in srgb,var(--brand) 6%,#fff);--r:${STYLE === 'care' ? '10px' : '3px'};--head:${FONT.head};--body:${FONT.body}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:400 17px/1.65 var(--body);color:var(--ink);background:#fff}
img{max-width:100%;display:block}a{color:var(--brand)}
.wrap{max-width:1180px;margin:0 auto;padding:0 20px}
h1,h2,h3{font-family:var(--head);line-height:1.08;margin:0 0 .45em}
h1{font-size:clamp(38px,5.4vw,64px);font-weight:700}h2{font-size:clamp(30px,3.4vw,42px);font-weight:700}h3{font-size:21px;font-weight:700;line-height:1.25}
.s-work h1,.s-work h2{text-transform:uppercase;letter-spacing:.005em}.s-care h1,.s-care h2{font-weight:800;letter-spacing:-.01em}
p{margin:0 0 1em}
.pv{background:#111;color:#ddd;font:14px/1.45 system-ui,sans-serif;text-align:center;padding:8px 16px}.pv a{color:#ffd27a}
.topbar{background:var(--brand);color:var(--brand-ink);font-size:15px}
.topbar .wrap{display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:40px}
.topbar a{color:inherit;font-weight:700;text-decoration:none;white-space:nowrap}
.hdr{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:20}
.nav{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:80px}
.logo{text-decoration:none;color:var(--ink);min-width:0}
.logo b{display:block;font:700 27px/1.02 var(--head);color:var(--brand)}.s-work .logo b{text-transform:uppercase}.s-care .logo b{font-weight:800}
.logo span{display:block;font-size:14px;color:var(--muted);margin-top:4px}.logo i{font-style:normal}
.links{display:flex;align-items:center;gap:26px}
.links a{color:var(--ink);text-decoration:none;font-weight:600;font-size:16px}
.links a.on{color:var(--brand);text-decoration:underline;text-decoration-color:var(--cta);text-decoration-thickness:3px;text-underline-offset:9px}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:13px 22px;border-radius:var(--r);font:700 16px/1.2 var(--body);text-decoration:none!important;border:2px solid transparent;white-space:nowrap}
.s-work .btn{text-transform:uppercase;letter-spacing:.04em;font-size:15px}
.btn.cta{background:var(--cta);color:var(--cta-ink)!important;border-color:var(--cta)}
.btn.ghost{border-color:currentColor;color:#fff}
.btn.line{border-color:var(--brand);color:var(--brand)}
.menu{display:none;background:none;border:2px solid var(--line);border-radius:var(--r);padding:8px 12px;font:700 15px var(--body);color:var(--ink);cursor:pointer}
.hero{position:relative;background:#2b3036 center/cover no-repeat;color:#fff}
.hero:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(10,12,14,.84),rgba(10,12,14,.58) 55%,rgba(10,12,14,.22))}
.hero .wrap{position:relative;padding-top:clamp(64px,9vw,118px);padding-bottom:clamp(64px,9vw,118px)}
.hero-in{max-width:680px}.hero h1{margin-bottom:.35em}
.hero .lead{font-size:clamp(18px,2vw,21px);margin:0 0 28px;color:#eef0f2;max-width:58ch}
.row{display:flex;flex-wrap:wrap;gap:12px}
.proof{margin:24px 0 0;font-size:16px;color:#e8ebee}
.stars{color:#f4b400;letter-spacing:1px;margin-right:8px}
.trust{border-bottom:1px solid var(--line)}
.trust ul{list-style:none;margin:0;padding:18px 0;display:flex;flex-wrap:wrap;gap:8px 36px}
.trust li{font-weight:500;padding-left:24px;position:relative}
.trust li:before,.checks li:before{content:"";position:absolute;left:2px;top:.42em;width:12px;height:7px;border-left:3px solid var(--brand);border-bottom:3px solid var(--brand);transform:rotate(-45deg)}
.sec{padding:clamp(56px,7vw,90px) 0}.sec.alt{background:var(--alt)}
.two{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(28px,5vw,64px);align-items:center}.two.top{align-items:start}
.pic{margin:0}.pic img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
.checks{list-style:none;padding:0;margin:20px 0 24px}.checks li{position:relative;padding-left:28px;margin:0 0 10px}
.checks b{font-weight:700}
.head-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px 24px;flex-wrap:wrap;margin-bottom:22px}.head-row h2{margin:0}
.more{font-weight:700;text-decoration:none;border-bottom:2px solid var(--cta);color:var(--ink)}
.svc{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;column-gap:56px}
.svc li{padding:20px 0;border-top:1px solid var(--line)}.svc h3{margin:0 0 4px}.svc p{margin:0;color:var(--muted)}
.svc ul{margin:8px 0 0;padding-left:20px;color:var(--muted)}
.mn{display:grid;grid-template-columns:1fr 1fr;column-gap:56px;row-gap:40px}.mn h2{margin:0 0 4px}.mn .note{margin:0 0 8px;color:var(--muted)}
.mn ul{list-style:none;margin:0;padding:0}.mn li{padding:12px 0;border-top:1px solid var(--line)}
.mn .it{display:flex;justify-content:space-between;gap:16px;font-weight:700}.mn .it span:last-child{white-space:nowrap}.mn li p{margin:2px 0 0;color:var(--muted)}
.rv{display:grid;grid-template-columns:1.1fr .9fr;gap:24px 48px;align-items:start}
.rv blockquote{margin:0}.rv p{margin:0 0 8px}
.rv-main p{font:600 clamp(21px,2.3vw,27px)/1.4 var(--body)}
.rv footer{font-size:15px;color:var(--muted)}
.rv-rest blockquote{border-left:3px solid var(--brand);padding:2px 0 2px 18px;margin:0 0 24px}
.strip{background:var(--brand);color:var(--brand-ink)}
.strip .wrap{display:flex;justify-content:space-between;align-items:center;gap:20px 32px;flex-wrap:wrap;padding-top:42px;padding-bottom:42px}
.strip h2{margin:0}.strip p{margin:6px 0 0;opacity:.92}.strip .ghost{color:var(--brand-ink)}
.phead{background:var(--alt);border-bottom:1px solid var(--line)}.phead .wrap{padding-top:40px;padding-bottom:38px}
.crumb{font-size:14px;color:var(--muted);margin:0 0 8px}.crumb a{color:inherit}
.phead h1{font-size:clamp(34px,4.4vw,52px);margin:0}.phead .sub{margin:12px 0 0;max-width:62ch;color:var(--muted);font-size:18px}
.aside>*+*{margin-top:22px}.box{border:1px solid var(--line);border-radius:var(--r);padding:22px}.box h3{margin-bottom:8px}.box p:last-child{margin:0}
.facts{margin:0}.facts div{display:grid;grid-template-columns:120px 1fr;gap:16px;padding:16px 0;border-top:1px solid var(--line)}
.facts dt{font-weight:700}.facts dd{margin:0;overflow-wrap:anywhere}.facts .big{font-size:22px;font-weight:700;text-decoration:none}
.hours{border-collapse:collapse;width:100%;max-width:360px}.hours td{padding:3px 0}.hours td+td{text-align:right;padding-left:16px}
.map{border:0;width:100%;min-height:380px;border-radius:var(--r)}
.muted{color:var(--muted)}
.ftr{background:#15181b;color:#c3c8ce;font-size:15px}.ftr a{color:#fff;text-decoration:none}
.ftr-grid{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:32px;padding-top:52px;padding-bottom:34px}
.ftr-name{font:700 23px/1.1 var(--head);color:#fff;margin-bottom:10px}.s-work .ftr-name{text-transform:uppercase}
.ftr h4{margin:0 0 10px;color:#fff;font-size:15px}.ftr p{margin:0}
.fine{border-top:1px solid #2a2f35;padding-top:18px;padding-bottom:24px;font-size:13px;color:#8b929a}
.steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:28px;counter-reset:st}
.steps li{counter-increment:st;border-top:3px solid var(--brand);padding-top:18px}.steps li:before{content:counter(st);display:block;font:700 34px/1 var(--head);color:var(--cta);margin-bottom:8px}
.steps p{margin:0;color:var(--muted)}
.faq details{border-top:1px solid var(--line);padding:16px 0}.faq details:last-child{border-bottom:1px solid var(--line)}
.faq summary{font-weight:700;font-size:18px;cursor:pointer}.faq details p{margin:10px 0 0;color:var(--muted)}
.callbar{display:none}
@media (max-width:900px){
 .links{display:none;position:absolute;left:0;right:0;top:100%;flex-direction:column;align-items:stretch;gap:0;background:#fff;border-bottom:1px solid var(--line);padding:4px 20px 18px}
 .links.open{display:flex}.links a{padding:13px 0;border-bottom:1px solid var(--line)}.links a.on{text-decoration:none}.links .btn{margin-top:14px;border-bottom:0}
 .menu{display:block}.mn{grid-template-columns:1fr}.two,.rv,.steps{grid-template-columns:1fr}.svc{grid-template-columns:1fr}.ftr-grid{grid-template-columns:1fr 1fr}
}
@media (max-width:640px){
 .topbar .area{display:none}.topbar .wrap{justify-content:center}
 .nav{min-height:68px}.logo b{font-size:22px}.logo span{font-size:13px}.logo .tr{display:none}
 .hero:before{background:rgba(10,12,14,.66)}.hero .row .btn{flex:1 1 100%}
 .facts div{grid-template-columns:1fr;gap:2px}
 .ftr-grid{grid-template-columns:1fr}
 .callbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:30;gap:8px;padding:10px;background:#fff;border-top:1px solid var(--line)}.callbar .btn{flex:1}
 body{padding-bottom:72px}
}`;
fs.writeFileSync(path.join(OUT, 'style.css'), css);
if (LIVE) fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\n');

// ---------- shared pieces ----------
const banner = LIVE ? '' : `<div class="pv">Website preview for ${esc(logo)} by ${esc(ME.name || 'an independent web designer')}, not the official site yet.${S.oldUrl ? ` <a href="${esc(S.oldUrl)}">Current site</a>.` : ''}${ME.phone ? ` Like it? Reply to my email or text <a href="${sms(ME.phone)}">${esc(ME.phone)}</a>.` : ''}</div>`;
const favicon = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${STYLE === 'care' ? 14 : 6}" fill="${brand}"/><text x="32" y="45" font-family="Arial,Helvetica,sans-serif" font-size="38" font-weight="700" text-anchor="middle" fill="${ink(brand)}">${esc((logo.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase())}</text></svg>`)}`;
const ld = JSON.stringify({
  '@context': 'https://schema.org', '@type': 'LocalBusiness', name: S.name, description: S.intro, telephone: S.phone,
  ...(S.email ? { email: S.email } : {}), ...(S.address ? { address: S.address } : { areaServed: S.areas?.length ? S.areas : where }),
}).replace(/</g, '\\u003c');
const hoursRows = (S.hours || []).map(([d, h]) => `<tr><td>${esc(d)}</td><td>${esc(h)}</td></tr>`).join('');

function shell(file, title, desc, body) {
  const nav = pages.map(([f, l]) => `<a href="${f}"${f === file ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${LIVE ? '' : '<meta name="robots" content="noindex,nofollow">'}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
<link rel="icon" href="${favicon}"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${FONT.css}&display=swap" rel="stylesheet"><link rel="stylesheet" href="style.css">
<script type="application/ld+json">${ld}</script></head><body class="s-${STYLE}">
${banner}
<div class="topbar"><div class="wrap"><span class="area">${esc(areaLine)}</span><a href="${tel(S.phone)}">${callWord} ${esc(S.phone)}</a></div></div>
<header class="hdr"><div class="wrap nav"><a class="logo" href="index.html"><b>${esc(logo)}</b><span><i class="tr">${esc(trade)} · </i>${esc(where)}</span></a>
<nav class="links" id="nav" aria-label="Main">${nav}<a class="btn cta" href="${tel(S.phone)}">${esc(callBtn)}</a></nav>
<button class="menu" aria-expanded="false" aria-controls="nav" onclick="var n=document.getElementById('nav');this.setAttribute('aria-expanded',n.classList.toggle('open'))">Menu</button></div></header>
<main>${body}</main>
<footer class="ftr"><div class="wrap ftr-grid">
<div><div class="ftr-name">${esc(logo)}</div><p>${esc(S.footerBlurb || `${trade} in ${where}.`)}</p></div>
<div><h4>Contact</h4><p><a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? `<br><a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}<br>${esc(S.address || where)}</p></div>
<div><h4>${hoursRows ? 'Hours' : 'Pages'}</h4>${hoursRows ? `<table class="hours">${hoursRows}</table>` : `<p>${pages.map(([f, l]) => `<a href="${f}">${l}</a>`).join('<br>')}</p>`}</div>
</div><div class="wrap fine">© ${new Date().getFullYear()} ${esc(S.name)}${LIVE ? '' : ` · Website preview${usingStock ? ', with stock photos as placeholders' : ''}`}</div></footer>
<div class="callbar"><a class="btn cta" href="${tel(S.phone)}">Call</a>${textOk ? `<a class="btn line" href="${sms(S.phone)}">Text</a>` : `<a class="btn line" href="contact.html">${S.address ? 'Directions' : 'Contact'}</a>`}</div>
</body></html>`;
}

const strip = `<section class="strip"><div class="wrap"><div><h2>${esc(S.stripTitle || `${callWord} ${S.phone}`)}</h2><p>${esc(S.stripText || (S.hoursShort ? S.hoursShort : `${S.quote ? 'Free quotes. ' : ''}${areaLine}.`))}</p></div>
<div class="row"><a class="btn cta" href="${tel(S.phone)}">Call now</a>${textOk ? `<a class="btn ghost" href="${sms(S.phone)}">Send a text</a>` : S.email ? `<a class="btn ghost" href="mailto:${esc(S.email)}">Email us</a>` : ''}</div></div></section>`;
const reviewsTitle = S.reviewsTitle || 'What customers say';
const reviewsBlock = reviews.length ? `<section class="sec"><div class="wrap"><div class="head-row"><h2>${esc(reviewsTitle)}</h2>${S.reviewsUrl ? `<a class="more" href="${esc(S.reviewsUrl)}">Read all reviews${S.reviewSource ? ` on ${esc(S.reviewSource)}` : ''}</a>` : ''}</div>
<div class="rv"><blockquote class="rv-main"><p>“${esc(reviews[0].text)}”</p><footer>${stars(S.stars)}${esc(reviews[0].author)}${S.reviewSource ? `, ${esc(S.reviewSource)} review` : ''}</footer></blockquote>
${reviews.length > 1 ? `<div class="rv-rest">${reviews.slice(1, 5).map((r) => `<blockquote><p>“${esc(r.text)}”</p><footer>${stars(S.stars)}${esc(r.author)}</footer></blockquote>`).join('')}</div>` : ''}</div></div></section>` : '';
const checks = (S.highlights || []).length ? `<ul class="checks">${S.highlights.map((h) => `<li><b>${esc(h.title)}.</b> ${esc(h.text)}</li>`).join('')}</ul>` : '';
const svcItems = (list, detail) => list.map((s) => `<li><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}${detail && s.items?.length ? `<ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}</li>`).join('');
const pageHead = (crumb, title, sub) => `<section class="phead"><div class="wrap"><p class="crumb"><a href="index.html">Home</a> / ${esc(crumb)}</p><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div></section>`;
const metaDesc = S.metaDescription || `${S.name}: ${S.intro}`;
const trustItems = (S.trust || []).map((t) => (Array.isArray(t) ? `<b>${esc(t[0])}</b> ${esc(t[1])}` : esc(t)));

// Design 3 (since 2026-12-03): more on the front page. How it works, common questions and contact details with a map,
// all built from the business's own facts.
const D3 = (S.design || 2) >= 3;
const svcNames = S.services.map((x, i) => (i && !/^.[A-Z]/.test(x.title) ? x.title.charAt(0).toLowerCase() + x.title.slice(1) : x.title));
const reach = `${callWord.toLowerCase()} ${S.phone}${S.email ? ` or email ${S.email}` : ''}`;
const steps = [
  ['Get in touch', `Tell us what you need. Just ${reach}.`],
  [S.quote ? 'Get a free quote' : 'Talk it through', S.quote ? 'We look at what you need and give you a free, clear quote.' : 'We go over the details with you and answer your questions.'],
  ['We take care of it', `${logo} handles it from there, so you can get on with your day.`],
];
const faqs = [
  MENU ? ["What's on the menu?", `${listJoin(MENU.map((g) => g.title.toLowerCase()))}. See the menu page for the full list and prices.`]
  : ['What services do you offer?', `${listJoin(svcNames.slice(0, 8))}${svcNames.length > 8 ? ', and more' : ''}. See the services page for details.`],
  ['What areas do you serve?', S.areas?.length ? `${listJoin(S.areas)}${S.areaNote ? `. ${S.areaNote}` : ' and nearby'}.` : S.address ? `We're at ${S.address}, serving ${where} and nearby.` : `${where} and nearby.`],
  ...(S.quote ? [['Do you offer free quotes?', `Yes. ${callWord} ${S.phone} for a free quote.`]] : []),
  ...(S.hoursShort || hoursRows ? [['What are your hours?', S.hoursShort || (S.hours || []).map(([d, h]) => `${d}: ${h}`).join(', ')]] : []),
  [MENU ? 'How do I order or book a table?' : 'How do I get started?', `${callWord} ${S.phone}${S.email ? `, or email ${S.email}` : ''}.`],
];
const homeMore = `${MENU ? '' : `<section class="sec"><div class="wrap"><h2>How it works</h2><ol class="steps">${steps.map(([t, x]) => `<li><h3>${esc(t)}</h3><p>${esc(x)}</p></li>`).join('')}</ol></div></section>`}
<section class="sec alt"><div class="wrap two top"><div class="faq"><h2>Common questions</h2>${faqs.map(([q, a]) => `<details${q === faqs[0][0] ? ' open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
${pic(2) && pic(2) !== pic(1) ? `<figure class="pic"><img src="${pic(2)}" alt="${esc(trade)}" loading="lazy"></figure>` : `<div class="box"><h3>Still have a question?</h3><p>${esc(callWord)} <a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? ` or email <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}. We're happy to help.</p></div>`}</div></section>`;
const homeMapQ = encodeURIComponent(S.address ? `${S.name}, ${S.address}` : where);
const homeContact = `<section class="sec"><div class="wrap two top"><div><h2>Contact ${esc(logo)}</h2><dl class="facts">
<div><dt>Phone</dt><dd><a class="big" href="${tel(S.phone)}">${esc(S.phone)}</a></dd></div>
${S.email ? `<div><dt>Email</dt><dd><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></dd></div>` : ''}
<div><dt>${S.address ? 'Address' : 'Service area'}</dt><dd>${esc(S.address || (S.areas?.length ? listJoin(S.areas) : where))}</dd></div>
${hoursRows ? `<div><dt>Hours</dt><dd><table class="hours">${hoursRows}</table></dd></div>` : ''}</dl></div>
<iframe class="map" loading="lazy" title="Map of ${esc(S.address ? S.name : where)}" src="https://www.google.com/maps?q=${homeMapQ}&amp;output=embed"></iframe></div></section>`;

// HOME
fs.writeFileSync(path.join(OUT, 'index.html'), shell('index.html', `${logo} | ${h1}`, metaDesc, `
<section class="hero" style="${imgs[0] ? `background-image:url('${imgs[0]}')` : `background:var(--brand)`}"><div class="wrap"><div class="hero-in">
<h1>${esc(h1)}</h1><p class="lead">${esc(S.intro)}</p>
<div class="row"><a class="btn cta" href="${tel(S.phone)}">${esc(callBtn)}</a>${textOk ? `<a class="btn ghost" href="${sms(S.phone)}">Send a text</a>` : `<a class="btn ghost" href="services.html">${MENU ? 'See our menu' : 'Our services'}</a>`}</div>
${S.proof ? `<p class="proof">${stars(S.stars)}${esc(S.proof)}</p>` : ''}</div></div></section>
${trustItems.length ? `<div class="trust"><div class="wrap"><ul>${trustItems.map((t) => `<li>${t}</li>`).join('')}</ul></div></div>` : ''}
<section class="sec"><div class="wrap two"><div><h2>${esc(S.headline || `About ${logo}`)}</h2>${(S.about?.paragraphs || []).slice(0, 2).map((p) => `<p>${esc(p)}</p>`).join('')}${checks}<a class="more" href="about.html">More about us</a></div>
${pic(1) ? `<figure class="pic"><img src="${pic(1)}" alt="${esc(`${trade}, ${where}`)}" loading="lazy"></figure>` : ''}</div></section>
<section class="sec alt"><div class="wrap"><div class="head-row"><h2>${esc(S.servicesTitle || (MENU ? 'What we offer' : 'Services'))}</h2><a class="more" href="services.html">${MENU ? 'Full menu' : 'All services'}</a></div>
<ul class="svc">${svcItems(S.services.slice(0, 6), false)}</ul></div></section>
${D3 ? homeMore : ''}
${reviewsBlock}
${D3 ? homeContact : ''}
${strip}`));

// SERVICES
const menuBlock = MENU ? `<section class="sec alt"><div class="wrap mn">${MENU.map((g) => `<div><h2>${esc(g.title)}</h2>${g.note ? `<p class="note">${esc(g.note)}</p>` : ''}<ul>${g.items.map((i) => `<li><div class="it"><span>${esc(i.name)}</span>${i.price ? `<span>${esc(String(i.price))}</span>` : ''}</div>${i.desc ? `<p>${esc(i.desc)}</p>` : ''}</li>`).join('')}</ul></div>`).join('')}</div></section>` : '';
fs.writeFileSync(path.join(OUT, 'services.html'), shell('services.html', `${MENU ? 'Menu' : 'Services'} | ${logo}`, metaDesc, `
${pageHead(MENU ? 'Menu' : 'Services', MENU ? (S.menuH1 || `Our menu`) : (S.servicesH1 || `${trade} services`), MENU ? (S.menuIntro || S.servicesIntro) : S.servicesIntro)}
<section class="sec"><div class="wrap two top"><ul class="svc" style="grid-template-columns:1fr">${svcItems(S.services, true)}</ul>
<div class="aside">${pic(2) ? `<figure class="pic"><img src="${pic(2)}" alt="${esc(trade)}" loading="lazy"></figure>` : ''}
${S.areas?.length ? `<div class="box"><h3>Where we work</h3><p>${esc(listJoin(S.areas))}${S.areaNote ? `. ${esc(S.areaNote)}` : ' and nearby'}.</p></div>` : ''}
<div class="box"><h3>${S.quote ? 'Free quotes' : 'Questions?'}</h3><p>${callWord} <a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? ` or email <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}.</p></div></div></div></section>
${menuBlock}
${strip}`));

// ABOUT
fs.writeFileSync(path.join(OUT, 'about.html'), shell('about.html', `About | ${logo}`, metaDesc, `
${pageHead('About', S.about?.title || `About ${logo}`)}
<section class="sec"><div class="wrap two top"><div>${(S.about?.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('')}${checks}</div>
${pic(3) ? `<figure class="pic"><img src="${pic(3)}" alt="${esc(logo)}" loading="lazy"></figure>` : ''}</div></section>
${S.values?.length ? `<section class="sec alt"><div class="wrap"><h2>What we stand for</h2><ul class="svc">${svcItems(S.values, false)}</ul></div></section>` : ''}
${reviewsBlock}${strip}`));

// CONTACT
const mapQ = encodeURIComponent(S.address ? `${S.name}, ${S.address}` : where);
fs.writeFileSync(path.join(OUT, 'contact.html'), shell('contact.html', `Contact | ${logo}`, metaDesc, `
${pageHead('Contact', S.contactTitle || `Contact ${logo}`, S.contactIntro)}
<section class="sec"><div class="wrap two top"><dl class="facts">
<div><dt>Phone</dt><dd><a class="big" href="${tel(S.phone)}">${esc(S.phone)}</a>${textOk ? '<br><span class="muted">Call or text</span>' : ''}${S.phoneAlt ? `<br>${esc(S.phoneAlt)}` : ''}</dd></div>
${S.email ? `<div><dt>Email</dt><dd>${[S.email, ...(S.otherEmails || [])].map((e) => `<a href="mailto:${esc(e)}">${esc(e)}</a>`).join('<br>')}</dd></div>` : ''}
<div><dt>${S.address ? 'Address' : 'Service area'}</dt><dd>${esc(S.address || (S.areas?.length ? listJoin(S.areas) : where))}${S.address ? `<br><a href="https://www.google.com/maps/search/?api=1&amp;query=${mapQ}">Get directions</a>` : ''}</dd></div>
${hoursRows ? `<div><dt>Hours</dt><dd><table class="hours">${hoursRows}</table>${S.hoursNote ? `<p class="muted" style="margin:8px 0 0">${esc(S.hoursNote)}</p>` : ''}</dd></div>` : ''}
</dl><iframe class="map" loading="lazy" title="Map of ${esc(S.address ? S.name : where)}" src="https://www.google.com/maps?q=${mapQ}&amp;output=embed"></iframe></div></section>`));

console.log('built', OUT, fs.readdirSync(OUT));
