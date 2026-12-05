// Frozen original design ("design": 1). Every lead emailed before the 2026-12-02 redesign uses it, so a buyer's finished
// site matches the preview they saw. Don't change it. Usage: node outreach/build_v1.mjs <lead-slug> [--live]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ME } from './lib/me.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'leads', slug, 'site.json'), 'utf8'));
// --live builds the finished version the owner gets (no preview banner, visible to Google) into sites/<slug>-live.
const LIVE = process.argv.includes('--live');
const OUT = path.join(ROOT, 'sites', LIVE ? `${slug}-live` : slug);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });

// Download images so the preview never hot-links the old site; crop baked-in text away,
// shrink to 1600px and re-encode as JPEG so pages stay light on phones (and on Netlify bandwidth).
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
// No photos of their own? Use free stock photos for their trade (lib/stock.json), rotated per business.
const STOCK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'stock_v1.json'), 'utf8'));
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
const hero = imgs[0];

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tel = (p) => 'tel:+1' + p.replace(/\D/g, '').slice(-10);
// A photo, or for businesses with no usable photos a colored panel with real facts instead of stock images.
const photo = (src, alt, i, [title, text]) => src
  ? `<div class="ph"><img src="${src}" alt="${esc(alt)}" loading="lazy"></div>`
  : `<div class="ph panel v${i % 3}"><div><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`;
const where = S.address || `${S.city}, ${S.state || 'MA'}`;
// Logo badge: a short all-caps first word (AVJ, JC, 3B, L.C) or the initials of the first two words.
const words = S.name.replace(/&/g, ' ').split(/\s+/).filter((w) => w && !/^(llc|inc|co|the|and|of)\.?$/i.test(w));
const firstAlnum = (words[0] || '').replace(/[^A-Za-z0-9]/g, '');
const initials = /^[A-Z0-9]{2,3}$/.test(firstAlnum) ? firstAlnum : words.slice(0, 2).map((w) => (w.replace(/[^A-Za-z0-9]/g, '')[0] || '').toUpperCase()).join('');
const CHECK = '<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
const steps = S.steps === false ? null : (S.steps || [
  ['Call or text', `Reach us at ${S.phone}${S.email ? ' or by email' : ''}.`],
  ['Tell us what you need', 'Describe the job. Photos help us give you a quick answer.'],
  ['We take care of it', "We'll set a time that works for you and get it done right."],
]);
const pages = [['index.html', 'Home'], ['services.html', S.servicesLabel || 'Services'], ['about.html', 'About'], ['contact.html', 'Contact']];

const css = `
:root{--accent:${S.accent || '#1f5f3f'};--accent-2:${S.accent2 || '#c9822b'};--ink:#1b1f1d;--muted:#5b625e;--bg:#fbfaf7;--card:#fff;--line:#e6e2da;--r:14px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:17px/1.6 'Inter',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink);background:var(--bg)}
img{max-width:100%;display:block}a{color:var(--accent)}
.wrap{max-width:1140px;margin:0 auto;padding:0 20px}
.pv{background:#111;color:#eee;font-size:13px;text-align:center;padding:8px 16px}.pv a{color:#ffd27a}
header{position:sticky;top:0;z-index:10;background:rgba(251,250,247,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.nav{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:68px}
.brand{font:700 20px/1.1 'Fraunces',Georgia,serif;color:var(--ink);text-decoration:none}.brand small{display:block;font:500 12px 'Inter',sans-serif;color:var(--muted);letter-spacing:.04em;text-transform:uppercase;margin-top:3px}
.links{display:flex;gap:22px;align-items:center}.links a{color:var(--ink);text-decoration:none;font-weight:500;font-size:15px}.links a.on{color:var(--accent)}.links .btn{display:none}
.btn{display:inline-flex;align-items:center;gap:8px;background:var(--accent);color:#fff!important;padding:12px 20px;border-radius:999px;font-weight:600;text-decoration:none;border:0;font-size:15px;white-space:nowrap}
.btn.alt{background:transparent;color:var(--ink)!important;box-shadow:inset 0 0 0 2px currentColor}
.btn.light{background:#fff;color:var(--ink)!important}
.menu{display:none;background:none;border:0;font-size:26px;cursor:pointer;color:var(--ink)}
.hero{position:relative;color:#fff;background:#222 center/cover no-repeat;min-height:min(78vh,640px);display:flex;align-items:flex-end}
.hero:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.72))}
.hero .wrap{position:relative;padding-top:120px;padding-bottom:64px}
.eyebrow{display:inline-block;font-size:13px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--accent-2);margin-bottom:10px}
.hero .eyebrow{color:#ffd27a}
h1,h2,h3{font-family:'Fraunces',Georgia,serif;line-height:1.12;margin:0 0 14px}
h1{font-size:clamp(36px,6vw,64px);max-width:16ch}h2{font-size:clamp(28px,4vw,42px)}h3{font-size:22px}
.lead{font-size:clamp(17px,2vw,20px);max-width:60ch;opacity:.95}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:26px}
section{padding:80px 0}.alt-bg{background:#f1eee7}
.grid{display:grid;gap:22px}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:repeat(2,1fr)}.g4{grid-template-columns:repeat(4,1fr)}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:26px}
.card p{color:var(--muted);margin:0}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:-44px;position:relative;z-index:2}
.stat{background:#fff;border-radius:var(--r);padding:20px;box-shadow:0 10px 30px rgba(0,0,0,.08);text-align:center}
.stat b{display:block;font:700 clamp(22px,6vw,30px) 'Fraunces',serif;color:var(--accent)}.stat span{font-size:14px;color:var(--muted)}
.split{display:grid;grid-template-columns:1.1fr 1fr;gap:48px;align-items:center}
.ph{border-radius:var(--r);overflow:hidden;aspect-ratio:4/3;background:#ddd}.ph img{width:100%;height:100%;object-fit:cover}
.tags{display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:14px 0 0;list-style:none}.tags li{background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 14px;font-size:14px}
.quote{font:500 19px/1.5 'Fraunces',serif}.quote footer{font:600 14px 'Inter',sans-serif;color:var(--muted);margin-top:12px}
.stars{color:#e3a008;letter-spacing:2px}
.band{background:var(--accent);color:#fff;border-radius:22px;padding:48px;display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap}
.band h2{margin:0}
.page-head{padding:64px 0 24px}.page-head p{color:var(--muted);max-width:62ch}
.svc h3{display:flex;gap:10px;align-items:center}.svc ul{margin:12px 0 0;padding-left:20px;color:var(--muted)}
.hours{width:100%;border-collapse:collapse}.hours td{padding:9px 0;border-bottom:1px solid var(--line)}.hours td:last-child{text-align:right;font-weight:600}
.map{border:0;width:100%;height:100%;min-height:340px;border-radius:var(--r)}
.note{background:#fff7e6;border:1px solid #f1d9a6;border-radius:var(--r);padding:16px 20px}
footer.site{background:#161a18;color:#c9cec9;padding:56px 0 30px;font-size:15px}footer.site a{color:#fff;text-decoration:none}
footer.site .grid{grid-template-columns:2fr 1fr 1fr}footer.site h4{color:#fff;margin:0 0 12px;font-size:15px}
.fine{border-top:1px solid #2c322f;margin-top:36px;padding-top:20px;font-size:13px;color:#8b928d}
.callbar{display:none}
.rv{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
.hero.noimg{background:radial-gradient(900px 420px at 85% 0%,rgba(255,255,255,.16),transparent 60%),linear-gradient(135deg,var(--accent),#0f1311)}
.panel{display:flex;align-items:flex-end;padding:30px;color:#fff;background:linear-gradient(135deg,var(--accent),#151a17)}
.panel.v1{background:radial-gradient(500px 300px at 90% 10%,rgba(255,255,255,.18),transparent 60%),linear-gradient(160deg,var(--accent-2),var(--accent))}
.panel.v2{background:linear-gradient(200deg,#1b1f1d,var(--accent))}
.panel b{display:block;font:700 clamp(24px,3vw,34px)/1.1 'Fraunces',Georgia,serif;margin-bottom:8px}.panel span{opacity:.88;font-size:15px}
.brand{display:flex;align-items:center;gap:12px}.mark{flex:none;width:42px;height:42px;border-radius:12px;background:var(--accent);color:#fff;display:grid;place-items:center;font:700 15px/1 'Inter',sans-serif;letter-spacing:.02em}
.ic{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%;background:color-mix(in srgb,var(--accent) 13%,#fff);color:var(--accent);flex:none}
.hl .ic{width:44px;height:44px;margin-bottom:14px}
.card{transition:transform .2s,box-shadow .2s}.card:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(0,0,0,.07)}
.num{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--accent);color:#fff;font:700 17px 'Inter',sans-serif;margin-bottom:14px}
.banner{height:clamp(200px,28vw,320px);border-radius:var(--r);background:#ddd center/cover no-repeat;margin-bottom:10px}
@media (max-width:900px){.g3,.g4{grid-template-columns:1fr 1fr}.split{grid-template-columns:1fr}.stats{grid-template-columns:1fr 1fr}footer.site .grid{grid-template-columns:1fr}}
@media (max-width:720px){
 .links{display:none;position:absolute;left:0;right:0;top:100%;flex-direction:column;align-items:stretch;background:var(--bg);padding:12px 20px 20px;border-bottom:1px solid var(--line);gap:4px}
 .links.open{display:flex}.links a{padding:10px 0}.menu{display:block}.nav>.btn{display:none}.links .btn{display:inline-flex;justify-content:center;margin-top:8px}
 .g2,.g3,.g4{grid-template-columns:1fr}section{padding:56px 0}.band{padding:30px}
 .callbar{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:20;gap:8px;padding:10px 12px;background:#fff;border-top:1px solid var(--line)}.callbar .btn{flex:1;justify-content:center}
 body{padding-bottom:70px}.hero{min-height:520px}
}`;
fs.writeFileSync(path.join(OUT, 'style.css'), css);
if (LIVE) fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\n');

const banner = LIVE ? '' : `<div class="pv">Website preview made for ${esc(S.name)} by ${esc(ME.name || 'an independent web designer')}. Not the official site.${S.oldUrl ? ` <a href="${esc(S.oldUrl)}">Current site</a>` : ''}${ME.phone ? ` · Like it? Call or text ${esc(ME.first)} at <a href="${tel(ME.phone)}">${esc(ME.phone)}</a>` : ''}</div>`;

function shell(file, title, body) {
  const nav = pages.map(([f, l]) => `<a href="${f}"${f === file ? ' class="on"' : ''}>${esc(l)}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(S.metaDescription || S.tagline)}">${LIVE ? '' : '<meta name="robots" content="noindex,nofollow">'}
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css"></head><body>
${banner}
<header><div class="wrap nav"><a class="brand" href="index.html"><span class="mark">${esc(initials)}</span><span>${esc(S.name)}<small>${esc(S.subtitle || S.city + ', ' + (S.state || 'MA'))}</small></span></a>
<nav class="links" id="nav">${nav}<a class="btn" href="${tel(S.phone)}">Call ${esc(S.phone)}</a></nav>
<a class="btn" href="${tel(S.phone)}">Call ${esc(S.phone)}</a><button class="menu" aria-label="Menu" onclick="document.getElementById('nav').classList.toggle('open')">&#9776;</button></div></header>
<main>${body}</main>
<footer class="site"><div class="wrap"><div class="grid">
<div><div class="brand" style="color:#fff">${esc(S.name)}</div><p>${esc(S.footerBlurb || S.tagline)}</p></div>
<div><h4>${S.address ? 'Visit' : 'Contact'}</h4>${esc(where)}<br><a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? `<br><a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}</div>
<div><h4>Pages</h4>${pages.map(([f, l]) => `<a href="${f}">${esc(l)}</a>`).join('<br>')}</div></div>
<div class="fine">© ${new Date().getFullYear()} ${esc(S.name)}${LIVE ? '' : ` · Preview concept, not yet live${usingStock ? ' · Photos are stock placeholders' : ''}`}</div></div></footer>
<div class="callbar"><a class="btn" href="${tel(S.phone)}">Call</a><a class="btn alt" href="contact.html">${S.address ? 'Directions' : 'Contact'}</a></div>
</body></html>`;
}

const bandHtml = `<section><div class="wrap"><div class="band"><div><h2>${esc(S.ctaTitle || 'Ready when you are.')}</h2><p style="margin:6px 0 0;opacity:.9">${esc(S.ctaText || '')}</p></div><div class="cta" style="margin:0"><a class="btn light" href="${tel(S.phone)}">Call ${esc(S.phone)}</a><a class="btn alt" style="color:#fff!important" href="contact.html">Contact us</a></div></div></div></section>`;
const reviewsHtml = S.reviews?.length ? `<section class="alt-bg"><div class="wrap"><span class="eyebrow">What customers say</span><h2>${S.stars ? `<span class="stars">${'★'.repeat(S.stars)}</span> ` : ''}${esc(S.rating || 'Kind words')}</h2>
<div class="grid rv" style="margin-top:28px">${S.reviews.map((r) => `<blockquote class="card quote" style="margin:0">“${esc(r.text)}”<footer>${esc(r.author)}</footer></blockquote>`).join('')}</div></div></section>` : '';

// HOME
fs.writeFileSync(path.join(OUT, 'index.html'), shell('index.html', `${S.name} | ${S.tagline}`, `
<section class="hero${hero ? '' : ' noimg'}" style="${hero ? `background-image:url('${hero}');` : ''}padding:0"><div class="wrap"><span class="eyebrow">${esc(S.eyebrow || '')}</span><h1>${esc(S.headline)}</h1><p class="lead">${esc(S.intro)}</p>
<div class="cta"><a class="btn" href="${tel(S.phone)}">Call ${esc(S.phone)}</a><a class="btn light" href="services.html">${esc(S.heroSecondary || 'See what we do')}</a></div></div></section>
${S.stats ? `<div class="wrap"><div class="stats">${S.stats.map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div></div>` : ''}
<section><div class="wrap"><span class="eyebrow">${esc(S.highlightsEyebrow || 'Why locals choose us')}</span><h2>${esc(S.highlightsTitle)}</h2>
<div class="grid g3" style="margin-top:28px">${S.highlights.map((h) => `<div class="card hl">${CHECK}<h3>${esc(h.title)}</h3><p>${esc(h.text)}</p></div>`).join('')}</div></div></section>
<section class="alt-bg"><div class="wrap split"><div><span class="eyebrow">${esc(S.servicesLabel || 'Services')}</span><h2>${esc(S.servicesTitle)}</h2><p>${esc(S.servicesIntro)}</p>
<ul class="tags">${S.services.map((s) => `<li>${esc(s.title)}</li>`).join('')}</ul><div class="cta"><a class="btn" href="services.html">${esc(S.servicesLabel || 'All services')}</a></div></div>
${photo(imgs[1] || hero, S.name, 1, ['Call ' + S.phone, S.hoursShort || S.subtitle || ''])}</div></section>
${steps ? `<section><div class="wrap"><span class="eyebrow">How it works</span><h2>${esc(S.stepsTitle || 'Getting started is easy')}</h2><div class="grid g3" style="margin-top:28px">${steps.map(([t, d], i) => `<div class="card"><span class="num">${i + 1}</span><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div></div></section>` : ''}
${S.feature ? `<section><div class="wrap split">${photo(imgs[2] || hero, S.feature.title, 2, [S.feature.title, S.feature.eyebrow || ''])}<div><span class="eyebrow">${esc(S.feature.eyebrow || '')}</span><h2>${esc(S.feature.title)}</h2><p>${esc(S.feature.text)}</p>${S.feature.link ? `<div class="cta"><a class="btn alt" href="${S.feature.link[1]}">${esc(S.feature.link[0])}</a></div>` : ''}</div></div></section>` : ''}
${reviewsHtml}${bandHtml}`));

// SERVICES
fs.writeFileSync(path.join(OUT, 'services.html'), shell('services.html', `${S.servicesLabel || 'Services'} | ${S.name}`, `
<div class="wrap page-head"><span class="eyebrow">${esc(S.servicesLabel || 'Services')}</span><h1>${esc(S.servicesTitle)}</h1><p>${esc(S.servicesIntro)}</p></div>
${imgs[2] || imgs[1] ? `<div class="wrap"><div class="banner" style="background-image:url('${imgs[2] || imgs[1]}')" role="img" aria-label="${esc(S.name)}"></div></div>` : ''}
<section style="padding-top:20px"><div class="wrap grid g2">${S.services.map((s) => `<div class="card svc"><h3>${CHECK}${esc(s.title)}</h3><p>${esc(s.text)}</p>${s.items ? `<ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}</div>`).join('')}</div></section>
${S.areas ? `<section class="alt-bg"><div class="wrap"><span class="eyebrow">Service area</span><h2>${esc(S.areasTitle || 'Where we work')}</h2><ul class="tags">${S.areas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div></section>` : ''}
${S.brands ? `<section><div class="wrap"><span class="eyebrow">Brands we carry</span><h2>Trusted names, in stock or on order</h2><ul class="tags">${S.brands.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div></section>` : ''}
${bandHtml}`));

// ABOUT
fs.writeFileSync(path.join(OUT, 'about.html'), shell('about.html', `About | ${S.name}`, `
<div class="wrap page-head"><span class="eyebrow">Our story</span><h1>${esc(S.about.title)}</h1></div>
<section style="padding-top:20px"><div class="wrap split"><div>${S.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</div>${photo(imgs[3] || imgs[1] || hero, S.name, 0, [S.name, S.subtitle || ''])}</div></section>
${S.values ? `<section class="alt-bg"><div class="wrap"><h2>What we stand for</h2><div class="grid g3" style="margin-top:24px">${S.values.map((h) => `<div class="card"><h3>${esc(h.title)}</h3><p>${esc(h.text)}</p></div>`).join('')}</div></div></section>` : ''}
${reviewsHtml}${bandHtml}`));

// CONTACT
const mapQ = encodeURIComponent(S.address ? `${S.name}, ${S.address}` : where);
fs.writeFileSync(path.join(OUT, 'contact.html'), shell('contact.html', `Contact | ${S.name}`, `
<div class="wrap page-head"><span class="eyebrow">Contact</span><h1>${esc(S.contactTitle || 'Come see us, or give us a call.')}</h1><p>${esc(S.contactIntro || '')}</p></div>
<section style="padding-top:20px"><div class="wrap split" style="align-items:stretch"><div class="grid" style="align-content:start">
<div class="card"><h3>Call</h3><p><a href="${tel(S.phone)}" style="font-size:22px;font-weight:600">${esc(S.phone)}</a>${S.phoneAlt ? `<br>${esc(S.phoneAlt)}` : ''}</p></div>
${S.email ? `<div class="card"><h3>Email</h3><p>${[S.email, ...(S.otherEmails || [])].map((e) => `<a href="mailto:${esc(e)}">${esc(e)}</a>`).join('<br>')}</p></div>` : ''}
<div class="card"><h3>${S.address ? 'Address' : 'Service area'}</h3><p>${esc(S.address || (S.areas ? S.areas.join(', ') : where))}${S.address ? `<br><a href="https://www.google.com/maps/search/?api=1&query=${mapQ}">Get directions →</a>` : ''}</p></div>
${S.hours?.length ? `<div class="card"><h3>Hours</h3><table class="hours">${S.hours.map(([d, h]) => `<tr><td>${esc(d)}</td><td>${esc(h)}</td></tr>`).join('')}</table>${S.hoursNote ? `<p class="note" style="margin-top:14px">${esc(S.hoursNote)}</p>` : ''}</div>` : ''}
</div><iframe class="map" loading="lazy" title="Map" src="https://www.google.com/maps?q=${mapQ}&output=embed"></iframe></div></section>`));

console.log('built', OUT, fs.readdirSync(OUT));
