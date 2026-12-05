// Usage: node outreach/build_v5.mjs <lead-slug> [--live]   (build.mjs calls this for site.json "design": 5)
// Design 5 (since 2026-12-04): design 4's features, reworked with the Impeccable design guidelines so no two sites look alike.
// - Each business gets its own combination, picked from its slug so a rebuild always looks the same: a type pairing (three
//   or four per kind of business), a light, warm or dark surface, a corner style, one of several hero compositions, a
//   services layout (editorial rows, a list that shows a photo as you hover, or a bento grid), a gallery (masonry or a
//   swipeable film strip) and a review layout (carousel or wall).
// - Colors from their own photos; live "Open now"; count-up numbers; lightbox; menu tabs and search; FAQ; map.
// - One authored motion moment per page (the hero), photos that wipe in as they arrive, no eyebrow labels, drawn icons,
//   themed selection, focus rings, scrollbars and tabular numbers. Reduced motion turns it all off.
// - site.json "look" can pin any choice: {"type":0-3,"theme":"light|warm|dark","hero":"full|band|frame|split","svc":"rows|index|bento",
//   "gal":"masonry|strip","rv":"carousel|wall","r":"<px>"}.
// Every word comes from site.json (the business's own facts); nothing is invented here.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ME } from './lib/me.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'leads', slug, 'site.json'), 'utf8'));
const WOW = !!S.wow || !!S.future;
// FUTURE: a dark, glowing, futuristic look (aurora backdrop, glass cards, gradient type and buttons, cursor light).
const FUTURE = !!S.future;
if (/@invalid$/i.test(S.email || '')) delete S.email;
// siteEmail: the public address on their own site, shown on the new site without touching the pitch fields.
if (S.siteEmail) S.email = S.siteEmail;
const LIVE = process.argv.includes('--live');
const OUT = path.join(ROOT, 'sites', LIVE ? `${slug}-live` : slug);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });

// ---------- photos ----------
// Each photo is downloaded (never hot-linked), saved at up to 1600px and as an 800px copy for grids, and its original size
// is recorded so the layout can tell a sharp photo from a small one.
const dims = [];
async function grab(spec, i) {
  const url = typeof spec === 'string' ? spec : spec?.url;
  if (!url) return null;
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null);
  if (!r?.ok) { console.warn('image failed', url, r?.status); return null; }
  const raw = path.join(OUT, 'img', `raw${i}`);
  fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  const c = (spec?.crop || []).map(Number);
  const crop = c.length === 4 ? `.crop((${c[0]},${c[1]},${c[0] + c[2]},${c[1] + c[3]}))` : '';
  try {
    const wh = execFileSync('python3', ['-I', '-c', `import sys
from PIL import Image, ImageOps
im=ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGB')${crop}
print(im.size[0],im.size[1])
a=im.copy(); a.thumbnail((1600,1600)); a.save(sys.argv[2],quality=82,optimize=True,progressive=True)
b=im.copy(); b.thumbnail((800,800)); b.save(sys.argv[3],quality=80,optimize=True,progressive=True)`,
    raw, path.join(OUT, 'img', `p${i}.jpg`), path.join(OUT, 'img', `p${i}s.jpg`)]).toString().trim().split(' ').map(Number);
    dims[i] = { w: wh[0], h: wh[1] };
  } catch { console.warn('image unreadable', url); return null; } finally { fs.rmSync(raw, { force: true }); }
  return `img/p${i}.jpg`;
}
const STOCK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'stock.json'), 'utf8'));
let sources = S.images || [];
// fillStock: only one or two usable photos of their own. Theirs go first (and take the hero); stock fills the rest.
const ownN = S.fillStock ? sources.length : 0;
const usingStock = (!sources.length || !!S.fillStock) && Array.isArray(STOCK[S.stock]);
if (usingStock) {
  const ids = STOCK[S.stock];
  const h = [...slug].reduce((a, c) => a + c.charCodeAt(0), 0);
  const heroId = ids[h % Math.min(2, ids.length)];
  const rest = ids.filter((x) => x !== heroId);
  const r = rest.length ? h % rest.length : 0;
  sources = [...(ownN ? sources : []), ...[heroId, ...rest.slice(r), ...rest.slice(0, r)].map((id) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`)].slice(0, Math.max(ownN + 5, 7));
}
const imgs = [];
for (const [i, u] of sources.entries()) imgs.push(await grab(u, i));
const ok = imgs.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
// Team headshots and before/after pairs from their site are downloaded too (never hot-linked); 800px copies are used.
const teamImg = [];
for (const [k, t] of (S.team || []).entries()) teamImg[k] = t.photo ? await grab(t.photo, `t${k}`) : null;
const baImg = [];
for (const [k, x] of (S.beforeAfter || []).entries()) { const a = await grab(x.before, `ba${k}`); const b = await grab(x.after, `bb${k}`); baImg[k] = a && b ? [a, b] : null; }
const small = (i) => imgs[i].replace(/\.jpg$/, 's.jpg');
const sharpWide = (i) => dims[i] && dims[i].w >= 1400 && dims[i].w >= dims[i].h * 1.2;
// Hero: the first sharp wide photo; otherwise the largest one, shown in a split layout at its own size.
const heroPool = ownN && ok.some((i) => i < ownN) ? ok.filter((i) => i < ownN) : ok;
const heroI = (Number.isInteger(S.heroIndex) && ok.includes(S.heroIndex) ? S.heroIndex : undefined) ?? heroPool.find(sharpWide) ?? [...heroPool].sort((a, b) => dims[b].w - dims[a].w)[0];
const SPLIT = heroI !== undefined && !sharpWide(heroI);
// aboutIndex: one of their photos (e.g. the family or team) kept for the About page only, shown uncropped.
const aboutI = Number.isInteger(S.aboutIndex) && ok.includes(S.aboutIndex) && S.aboutIndex !== heroI ? S.aboutIndex : undefined;
const others = ok.filter((i) => i !== heroI && i !== aboutI);
// No photo is used twice on a page: past the last one, a section simply goes without (its column closes up).
const pick = (n) => others[n];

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
const textOk = S.text ?? /\btext\b/i.test([S.ctaText, S.intro, ...(S.about?.paragraphs || [])].join(' '));
const callWord = textOk ? 'Call or text' : 'Call';
const callBtn = S.quote ? 'Call for a free quote' : `Call ${S.phone}`;
const reviews = S.reviews || [];
const MENU = S.menu?.length ? S.menu : null;
// Extra pages (site.json "pages": [{slug, title, nav, intro, sections, reviews, beforeAfter, gallery}]) hold everything else their
// old site had. The first two join the main menu; all of them are listed in the footer.
const EXTRA = (S.pages || []).map((x) => ({ ...x, file: `${x.slug}.html`, label: x.nav || x.title }));
const pages = [['index.html', 'Home'], ['services.html', MENU ? 'Menu' : 'Services'], ['about.html', 'About'], ...EXTRA.slice(0, 2).map((x) => [x.file, x.label]), ['contact.html', 'Contact']];
const blob = `${S.trade} ${S.stock || ''} ${S.name}`;
const KIND = S.kind4 || (MENU || /restaurant|pizz|cafe|café|bakery|deli|grill|diner|bistro|kitchen|tavern|pub\b|bar\b|sushi|taqueria|bbq|ice cream/i.test(blob) ? 'food'
  : /karate|martial|dojo|kung fu|taekwondo|tae kwon|jiu|mma|tang soo|kajukenbo|kenpo|kempo|boxing|krav/i.test(blob) ? 'dojo'
  : /law|attorney|legal|dental|dentist|dmd|orthodont|insurance|tax|account|cpa|chiro|medical|clinic|therap|financ/i.test(blob) ? 'office'
  : /barber/i.test(blob) ? 'barber'
  : /groom|salon|spa|nail|beauty|clean|maid|pet|florist|yoga|pilates|dance/i.test(blob) ? 'care' : 'trade');

// ---------- look ----------
// Every choice comes from a hash of the slug (salted per choice), so the same business always gets the same site and two
// businesses of the same kind rarely share a combination. site.json "look" pins any of them.
const LOOK = S.look || {};
const hash = (salt) => { let x = 2166136261; for (const c of `${slug}:${salt}`) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; } return x; };
const choose = (arr, salt) => arr[hash(salt) % arr.length];
const fam = (name, w) => `family=${name.replace(/ /g, '+')}${w ? `:wght@${w}` : ''}`;
const BODYW = '400;500;600;700';
const T = (head, hw, body, o = {}) => ({ head: `'${head}',${o.serif ? 'Georgia,serif' : "'Arial Narrow',system-ui,sans-serif"}`, hw: o.hw || hw || 700,
  body: `'${body}',system-ui,sans-serif`, css: `${fam(head, hw ? String(hw) : '')}&${fam(body, BODYW)}`, up: !!o.up, tr: o.tr ?? (o.up ? '.01em' : '-.02em') });
const TYPES = {
  food: [T('Fraunces', 600, 'Instrument Sans', { serif: 1 }), T('DM Serif Display', 0, 'DM Sans', { serif: 1, hw: 400 }), T('Young Serif', 0, 'Figtree', { serif: 1, hw: 400 })],
  dojo: [T('Oswald', 600, 'Barlow', { up: 1 }), T('Anton', 0, 'Work Sans', { up: 1, hw: 400, tr: '.02em' }), T('Saira Condensed', 700, 'Saira', { up: 1 })],
  office: [T('Newsreader', 500, 'Public Sans', { serif: 1, tr: '-.01em' }), T('Source Serif 4', 600, 'Source Sans 3', { serif: 1 }), T('Libre Caslon Text', 700, 'Karla', { serif: 1, tr: '-.01em' })],
  care: [T('Bricolage Grotesque', 700, 'Figtree'), T('Gloock', 0, 'Nunito Sans', { serif: 1, hw: 400, tr: '-.01em' }), T('Cormorant Garamond', 600, 'Jost', { serif: 1, tr: '-.01em' })],
  barber: [T('Big Shoulders Display', 800, 'Barlow', { up: 1, tr: '.02em' }), T('Anton', 0, 'Manrope', { up: 1, hw: 400, tr: '.02em' }), T('Playfair Display', 800, 'Manrope', { serif: 1 })],
  trade: [T('Archivo', 800, 'Public Sans'), T('Barlow Condensed', 700, 'Barlow', { up: 1 }), T('Space Grotesk', 700, 'Manrope'), T('Zilla Slab', 700, 'Karla', { serif: 1, tr: '-.01em' })],
}[KIND];
const TYPE = FUTURE ? T('Sora', 700, 'Inter', { tr: '-.045em' }) : TYPES[Number.isInteger(LOOK.type) ? LOOK.type % TYPES.length : hash('type') % TYPES.length];
// Light or dark comes from where the site is used, not taste: barbershops and dojos are evening places and can go dark;
// offices and groomers stay light. Warm is a paper tone for places that want to feel hand-made.
const THEME = FUTURE ? 'future' : LOOK.theme || choose({ food: ['warm', 'light', 'dark'], dojo: ['light', 'dark'], office: ['light', 'warm'], care: ['warm', 'light'], barber: ['dark', 'warm', 'dark'], trade: ['light', 'warm', 'light', 'dark'] }[KIND], 'theme');
TYPE.r = LOOK.r || choose({ food: ['14px', '4px', '22px'], dojo: ['2px', '6px'], office: ['4px', '10px'], care: ['18px', '28px', '10px'], barber: ['0px', '4px'], trade: ['2px', '6px', '10px'] }[KIND], 'radius');
const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
const lum = (c) => {
  const n = parseInt(c.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ink = (c) => (lum(c) > 0.33 ? '#15181b' : '#ffffff');
// Colors from their own photos: the strongest hue, as a deep brand color and a brighter button color.
let palette = null;
if (!usingStock && ok.length && !S.keepAccent) {
  try {
    palette = JSON.parse(execFileSync('python3', ['-I', '-c', `import sys,json,colorsys
from PIL import Image
hist={}; n=0
for f in sys.argv[1:]:
    im=Image.open(f).convert('RGB'); im.thumbnail((100,100))
    for r,g,b in im.getdata():
        n+=1
        h,l,s=colorsys.rgb_to_hls(r/255,g/255,b/255)
        if s<.28 or l<.12 or l>.88: continue
        k=int(h*36)%36; hist[k]=hist.get(k,0)+s*(1-abs(l-.5))
if sum(hist.values())<.02*n: print('null')
else:
    k=max(hist,key=hist.get); h=(k+.5)/36
    hx=lambda h,l,s:'#%02x%02x%02x'%tuple(round(v*255) for v in colorsys.hls_to_rgb(h,l,s))
    print(json.dumps([hx(h,.22,.5),hx(h,.47,.78)]))`, ...ok.slice(0, 8).map((i) => path.join(OUT, small(i)))]).toString());
  } catch { palette = null; }
}
// No usable colors in their photos and none given: a pairing for the kind of business, picked per business.
const PAIRS = {
  food: [['#5a2a1b', '#d9822b'], ['#23402f', '#c8553d'], ['#3b1f2b', '#e0a33a'], ['#1f3a3a', '#e2704a']],
  dojo: [['#1b1b1f', '#c62828'], ['#14213d', '#fca311'], ['#2b2d42', '#ef233c']],
  office: [['#1f3a5f', '#b5893b'], ['#233d33', '#a8763e'], ['#3a2e2a', '#b0803c'], ['#16324f', '#2f80c1']],
  care: [['#3d2f4f', '#d46a8c'], ['#24433d', '#e08e5b'], ['#4a3527', '#c9874b'], ['#1d3b4f', '#3fa69b']],
  barber: [['#151515', '#c9a227'], ['#1e2a38', '#c0392b'], ['#2a1d17', '#d08a3a']],
  trade: [['#1f3a5f', '#d9822b'], ['#1d3a2b', '#e2b33a'], ['#2a2f36', '#e4572e'], ['#3a1f1f', '#f0a202'], ['#0f3d4c', '#f2a541']],
}[KIND];
const pair = choose(PAIRS, 'pair');
const brand = palette ? palette[0] : hex(S.accent, pair[0]);
const cta = palette ? palette[1] : hex(S.accent2, pair[1]);

// ---------- layout choices ----------
const svcPhotos = [...new Set(others)].slice(0, 6);
const pickLayout = (key, opts) => (LOOK[key] && opts.includes(LOOK[key]) ? LOOK[key] : choose(opts, key));
const HERO = heroI === undefined ? 'band' : SPLIT ? 'split' : pickLayout('hero', ['full', 'band', 'frame']);
const SVC = pickLayout('svc', [
  'rows',
  ...(svcPhotos.length >= 3 && S.services.length >= 3 ? ['index'] : []),
  ...(svcPhotos.length && S.services.length >= 3 && S.services.length <= 7 ? ['bento'] : []),
]);
const GAL = pickLayout('gal', ['masonry', 'strip']);
const RV = pickLayout('rv', ['carousel', ...(reviews.length >= 3 ? ['wall'] : [])]);

const THEMES = {
  future: '--bg:#05060a;--surface:rgba(255,255,255,.045);--ink:#f3f5fa;--muted:#a3abbd;--line:rgba(255,255,255,.11);--soft:rgba(255,255,255,.025);--hi:color-mix(in srgb,var(--cta) 55%,#fff);--deep:#05060a',
  light: '--bg:#ffffff;--surface:#ffffff;--ink:#15171a;--muted:#59616a;--line:color-mix(in srgb,var(--brand) 10%,#e6e4e0);--soft:color-mix(in srgb,var(--brand) 6%,#fff);--hi:var(--brand);--deep:color-mix(in srgb,var(--brand) 30%,#0e0f11)',
  warm: '--bg:#f7f2ea;--surface:#fffcf7;--ink:#1d1915;--muted:#5f574e;--line:#e3d9cb;--soft:color-mix(in srgb,var(--brand) 7%,#f3ece1);--hi:var(--brand);--deep:color-mix(in srgb,var(--brand) 35%,#15110d)',
  dark: '--bg:color-mix(in srgb,var(--brand) 16%,#0c0d0f);--surface:color-mix(in srgb,var(--brand) 20%,#16181b);--ink:#f2efe9;--muted:#aeb1b5;--line:rgba(255,255,255,.12);--soft:color-mix(in srgb,var(--brand) 24%,#111214);--hi:color-mix(in srgb,var(--cta) 72%,#fff);--deep:color-mix(in srgb,var(--brand) 40%,#08090a)',
};
const css = `
:root{--brand:${brand};--brand-ink:${ink(brand)};--cta:${cta};--cta-ink:${ink(cta)};${THEMES[THEME]};
--r:${TYPE.r};--head:${TYPE.head};--body:${TYPE.body};--hw:${TYPE.hw};--tr:${TYPE.tr};--ease:cubic-bezier(.16,1,.3,1);
--shadow:0 1px 2px rgba(10,10,12,.06),0 12px 32px -8px rgba(10,10,12,.16);color-scheme:${THEME === 'dark' || THEME === 'future' ? 'dark' : 'light'}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:96px;scrollbar-color:color-mix(in srgb,var(--ink) 30%,transparent) var(--bg);accent-color:var(--cta)}
body{margin:0;font:400 17px/1.65 var(--body);color:var(--ink);background:var(--bg);caret-color:var(--cta)}
::selection{background:var(--cta);color:var(--cta-ink)}
img{max-width:100%;display:block;height:auto}
a{color:var(--hi);text-underline-offset:.2em;text-decoration-thickness:1px}
:focus-visible{outline:3px solid var(--cta);outline-offset:3px;border-radius:2px}
.wrap{max-width:1200px;margin:0 auto;padding:0 24px}
h1,h2,h3{font-family:var(--head);font-weight:var(--hw);line-height:1.04;margin:0 0 .4em;letter-spacing:var(--tr);text-wrap:balance}
h1{font-size:clamp(42px,6.4vw,88px)}h2{font-size:clamp(32px,4.2vw,54px)}h3{font-size:22px;line-height:1.2;letter-spacing:0}
${TYPE.up ? '.up h1,.up h2,.up .logo b,.up .ftr-name{text-transform:uppercase}' : ''}
p{margin:0 0 1em;text-wrap:pretty}
.num,.price,.hours,.mlist .it span:last-child,.stat b{font-variant-numeric:tabular-nums lining-nums}
.ico{width:20px;height:20px;flex:none}
.pv{background:#111;color:#ddd;font:14px/1.45 system-ui,sans-serif;text-align:center;padding:8px 16px}.pv a{color:#ffd27a}
.hdr{position:sticky;top:0;z-index:40;background:var(--bg);border-bottom:1px solid transparent;transition:border-color .3s,box-shadow .3s}
.hdr.scrolled{border-color:var(--line);box-shadow:0 8px 24px -12px rgba(0,0,0,.18)}
.nav{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:86px;transition:min-height .3s var(--ease)}.hdr.scrolled .nav{min-height:68px}
.logo{text-decoration:none;color:var(--ink);min-width:0}.logo b{display:block;font:var(--hw) 27px/1 var(--head);letter-spacing:var(--tr);color:var(--hi)}
.logo span{display:block;font-size:13.5px;color:var(--muted);margin-top:5px}
.links{display:flex;align-items:center;gap:clamp(16px,1.9vw,30px)}
.links a:not(.btn){color:var(--ink);text-decoration:none;font-weight:600;font-size:16px;white-space:nowrap;position:relative;padding:6px 0}
.links a:not(.btn):after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--cta);transform:scaleX(0);transform-origin:right;transition:transform .45s var(--ease)}
.links a:not(.btn):hover:after,.links a.on:after{transform:scaleX(1);transform-origin:left}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;padding:15px 26px;border-radius:var(--r);font:700 16px/1.2 var(--body);text-decoration:none!important;border:2px solid transparent;white-space:nowrap;cursor:pointer;
 transition:transform .35s var(--ease),box-shadow .35s var(--ease),background .25s,color .25s,border-color .25s}
.btn:hover{transform:translateY(-2px);box-shadow:0 14px 28px -10px color-mix(in srgb,var(--cta) 60%,#000)}.btn:active{transform:translateY(0) scale(.98);transition-duration:.08s}
.btn.cta{background:var(--cta);color:var(--cta-ink)!important;border-color:var(--cta)}
.btn.ghost{border-color:currentColor;color:#fff}.btn.ghost:hover{background:#fff;border-color:#fff;color:#111!important;box-shadow:none}
.btn.line{border-color:var(--hi);color:var(--hi)}.btn.line:hover{background:var(--hi);color:var(--bg)!important;box-shadow:none}
.btn svg{width:18px;height:18px;flex:none}
.burger{display:none;width:48px;height:48px;border:1px solid var(--line);border-radius:var(--r);background:var(--surface);cursor:pointer;position:relative}
.burger i,.burger i:before,.burger i:after{position:absolute;left:13px;width:20px;height:2px;background:var(--ink);border-radius:2px;transition:transform .3s var(--ease),top .3s var(--ease),opacity .2s;content:""}
.burger i{top:23px}.burger i:before{top:-7px;left:0}.burger i:after{top:7px;left:0}
.burger[aria-expanded=true] i{background:transparent}.burger[aria-expanded=true] i:before{top:0;transform:rotate(45deg)}.burger[aria-expanded=true] i:after{top:0;transform:rotate(-45deg)}
.pill{display:inline-flex;align-items:center;gap:9px;padding:7px 15px;border-radius:99px;font-size:14.5px;font-weight:600;background:rgba(0,0,0,.28);color:#fff;border:1px solid rgba(255,255,255,.3)}
.pill:before{content:"";width:9px;height:9px;border-radius:50%;background:#9aa3ad}.pill.open:before{background:#2ecc71;animation:pulse 2.4s infinite}.pill.closed:before{background:#e0533d}
.pill.dark{background:var(--surface);color:var(--ink);border-color:var(--line)}
@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(46,204,113,.55)}70%,100%{box-shadow:0 0 0 10px rgba(46,204,113,0)}}
.stars{display:inline-flex;gap:2px;color:#f5b400;vertical-align:-3px;margin-right:10px}.stars svg{width:17px;height:17px}

/* hero: one authored moment per composition */
.hero{position:relative;overflow:hidden}
.hero h1{margin:18px 0 .28em}.hero .lead{font-size:clamp(18px,1.9vw,21px);margin:0 0 32px;max-width:52ch}
.hero .row{display:flex;flex-wrap:wrap;gap:12px}.hero .proof{margin:28px 0 0;font-size:16px;display:flex;align-items:center;flex-wrap:wrap}
.hero.full{color:#fff;background:var(--deep);min-height:min(88vh,820px);display:flex;align-items:flex-end}
.hero.full .bg{position:absolute;inset:0;background:center/cover no-repeat}
.hero.full:before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(0deg,rgba(6,7,9,.9) 0%,rgba(6,7,9,.55) 42%,rgba(6,7,9,.08) 78%),linear-gradient(90deg,rgba(6,7,9,.45),transparent 70%)}
.hero.full .wrap{position:relative;z-index:2;width:100%;padding-top:140px;padding-bottom:clamp(56px,8vw,96px)}
.hero.full .hero-in{max-width:820px}.hero.full .lead{color:rgba(255,255,255,.9)}.hero.full .proof{color:rgba(255,255,255,.9)}
.hero.band{background:var(--bg);color:var(--ink)}
.hero.band .wrap.top{display:grid;grid-template-columns:1.35fr 1fr;gap:28px 64px;align-items:end;padding-top:clamp(48px,7vw,96px);padding-bottom:clamp(36px,5vw,56px)}
.hero.band h1{margin:16px 0 0;font-size:clamp(44px,7.4vw,104px)}.hero.band .lead{color:var(--muted)}.hero.band .proof{color:var(--muted)}
.hero.band .btn.ghost{color:var(--hi)}.hero.band .btn.ghost:hover{background:var(--hi);border-color:var(--hi);color:var(--bg)!important}
.hero.band .shot{margin:0 24px;border-radius:var(--r);overflow:hidden;aspect-ratio:21/9;max-height:72vh;position:relative}
.hero.band .shot img{width:100%;height:118%;object-fit:cover;position:absolute;top:-9%;left:0;will-change:transform}
.hero.frame{padding:14px 14px 0;background:var(--bg)}
.hero.frame .fr{position:relative;border-radius:calc(var(--r) + 8px);overflow:hidden;min-height:min(86vh,800px);display:flex;align-items:flex-end;background:var(--deep)}
.hero.frame .fr>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hero.frame .card-in{position:relative;z-index:2;margin:clamp(16px,3vw,40px);background:var(--surface);color:var(--ink);border-radius:var(--r);padding:clamp(26px,3.6vw,48px);max-width:640px;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}
.hero.frame h1{font-size:clamp(38px,5vw,68px);margin-top:14px}.hero.frame .lead{color:var(--muted);margin-bottom:26px}.hero.frame .proof{color:var(--muted);margin-top:22px}
.hero.frame .btn.ghost{color:var(--hi)}.hero.frame .btn.ghost:hover{background:var(--hi);border-color:var(--hi);color:var(--surface)!important}
.hero.split{color:#fff;background:var(--deep)}
.hero.split .wrap{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(30px,5vw,72px);align-items:center;padding-top:clamp(54px,7vw,96px);padding-bottom:clamp(60px,8vw,104px)}
.hero.split .lead,.hero.split .proof{color:rgba(255,255,255,.88)}
.stack{position:relative;padding:0 0 46px 46px}.stack img{border-radius:var(--r);box-shadow:0 28px 56px -16px rgba(0,0,0,.55);width:100%;max-height:560px;object-fit:cover}
.stack .b{position:absolute;left:0;bottom:0;width:44%;border:6px solid var(--deep);border-radius:var(--r)}
/* the moment: the photo opens, the headline rises line by line */
.js .hero .bg,.js .hero .shot,.js .hero .fr>img,.js .hero .stack>img:first-child{animation:open 1.5s var(--ease) both}
@keyframes open{from{clip-path:inset(12% 8% 12% 8% round var(--r));transform:scale(1.08);filter:saturate(.6)}to{clip-path:inset(0 0 0 0 round 0);transform:none;filter:none}}
.w{display:inline-block;overflow:hidden;vertical-align:top;padding:0 .04em .08em;margin:0 -.04em -.08em}.w>span{display:inline-block}
.js .hero h1 .w>span,.js .phead h1 .w>span{animation:rise 1.1s calc(var(--i) * 45ms) var(--ease) both}
.js .hero .lead,.js .hero .row,.js .hero .proof,.js .hero .pill{animation:fadein .9s .35s var(--ease) both}
@keyframes rise{from{transform:translateY(105%)}to{transform:none}}@keyframes fadein{from{opacity:0;filter:blur(6px)}to{opacity:1;filter:none}}

/* facts ribbon */
.band{border-bottom:1px solid var(--line);background:var(--bg)}
.band .wrap{display:flex;flex-wrap:wrap;align-items:center;gap:18px 0;padding-top:28px;padding-bottom:28px}
.stat{padding:0 36px;border-left:1px solid var(--line)}.stat:first-child{padding-left:0;border-left:0}
.stat b{display:block;font:var(--hw) clamp(30px,3.4vw,42px)/1 var(--head);color:var(--hi);letter-spacing:var(--tr)}.stat span{color:var(--muted);font-size:15px}
.ticks{list-style:none;margin:0 0 0 auto;padding:0;display:flex;flex-wrap:wrap;gap:10px 28px}
.ticks li,.checks li{position:relative;padding-left:28px;font-weight:500}
.ticks li:before,.checks li:before{content:"";position:absolute;left:3px;top:.42em;width:12px;height:7px;border-left:2.5px solid var(--cta);border-bottom:2.5px solid var(--cta);transform:rotate(-45deg)}

.sec{padding:clamp(72px,9vw,128px) 0}.sec.soft{background:var(--soft)}
.sec.dark{background:${THEME === 'dark' ? 'var(--surface)' : 'var(--deep)'};color:#ecebe8}.sec.dark h2{color:#fff}.sec.dark a{color:color-mix(in srgb,var(--cta) 70%,#fff)}
.two{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(32px,6vw,88px);align-items:center}.two.top{align-items:start}.two.flip>:first-child{order:2}
.two .lede{font-size:clamp(19px,1.8vw,21px);color:var(--ink)}.two p{color:var(--muted)}.two p.lede{color:var(--ink)}
.photo{margin:0;position:relative}.photo img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
.photo.tall img{aspect-ratio:4/5}
.photo.own img{aspect-ratio:auto}
figure:empty{display:none}.two:has(>figure:empty){grid-template-columns:minmax(0,760px)}
.checks{list-style:none;padding:0;margin:24px 0 28px}.checks li{margin:0 0 12px;color:var(--ink)}
.head-row{display:flex;justify-content:space-between;align-items:end;gap:12px 24px;flex-wrap:wrap;margin-bottom:clamp(30px,4vw,48px)}.head-row h2{margin:0}
.sec.dark .src{color:#b4b8bd}.head-row .src{color:var(--muted);margin:10px 0 0;font-size:16px}
.more{display:inline-flex;align-items:center;gap:8px;font-weight:700;text-decoration:none;color:var(--ink)}
.more:after{content:"";width:22px;height:2px;background:var(--cta);transition:width .45s var(--ease)}.more:hover:after{width:38px}
.sec.dark .more{color:#fff}
.ed{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:20px 64px;align-items:start}.ed p{color:var(--muted);max-width:68ch}.ed p.lede{color:var(--ink)}
.bas{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:22px}.ba{margin:0}.bas:has(>.ba:only-child){max-width:760px}
.bawrap{position:relative;border-radius:var(--r);overflow:hidden;aspect-ratio:4/3;background:var(--deep);user-select:none;touch-action:pan-y}
.bawrap img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.bef{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--p)) 0 0)}
.bawrap input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0}
.hd{position:absolute;top:0;bottom:0;left:var(--p);width:2px;margin-left:-1px;background:#fff;pointer-events:none;box-shadow:0 0 12px rgba(0,0,0,.4)}
.hd:after{content:"";position:absolute;top:50%;left:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:#fff;box-shadow:0 6px 18px rgba(0,0,0,.35);
 background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23111' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M9 6l-6 6 6 6M15 6l6 6-6 6'/%3E%3C/svg%3E");background-size:22px;background-repeat:no-repeat;background-position:center}
.bawrap:has(input:focus-visible) .hd:after{outline:3px solid var(--cta);outline-offset:2px}
.tag{position:absolute;top:12px;padding:4px 10px;border-radius:99px;background:rgba(0,0,0,.6);color:#fff;font-size:13px;font-weight:600;pointer-events:none}.tag.l{left:12px}.tag.r{right:12px}
.ba figcaption{margin-top:12px;color:var(--muted)}.ba figcaption b{color:var(--ink)}
.team{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.team li{display:grid;grid-template-columns:auto minmax(0,.8fr) minmax(0,1.4fr);gap:8px 40px;align-items:start;padding:28px 0;border-bottom:1px solid var(--line)}
.team img{width:88px;height:88px;border-radius:50%;object-fit:cover}.team li:not(:has(img)){grid-template-columns:minmax(0,.8fr) minmax(0,1.4fr)}
.team h3{margin:0;font-size:clamp(21px,2vw,26px)}.team .role{margin:4px 0 0;color:var(--hi);font-weight:600}.team p{margin:0;color:var(--muted)}
.price{font:700 19px var(--body);color:var(--hi);white-space:nowrap}

/* services: editorial rows */
.rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.rows li{border-bottom:1px solid var(--line)}
.rows .ri{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr) auto;gap:8px 40px;align-items:baseline;padding:26px 8px;color:inherit;text-decoration:none;position:relative;transition:padding .5s var(--ease),background .3s}
.rows h3{margin:0;font-size:clamp(22px,2.3vw,30px);letter-spacing:var(--tr)}.rows p{margin:0;color:var(--muted)}
.rows .go{width:22px;height:22px;color:var(--cta);opacity:0;transform:translateX(-10px);transition:transform .45s var(--ease),opacity .3s}
.rows a.ri:hover{padding-left:20px;background:var(--surface)}.rows a.ri:hover .go{opacity:1;transform:none}
.follow{position:fixed;left:0;top:0;z-index:30;width:300px;aspect-ratio:4/5;border-radius:var(--r);overflow:hidden;pointer-events:none;opacity:0;transform:translate3d(-50%,-50%,0) scale(.85);
 transition:opacity .3s,transform .5s var(--ease);box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}
.follow.on{opacity:1}.follow img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .35s}.follow img.on{opacity:1}
/* services: bento */
.bento{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(190px,auto);gap:14px}
.bento>*{border-radius:var(--r);padding:28px;background:var(--surface);border:1px solid var(--line);display:flex;flex-direction:column;justify-content:flex-end;text-decoration:none;color:inherit;position:relative;overflow:hidden;transition:border-color .3s}
.bento>a:hover{border-color:var(--cta)}
.bento h3{margin:0 0 6px}.bento p{margin:0;color:var(--muted)}.bento .price{margin-top:12px}
.bento .feat{grid-row:span 2;color:#fff;border:0;background:var(--deep)}.bento .feat img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform 1.2s var(--ease)}
.bento .feat:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(6,7,9,.85),rgba(6,7,9,0) 65%)}.bento .feat>div{position:relative;z-index:1}.bento .feat p{color:rgba(255,255,255,.88)}.bento .feat .price{color:#fff}
.bento .feat:hover img{transform:scale(1.05)}
.bento .wide{grid-column:span 2}.bento .accent{background:var(--brand);color:var(--brand-ink);border:0}.bento .accent p{color:inherit;opacity:.85}.bento .accent .price{color:inherit}

.svc details{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);margin-bottom:12px;transition:box-shadow .3s}
.svc details[open]{box-shadow:var(--shadow)}
.svc summary{list-style:none;cursor:pointer;padding:24px 60px 24px 26px;position:relative}.svc summary::-webkit-details-marker{display:none}
.svc summary h3{margin:0}.svc summary p{margin:6px 0 0;color:var(--muted)}
.svc summary .price{position:absolute;right:26px;top:24px}.svc.plain summary{padding-right:120px;cursor:default}
.svc .body{padding:0 26px 24px;color:var(--muted)}.svc .body ul{margin:0;padding-left:20px}
.pm{position:absolute;right:24px;top:30px;width:16px;height:16px}.pm:before,.pm:after{content:"";position:absolute;left:0;top:7px;width:16px;height:2px;background:var(--hi);transition:transform .45s var(--ease)}
.pm:after{transform:rotate(90deg)}details[open]>summary .pm:after{transform:rotate(0)}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px}
.tab{border:1px solid var(--line);background:var(--surface);border-radius:99px;padding:9px 18px;font:600 15px var(--body);cursor:pointer;color:var(--ink);text-decoration:none;transition:background .25s,color .25s,border-color .25s}
.tab:hover{border-color:var(--hi)}.tab[aria-selected=true],.tab.on{background:var(--hi);color:var(--bg);border-color:var(--hi)}
.mlist{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;column-gap:56px}
.mlist li{padding:18px 0;border-bottom:1px solid var(--line)}
.mlist .it{display:flex;align-items:baseline;gap:12px;font-weight:700;font-size:18px}.mlist .it i{flex:1;border-bottom:2px dotted color-mix(in srgb,var(--ink) 24%,transparent);transform:translateY(-4px)}
.mlist .it span:last-child{white-space:nowrap;color:var(--hi)}.mlist p{margin:3px 0 0;color:var(--muted);font-size:15.5px}
.msec{margin-bottom:60px}.msec h2{margin-bottom:6px}.msec .note{color:var(--muted);margin:0 0 10px}
.chips{position:sticky;top:68px;z-index:20;background:var(--bg);border-bottom:1px solid var(--line);padding:12px 0}
.chips .wrap{display:flex;gap:8px;align-items:center;overflow-x:auto;scrollbar-width:none}.chips .wrap::-webkit-scrollbar{display:none}
.chips a{flex:none}.chips input{flex:1 0 190px;min-width:190px;margin-left:auto;border:1px solid var(--line);border-radius:99px;padding:9px 16px;font:500 15px var(--body);background:var(--surface);color:var(--ink)}
.nores{display:none;color:var(--muted);font-size:18px;padding:20px 0}

/* gallery */
.gal{columns:3 260px;column-gap:14px}
.gal a{display:block;margin:0 0 14px;border-radius:var(--r);overflow:hidden;break-inside:avoid;position:relative;cursor:zoom-in}
.gal img,.strip img{width:100%;transition:transform .9s var(--ease),filter .5s}.gal a:hover img,.strip a:hover img{transform:scale(1.04)}
.strip{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:0 max(24px,calc((100vw - 1152px)/2));cursor:grab;overscroll-behavior-x:contain}
@media (pointer:fine){.strip{scroll-snap-type:none}}.strip::-webkit-scrollbar{display:none}.strip.drag{cursor:grabbing;scroll-snap-type:none}.strip.drag a{pointer-events:none}
.strip a{flex:none;height:clamp(260px,38vw,460px);border-radius:var(--r);overflow:hidden;scroll-snap-align:center}.strip img{height:100%;width:auto;max-width:none}
.snav{display:flex;gap:10px}
.rb{width:48px;height:48px;border-radius:50%;border:1px solid currentColor;background:none;color:inherit;flex:none;cursor:pointer;display:grid;place-items:center;transition:background .25s,color .25s}
.rb svg{width:20px;height:20px}.rb:hover{background:var(--ink);color:var(--bg)}.sec.dark .rb:hover{background:#fff;color:#111}
.lb{position:fixed;inset:0;z-index:100;background:rgba(8,9,11,.95);display:none;align-items:center;justify-content:center;touch-action:pan-y}
.lb.on{display:flex}.lb img{max-width:92vw;max-height:84vh;border-radius:6px;box-shadow:0 20px 60px rgba(0,0,0,.5);animation:lbin .5s var(--ease)}
@keyframes lbin{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
.lb button{position:absolute;background:rgba(255,255,255,.12);color:#fff;border:0;width:52px;height:52px;border-radius:50%;cursor:pointer;display:grid;place-items:center;transition:background .2s}
.lb button svg{width:22px;height:22px}.lb button:hover{background:rgba(255,255,255,.25)}.lb .x{top:18px;right:18px}.lb .p{left:18px}.lb .nx{right:18px}
.lb .ct{position:absolute;bottom:18px;left:0;right:0;text-align:center;color:#cfd3d8;font-size:14px;font-variant-numeric:tabular-nums}

/* reviews */
.rvs{position:relative;max-width:900px}
.rv{display:none;margin:0}.rv.on{display:block}.js .rv.on p{animation:fadein .7s var(--ease)}
.rv p{font:var(--hw) clamp(24px,2.8vw,34px)/1.32 var(--head);letter-spacing:var(--tr);text-transform:none;margin:0 0 20px}.rv footer{color:var(--muted);font-weight:600;display:flex;align-items:center}
.rv.long p{font-size:clamp(20px,2vw,25px);line-height:1.42}.sec.dark .rv footer{color:#b4b8bd}
.rvnav{display:flex;align-items:center;gap:10px;margin-top:30px}
.dots{display:flex;gap:8px;margin-left:10px}.dots button{width:9px;height:9px;padding:0;border:0;border-radius:9px;color:inherit;background:currentColor;opacity:.3;cursor:pointer;transition:width .45s var(--ease),opacity .3s}.dots button.on{opacity:1;width:26px}
html:not(.js) .rv{display:block;margin-bottom:30px}html:not(.js) .rvnav{display:none}
.wall{columns:3 280px;column-gap:18px}
.wall blockquote{break-inside:avoid;margin:0 0 18px;padding:28px;border-radius:var(--r);background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)}
.sec:not(.dark) .wall blockquote{background:var(--surface);border-color:var(--line)}
.wall p{font-size:18px;line-height:1.55;margin:0 0 16px}.wall footer{font-weight:600;opacity:.8;display:flex;align-items:center}
.wall blockquote:first-child p{font:var(--hw) clamp(22px,2.2vw,28px)/1.3 var(--head);letter-spacing:var(--tr);text-transform:none}

.faq details{border-bottom:1px solid var(--line);padding:20px 0}.faq details:first-of-type{border-top:1px solid var(--line)}
.faq summary{font-weight:700;font-size:18px;cursor:pointer;list-style:none;position:relative;padding-right:40px}.faq summary::-webkit-details-marker{display:none}
.faq summary .pm{right:4px;top:6px}.faq summary:hover{color:var(--hi)}
.faq details p{margin:10px 0 0;color:var(--muted)}.js .faq details[open] p{animation:fadein .5s var(--ease)}
.visit{display:grid;grid-template-columns:.9fr 1.1fr;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.visit .info{padding:clamp(28px,4vw,48px)}.visit .info h2{margin-bottom:16px}
.facts{margin:18px 0 24px}.facts div{display:grid;grid-template-columns:96px 1fr;gap:14px;padding:13px 0;border-top:1px solid var(--line)}
.facts dt{font-weight:700}.facts dd{margin:0;overflow-wrap:anywhere}.facts .big{font-size:22px;font-weight:700;text-decoration:none}
.hours{border-collapse:collapse;width:100%;max-width:380px}.hours td{padding:4px 8px 4px 0}.hours td+td{text-align:right;padding-right:0;white-space:nowrap}
.hours tr.today td{font-weight:700;color:var(--hi)}.hours tr.today td:first-child:after{content:" (today)";font-weight:500;color:var(--muted);font-size:14px}
.map{border:0;width:100%;height:100%;min-height:440px;display:block${THEME === 'dark' ? ';filter:invert(.9) hue-rotate(180deg) saturate(.6)' : ''}}
.copy{background:none;border:0;padding:0;font:600 14px var(--body);color:var(--hi);cursor:pointer;text-decoration:underline;text-underline-offset:.2em}
.cta-strip{background:var(--brand);color:var(--brand-ink)}
.cta-strip .wrap{display:flex;justify-content:space-between;align-items:center;gap:22px 36px;flex-wrap:wrap;padding-top:clamp(56px,7vw,88px);padding-bottom:clamp(56px,7vw,88px)}
.cta-strip h2{margin:0;font-size:clamp(32px,4.6vw,60px)}.cta-strip p{margin:10px 0 0;opacity:.88}
.cta-strip .btn.ghost{color:var(--brand-ink)}
.phead{background:var(--deep);color:#fff}
.phead .wrap{padding-top:clamp(56px,7vw,92px);padding-bottom:clamp(48px,6vw,72px)}.crumb{font-size:14px;opacity:.75;margin:0 0 14px}.crumb a{color:inherit}
.phead h1{font-size:clamp(40px,5.6vw,76px);margin:0}.phead .sub{margin:16px 0 0;max-width:60ch;opacity:.88;font-size:18px}
.box{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:26px}.box h3{margin-bottom:8px}.box p:last-child{margin:0}
.aside>*+*{margin-top:20px}
.contact-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-bottom:36px}
.contact-cards a{display:block;text-decoration:none;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:24px;transition:border-color .3s,transform .45s var(--ease)}
.contact-cards a:hover{border-color:var(--cta);transform:translateY(-3px)}.contact-cards b{display:block;font-size:20px;color:var(--hi);margin-top:4px;overflow-wrap:anywhere}.contact-cards span{color:var(--muted);font-size:15px}
.ftr{background:${THEME === 'dark' ? '#08090a' : '#111214'};color:#b9bfc6;font-size:15px}.ftr a{color:#fff;text-decoration:none}.ftr a:hover{text-decoration:underline}
.ftr-grid{display:grid;grid-template-columns:${EXTRA.length ? '1.3fr 1fr .8fr 1fr' : '1.4fr 1fr 1fr'};gap:36px;padding-top:64px;padding-bottom:40px}
.ftr-name{font:var(--hw) 28px/1.05 var(--head);letter-spacing:var(--tr);color:#fff;margin-bottom:12px}.ftr h4{margin:0 0 10px;color:#fff;font-size:15px}.ftr p{margin:0}
.ftr .hours td{padding:2px 8px 2px 0}.ftr .hours tr.today td{color:#fff}.ftr .hours tr.today td:first-child:after{color:#8b929a}
.fine{border-top:1px solid #262a30;padding-top:18px;padding-bottom:26px;font-size:13px;color:#8a9199}
.callbar{display:none}
${WOW ? `.prog{position:fixed;top:0;left:0;right:0;height:3px;background:var(--cta);transform-origin:0 50%;transform:scaleX(0);z-index:200;pointer-events:none}
.hero{position:relative;isolation:isolate}.hero:after{content:"";position:absolute;inset:0;pointer-events:none;z-index:-1;opacity:0;transition:opacity .6s;background:radial-gradient(520px circle at var(--mx,50%) var(--my,50%),color-mix(in srgb,var(--cta) 22%,transparent),transparent 70%)}.hero.lit:after{opacity:1}
.tilt{transform:perspective(900px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .5s var(--ease);will-change:transform}.tilt.tilting{transition:transform .08s linear}
.btn.cta{will-change:transform}
.ribbon{overflow:hidden;background:var(--cta);color:#fff;padding:18px 0;border-block:1px solid color-mix(in srgb,var(--cta) 60%,#000)}
.rb-t{display:flex;gap:28px;width:max-content;animation:rib 38s linear infinite;font:var(--hw) clamp(22px,3vw,34px)/1 var(--head);letter-spacing:var(--tr);white-space:nowrap}.rb-t i{font-style:normal;opacity:.6}.ribbon:hover .rb-t{animation-play-state:paused}
@keyframes rib{to{transform:translateX(-50%)}}
.planner{display:grid;grid-template-columns:1fr 340px;gap:36px;align-items:start}
.pg+.pg{margin-top:26px}.pg h3{margin-bottom:12px}.pchips{display:flex;flex-wrap:wrap;gap:10px}
.pchip{display:inline-flex;align-items:center;gap:10px;padding:12px 16px;border-radius:999px;border:1.5px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-size:16px;cursor:pointer;transition:transform .25s var(--ease),border-color .25s,background .25s,color .25s}
.pchip b{font-weight:600;color:var(--muted);transition:color .25s}.pchip:hover{border-color:var(--cta);transform:translateY(-2px)}
.pchip[aria-pressed=true]{background:var(--cta);border-color:var(--cta);color:#fff}.pchip[aria-pressed=true] b{color:#fff}
.pchip[aria-pressed=true]:before{content:"✓";font-weight:700}
.plan-sum{position:sticky;top:110px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:26px;box-shadow:0 18px 50px -28px rgba(0,0,0,.35)}
.ps-k{margin:0;color:var(--muted);font-size:14px;text-transform:uppercase;letter-spacing:.08em}.ps-n{margin:6px 0 0;font-size:16px}
.ps-t{margin:4px 0 14px;font:var(--hw) clamp(38px,5vw,52px)/1.05 var(--head);color:var(--hi);transform-origin:0 50%;transition:transform .3s var(--ease)}.ps-t.pop{transform:scale(1.06)}
.ps-l{list-style:none;margin:0 0 18px;padding:0;font-size:15px;color:var(--muted)}.ps-l li{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px dashed var(--line)}.ps-l li span+span{white-space:nowrap}
.plan-sum .btn{width:100%;justify-content:center}.ps-clear{margin-top:10px;background:none;border:0;color:var(--muted);text-decoration:underline;cursor:pointer;font:inherit;font-size:14px}
.ps-note{margin:14px 0 0;font-size:13px;color:var(--muted)}
@media (max-width:900px){.planner{grid-template-columns:1fr}.plan-sum{position:static}}` : ''}
${FUTURE ? `
/* ---------- future look ---------- */
:root{--cta2:${hex(S.accent3, '#7c3aed')};--cta-ink:#fff;--brand-ink:#fff;--glow:color-mix(in srgb,var(--cta) 55%,transparent)}
html{background:#05060a}
body{background:transparent;position:relative;isolation:isolate}
body:before{content:"";position:fixed;inset:-25vmax;z-index:-2;pointer-events:none;background:radial-gradient(38vmax 38vmax at 18% 22%,color-mix(in srgb,var(--cta) 30%,transparent),transparent 62%),radial-gradient(36vmax 36vmax at 82% 28%,color-mix(in srgb,var(--cta2) 30%,transparent),transparent 62%),radial-gradient(44vmax 44vmax at 50% 92%,color-mix(in srgb,var(--cta2) 18%,transparent),transparent 64%);filter:blur(30px);animation:aur 26s ease-in-out infinite alternate}
body:after{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:72px 72px;-webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 0%,#000 20%,transparent 80%);mask-image:radial-gradient(ellipse 80% 60% at 50% 0%,#000 20%,transparent 80%)}
@keyframes aur{50%{transform:translate3d(5vmax,-3vmax,0) rotate(6deg) scale(1.06)}100%{transform:translate3d(-4vmax,4vmax,0) rotate(-5deg) scale(1.1)}}
.hero.band,.hero.frame,.band,.hero.split,.phead{background:transparent}
.hdr{background:rgba(5,6,10,.55);-webkit-backdrop-filter:blur(18px) saturate(1.5);backdrop-filter:blur(18px) saturate(1.5)}
.hdr.scrolled{border-color:rgba(255,255,255,.08);box-shadow:0 10px 40px -20px rgba(0,0,0,.8)}
.chips,.callbar{background:rgba(5,6,10,.78);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
.links{}
@media (max-width:960px){.links{background:rgba(5,6,10,.95)!important}}
.sec.soft{background:linear-gradient(180deg,transparent,rgba(255,255,255,.025) 20%,rgba(255,255,255,.025) 80%,transparent)}
h1{color:#fff!important}
h1 .w:nth-last-child(-n+2)>span{background:linear-gradient(100deg,var(--hi),color-mix(in srgb,var(--cta2) 70%,#fff));-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;padding-bottom:.08em}
.logo b,.ftr-name{background:linear-gradient(100deg,#fff 0%,#fff 40%,var(--hi) 70%,color-mix(in srgb,var(--cta2) 60%,#fff) 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;-webkit-text-fill-color:transparent;animation:shine 9s ease-in-out infinite alternate}
@keyframes shine{to{background-position:100% 0}}
h2{letter-spacing:-.04em}
.btn.cta{background:linear-gradient(120deg,var(--cta),var(--cta2));border:0;padding:17px 28px;color:#fff!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),0 10px 40px -12px var(--glow)}
.btn.cta:hover{box-shadow:inset 0 0 0 1px rgba(255,255,255,.3),0 0 34px -4px var(--glow),0 0 80px -20px color-mix(in srgb,var(--cta2) 70%,transparent)}
.btn.line,.btn.ghost{border:1px solid rgba(255,255,255,.22);color:#fff;background:rgba(255,255,255,.04);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.btn.line:hover,.btn.ghost:hover,.hero.band .btn.ghost:hover{background:#fff;color:#05060a!important;border-color:#fff}
.box,.visit,.contact-cards a,.svc details,.wall blockquote,.plan-sum,.pchip,.bento>*,.tab,.hero.frame .card-in,.burger,.pill.dark{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.1);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3)}
.hero.frame .card-in{background:rgba(8,9,15,.66)}
.box,.contact-cards a,.bento>*,.svc details,.wall blockquote{transition:border-color .4s,box-shadow .4s,transform .5s var(--ease)}
.box:hover,.contact-cards a:hover,.bento>*:hover,.svc details:hover,.wall blockquote:hover{border-color:color-mix(in srgb,var(--cta) 55%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--cta) 25%,transparent),0 24px 70px -24px var(--glow)}
.bento .accent,.cta-strip{background:linear-gradient(125deg,color-mix(in srgb,var(--cta) 85%,#000),color-mix(in srgb,var(--cta2) 85%,#000));color:#fff;border:0}
.bento .feat{background:#0b0c12}
.pchip[aria-pressed=true]{background:linear-gradient(120deg,var(--cta),var(--cta2));border-color:transparent;color:#fff;box-shadow:0 0 24px -6px var(--glow)}
.photo img,.gal a img,.hero .stack>img,.hero.band .shot,.hero.frame .fr,.visit .map{box-shadow:0 0 0 1px rgba(255,255,255,.08),0 30px 80px -30px var(--glow)}
.pv{background:#000}
.ribbon{background:linear-gradient(90deg,var(--cta),var(--cta2));color:#fff;border:0}
.prog{background:linear-gradient(90deg,var(--cta),var(--cta2));box-shadow:0 0 12px var(--glow)}
.cur{position:fixed;left:0;top:0;width:520px;height:520px;margin:-260px 0 0 -260px;border-radius:50%;pointer-events:none;z-index:-1;background:radial-gradient(circle,color-mix(in srgb,var(--cta) 16%,transparent),transparent 65%);opacity:0;transition:opacity .6s;will-change:transform}
.cur.on{opacity:1}
.ftr{background:rgba(0,0,0,.35);border-top:1px solid rgba(255,255,255,.08)}
@media (max-width:640px){body:before{filter:blur(20px)}}` : ''}
/* photos wipe in as they arrive; text is simply there */
.js [data-r]{clip-path:inset(0 0 100% 0);transition:clip-path 1.1s var(--ease)}
.js [data-r].in{clip-path:inset(0 0 0 0)}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important;scroll-behavior:auto!important}.js [data-r]{clip-path:none}.hero.band .shot img{transform:none!important}}
${EXTRA.length ? `@media (min-width:961px) and (max-width:1180px){ .burger{display:block}
 .links{position:absolute;left:0;right:0;top:100%;flex-direction:column;align-items:stretch;gap:0;background:var(--bg);border-bottom:1px solid var(--line);padding:6px 24px 22px;box-shadow:0 24px 30px -10px rgba(0,0,0,.18);
  transform:translateY(-8px);opacity:0;visibility:hidden;transition:opacity .25s,transform .35s var(--ease),visibility .25s}
 .links.open{transform:none;opacity:1;visibility:visible}.links a:not(.btn){padding:15px 0;border-bottom:1px solid var(--line)}.links a:not(.btn):after{display:none}.links .btn{margin-top:16px}}` : ''}
@media (max-width:960px){
 .burger{display:block}
 .links{position:absolute;left:0;right:0;top:100%;flex-direction:column;align-items:stretch;gap:0;background:var(--bg);border-bottom:1px solid var(--line);padding:6px 24px 22px;box-shadow:0 24px 30px -10px rgba(0,0,0,.18);
  transform:translateY(-8px);opacity:0;visibility:hidden;transition:opacity .25s,transform .35s var(--ease),visibility .25s}
 .links.open{transform:none;opacity:1;visibility:visible}.links a:not(.btn){padding:15px 0;border-bottom:1px solid var(--line)}.links a:not(.btn):after{display:none}.links .btn{margin-top:16px}
 .two,.hero.split .wrap,.visit,.hero.band .wrap.top{grid-template-columns:1fr}.two.flip>:first-child{order:0}.mlist{grid-template-columns:1fr}.ftr-grid{grid-template-columns:1fr 1fr}
 .stack{padding:0 0 30px 30px}.map{min-height:300px}.rows .ri{grid-template-columns:1fr auto}.ed,.team li,.team li:not(:has(img)){grid-template-columns:1fr}.rows .ri p{grid-column:1/-1;grid-row:2}
 .bento{grid-template-columns:1fr 1fr}.bento .feat{grid-column:span 2;grid-row:span 1;min-height:320px}.follow{display:none}
 .hero.band .shot{aspect-ratio:4/3}.stat{padding:0 24px}.ticks{margin-left:0;width:100%}
}
@media (max-width:640px){
 body{font-size:16.5px;padding-bottom:76px}.wrap{padding:0 18px}
 .nav,.hdr.scrolled .nav{min-height:66px}.logo b{font-size:22px}.logo span{font-size:12.5px}
 .hero.full{min-height:86vh}.hero .row .btn{flex:1 1 100%}.hero.band .shot{margin:0 18px}.hero.frame{padding:10px 10px 0}.hero.frame .fr{display:block;min-height:0;background:none;overflow:visible}.hero.frame .fr>img{position:relative;height:auto;aspect-ratio:4/3;border-radius:calc(var(--r) + 6px)}.hero.frame .card-in{margin:-56px 10px 0;padding:24px 22px;box-shadow:0 20px 40px -18px rgba(0,0,0,.35)}
 .facts div{grid-template-columns:1fr;gap:2px}.ftr-grid{grid-template-columns:1fr}.chips{top:66px}
 .bento{grid-template-columns:1fr}.bento .feat,.bento .wide{grid-column:auto}.stat{padding:0 18px}.stat:nth-child(odd){padding-left:0;border-left:0}
 .rows .ri{padding:22px 2px}.strip{padding:0 18px}
 .callbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;gap:8px;padding:10px;background:var(--bg);border-top:1px solid var(--line);box-shadow:0 -8px 20px -8px rgba(0,0,0,.16)}.callbar .btn{flex:1;padding:13px 10px}
}`;

fs.writeFileSync(path.join(OUT, 'style.css'), css);
if (LIVE) fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\n');

// ---------- hours ----------
// Parse their posted hours into a weekly schedule for the live "Open now" badge. If any row can't be read with certainty,
// there is no badge (never a wrong "open"); the hours table still shows exactly what they posted.
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function parseDays(t) {
  t = t.toLowerCase().replace(/daily|every day|7 days/, 'mon-sun').replace(/weekdays/, 'mon-fri').replace(/weekends?/, 'sat-sun');
  const out = new Set();
  for (const part of t.split(/,|&|\band\b/)) {
    const m = part.match(/(sun|mon|tue|wed|thu|fri|sat)[a-z.]*\s*(?:-|–|—|to|through|thru)\s*(sun|mon|tue|wed|thu|fri|sat)/);
    if (m) { let i = DAYS.indexOf(m[1]); const j = DAYS.indexOf(m[2]); for (let k = 0; k < 8; k++) { out.add(i); if (i === j) break; i = (i + 1) % 7; } continue; }
    const one = part.match(/(sun|mon|tue|wed|thu|fri|sat)/);
    if (one) out.add(DAYS.indexOf(one[1])); else if (part.trim()) return null;
  }
  return out.size ? [...out] : null;
}
function parseTimes(t) {
  t = t.toLowerCase().replace(/noon/g, '12:00 pm').replace(/midnight/g, '12:00 am').replace(/a\.m\./g, 'am').replace(/p\.m\./g, 'pm');
  if (/closed/.test(t)) return [];
  const ts = [...t.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?\b/g)].map((m) => ({ h: +m[1], m: +(m[2] || 0), ap: m[3]?.[0] }));
  if (!ts.length || ts.length % 2) return null;
  const spans = [];
  for (let k = 0; k < ts.length; k += 2) {
    const [a, b] = [ts[k], ts[k + 1]];
    if (a.h > 12 || b.h > 12) return null;
    const to24 = (x, ap) => (x.h % 12) + (ap === 'p' ? 12 : 0);
    let bAp = b.ap || (b.h < a.h || b.h === 12 ? 'p' : a.ap || 'p');
    let aAp = a.ap || (bAp === 'p' && (a.h < b.h || b.h === 12) && a.h !== 12 && a.h >= 7 && a.h < 12 && !b.ap ? 'a' : bAp === 'p' && a.h < b.h && a.h >= 1 && a.h <= 6 ? 'p' : bAp === 'p' && a.h < 12 && a.h >= 7 ? 'a' : bAp);
    if (!a.ap && !b.ap && a.h >= 7 && a.h <= 11) { aAp = 'a'; bAp = b.h <= 11 && b.h > a.h ? 'a' : 'p'; }
    const open = to24(a, aAp) * 60 + a.m;
    let close = to24(b, bAp) * 60 + b.m;
    if (close <= open) close += 24 * 60; // past midnight
    if (close - open > 20 * 60) return null;
    spans.push([open, close]);
  }
  return spans;
}
let schedule = null;
if ((S.hours || []).length) {
  schedule = Array.from({ length: 7 }, () => []);
  for (const [d, h] of S.hours) {
    const days = parseDays(d); const spans = parseTimes(h);
    if (!days || !spans) { schedule = null; break; }
    days.forEach((i) => schedule[i].push(...spans));
  }
}
const rowDays = (S.hours || []).map(([d]) => parseDays(d) || []);
const TZ = /^(WA|OR|CA|NV)$/.test(S.state) ? 'America/Los_Angeles' : /^(AZ)$/.test(S.state) ? 'America/Phoenix' : /^(MT|ID|WY|UT|CO|NM)$/.test(S.state) ? 'America/Denver'
  : /^(ND|SD|NE|KS|OK|TX|MN|IA|MO|AR|LA|WI|IL|MS|AL)$/.test(S.state) ? 'America/Chicago' : 'America/New_York';
const hoursTable = (cls = 'hours') => (S.hours || []).length ? `<table class="${cls}">${S.hours.map(([d, h], i) => `<tr data-days="${rowDays[i].join(',')}"><td>${esc(d)}</td><td>${esc(h)}</td></tr>`).join('')}</table>` : '';
const openPill = (dark) => (schedule ? `<span class="pill${dark ? ' dark' : ''}" data-open hidden></span>` : '');

// ---------- shared pieces ----------
const icon = {
  phone: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"/></svg>',
  arrow: '<svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z"/></svg>',
};
const starsHtml = (n) => (n ? `<span class="stars" role="img" aria-label="${n} out of 5 stars">${icon.star.repeat(n)}</span>` : '');
// Headline words, each in its own clip so the hero line can rise word by word.
const words = (t) => esc(t).split(' ').map((w, i) => `<span class="w"><span style="--i:${i}">${w}</span></span>`).join(' ');
const banner = LIVE ? '' : `<div class="pv">Website preview for ${esc(logo)} by ${esc(ME.name || 'an independent web designer')}, not the official site yet.${S.oldUrl ? ` <a href="${esc(S.oldUrl)}">Current site</a>.` : ''}${ME.phone ? ` Like it? Reply to my email or text <a href="${sms(ME.phone)}">${esc(ME.phone)}</a>.` : ''}</div>`;
const favicon = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${brand}"/><text x="32" y="45" font-family="Georgia,serif" font-size="38" font-weight="700" text-anchor="middle" fill="${ink(brand)}">${esc((logo.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase())}</text></svg>`)}`;
const ld = JSON.stringify({
  '@context': 'https://schema.org', '@type': KIND === 'food' ? 'Restaurant' : 'LocalBusiness', name: S.name, description: S.intro, telephone: S.phone,
  ...(S.email ? { email: S.email } : {}), ...(S.address ? { address: S.address } : { areaServed: S.areas?.length ? S.areas : where }),
  ...(imgs[heroI] ? { image: imgs[heroI] } : {}),
}).replace(/</g, '\\u003c');
const metaDesc = S.metaDescription || `${S.name}: ${S.intro}`;
const mapQ = encodeURIComponent(S.address ? `${S.name}, ${S.address}` : where);
const dirUrl = `https://www.google.com/maps/search/?api=1&query=${mapQ}`;

function shell(file, title, body) {
  const nav = pages.map(([f, l]) => `<a href="${f}"${f === file ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(metaDesc)}">${LIVE ? '' : '<meta name="robots" content="noindex,nofollow">'}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(metaDesc)}"><meta property="og:type" content="website">${imgs[heroI] ? `<meta property="og:image" content="${imgs[heroI]}">` : ''}
<meta name="theme-color" content="${brand}"><link rel="icon" href="${favicon}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${TYPE.css}&display=swap" rel="stylesheet"><link rel="stylesheet" href="style.css">
<script>document.documentElement.classList.add('js')</script>
<script type="application/ld+json">${ld}</script></head>
<body class="k-${KIND}${TYPE.up ? ' up' : ''}" data-tz="${TZ}"${schedule ? ` data-hours='${JSON.stringify(schedule)}'` : ''}>
${banner}${WOW ? '<div class="prog" aria-hidden="true"></div>' : ''}${FUTURE ? '<div class="cur" aria-hidden="true"></div>' : ''}
<header class="hdr"><div class="wrap nav"><a class="logo" href="index.html"><b>${esc(logo)}</b><span>${esc(trade)} · ${esc(where)}</span></a>
<nav class="links" id="nav" aria-label="Main">${nav}<a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a></nav>
<button class="burger" aria-label="Menu" aria-expanded="false" aria-controls="nav"><i></i></button></div></header>
<main>${body}</main>
<footer class="ftr"><div class="wrap ftr-grid">
<div><div class="ftr-name">${esc(logo)}</div><p>${esc(S.footerBlurb || S.intro)}</p></div>
<div><h4>Contact</h4><p><a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? `<br><a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}<br>${esc(S.address || where)}${S.address ? `<br><a href="${dirUrl}">Get directions</a>` : ''}</p></div>
${EXTRA.length ? `<div><h4>More</h4><p>${EXTRA.map((x) => `<a href="${x.file}">${esc(x.label)}</a>`).join('<br>')}</p></div>` : ''}
<div><h4>${S.hours?.length ? 'Hours' : 'Pages'}</h4>${S.hours?.length ? hoursTable() : `<p>${pages.map(([f, l]) => `<a href="${f}">${l}</a>`).join('<br>')}</p>`}</div>
</div><div class="wrap fine">© ${new Date().getFullYear()} ${esc(S.name)}${LIVE ? '' : ` · Website preview${usingStock ? (ownN ? ', with some stock photos as placeholders' : ', with stock photos as placeholders') : ''}`}</div></footer>
<div class="callbar"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}Call</a>${textOk ? `<a class="btn line" href="${sms(S.phone)}">Text</a>` : S.address ? `<a class="btn line" href="${dirUrl}">${icon.pin}Directions</a>` : `<a class="btn line" href="contact.html">Contact</a>`}</div>
<script src="site.js" defer></script>
</body></html>`;
}

const img = (i, cls = '', alt = `${logo}, ${where}`, lazy = true) => (i === undefined || !imgs[i] ? '' : `<img src="${imgs[i]}"${dims[i] ? ` width="${Math.min(1600, dims[i].w)}" height="${Math.round(Math.min(1600, dims[i].w) * dims[i].h / dims[i].w)}"` : ''} alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''}${cls ? ` class="${cls}"` : ''}>`);
const pageHead = (crumb, title, sub) => `<section class="phead"><div class="wrap"><p class="crumb"><a href="index.html">Home</a> / ${esc(crumb)}</p><h1>${words(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div></section>`;
const strip = `<section class="cta-strip"><div class="wrap"><div><h2>${esc(S.stripTitle || (MENU ? 'Hungry? Give us a call.' : `${callWord} ${S.phone}`))}</h2><p>${esc(S.stripText || S.hoursShort || (S.address ? S.address : where))}</p></div>
<div class="hero-row" style="display:flex;gap:12px;flex-wrap:wrap"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(MENU ? `Call ${S.phone}` : 'Call now')}</a>${S.bookUrl ? `<a class="btn ghost" href="${esc(S.bookUrl)}">${esc(S.bookLabel || (MENU ? "Order online" : "Book online"))}</a>` : textOk ? `<a class="btn ghost" href="${sms(S.phone)}">Send a text</a>` : S.address ? `<a class="btn ghost" href="${dirUrl}">Get directions</a>` : S.email ? `<a class="btn ghost" href="mailto:${esc(S.email)}">Email us</a>` : ''}</div></div></section>`;

// Numbers from their own trust facts ("33 years", "289 reviews") count up as they scroll into view.
const stats = []; const ticks = [];
for (const t of S.trust || []) {
  const s = Array.isArray(t) ? t.join(' ') : t;
  const m = s.match(/^(\d{1,3}(?:,\d{3})*)(\+?)\s+(.+)$/);
  if (m && !/^\d+(st|nd|rd|th)\b/.test(s)) stats.push({ n: +m[1].replace(/,/g, ''), plus: m[2], label: m[3] }); else ticks.push(s);
}
const band = stats.length || ticks.length ? `<div class="band"><div class="wrap">${stats.map((x) => `<div class="stat"><b data-count="${x.n}">${x.n.toLocaleString('en-US')}${x.plus}</b><span>${esc(x.label)}</span></div>`).join('')}${ticks.length ? `<ul class="ticks">${ticks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div></div>` : '';
const checks = (S.highlights || []).length ? `<ul class="checks">${S.highlights.map((h) => `<li><b>${esc(h.title)}.</b> ${esc(h.text)}</li>`).join('')}</ul>` : '';

const galImgs = usingStock ? [] : ok;
const galleryTitle = S.galleryTitle || (KIND === 'food' ? 'From our kitchen' : KIND === 'dojo' ? 'On the mat' : KIND === 'barber' ? 'Fresh cuts' : KIND === 'office' ? 'Our office' : 'Our work');
const galleryHead = `<div class="head-row"><div><h2>${esc(galleryTitle)}</h2><p class="src">Tap a photo to see it bigger</p></div>${GAL === 'strip' ? `<div class="snav"><button class="rb sp" aria-label="Previous photos">${icon.left}</button><button class="rb sn" aria-label="More photos">${icon.right}</button></div>` : ''}</div>`;
const galLink = (i, h) => `<a href="${imgs[i]}" data-lb><img src="${small(i)}" alt="${esc(`${logo}, ${where}`)}" loading="lazy"${dims[i] ? ` width="${h ? Math.round(h * dims[i].w / dims[i].h) : 800}" height="${h || Math.round(800 * dims[i].h / dims[i].w)}"` : ''}></a>`;
const gallery = (n) => galImgs.length >= 4 ? (GAL === 'strip'
  ? `<section class="sec"><div class="wrap">${galleryHead}</div><div class="strip" data-strip>${galImgs.slice(0, n).map((i) => galLink(i, 460)).join('')}</div></section>`
  : `<section class="sec"><div class="wrap">${galleryHead}<div class="gal">${galImgs.slice(0, n).map((i) => `<div data-r>${galLink(i)}</div>`).join('')}</div></div></section>`) : '';

const rvTitle = esc(S.reviewsTitle || (KIND === 'food' ? 'What our guests say' : KIND === 'dojo' ? 'What families say' : KIND === 'barber' ? 'What clients say' : 'What customers say'));
const revPage = EXTRA.find((x) => x.reviews);
const rvHead = `<div class="head-row"><div><h2>${rvTitle}</h2>${S.reviewSource ? `<p class="src">From ${esc(S.reviewSource)} reviews</p>` : ''}</div>${revPage && reviews.length > 8 ? `<a class="more" href="${revPage.file}">Read all ${reviews.length} ${KIND === 'office' ? 'testimonials' : 'reviews'}</a>` : S.reviewsUrl ? `<a class="more" href="${esc(S.reviewsUrl)}">Read all reviews</a>` : ''}</div>`;
const reviewsBlock = (dark, all) => !reviews.length ? '' : `<section class="sec${dark ? ' dark' : ' soft'}"><div class="wrap">${rvHead}${RV === 'wall' || all
  ? `<div class="wall">${reviews.slice(0, all ? 99 : 6).map((r) => `<blockquote><p>“${esc(r.text)}”</p><footer>${starsHtml(S.stars)}${esc(r.author)}</footer></blockquote>`).join('')}</div>`
  : `<div class="rvs">${reviews.slice(0, 8).map((r, i) => `<blockquote class="rv${i ? '' : ' on'}${r.text.length > 220 ? ' long' : ''}"><p>“${esc(r.text)}”</p><footer>${starsHtml(S.stars)}${esc(r.author)}</footer></blockquote>`).join('')}
${reviews.length > 1 ? `<div class="rvnav"><button class="rb rp" aria-label="Previous review">${icon.left}</button><button class="rb rn" aria-label="Next review">${icon.right}</button><div class="dots">${reviews.slice(0, 8).map((_, i) => `<button aria-label="Review ${i + 1}"${i ? '' : ' class="on"'}></button>`).join('')}</div></div>` : ''}</div>`}</div></section>`;

const svcNames = S.services.map((x) => x.title);
const faqs = [
  MENU ? ["What's on the menu?", `${(t => t.charAt(0).toUpperCase() + t.slice(1))(listJoin(MENU.slice(0, 7).map((g) => g.title.toLowerCase())))}${MENU.length > 7 ? ', and more' : ''}. The menu page has everything${MENU.some((g) => g.items.some((i) => i.price)) ? ', with prices' : ''}.`]
    : [KIND === 'dojo' ? 'What classes do you offer?' : 'What services do you offer?', `${listJoin(svcNames.slice(0, 8))}${svcNames.length > 8 ? ', and more' : ''}.`],
  ...(S.address ? [['Where are you?', `${S.address}.`]] : S.areas?.length ? [['What areas do you serve?', `${listJoin(S.areas)}${S.areaNote ? `. ${S.areaNote}` : ' and nearby'}.`]] : []),
  ...(S.quote ? [['Do you offer free quotes?', `Yes. ${callWord} ${S.phone} for a free quote.`]] : []),
  ...(S.hoursShort || S.hours?.length ? [['What are your hours?', S.hoursShort || S.hours.map(([d, h]) => `${d}: ${h}`).join(', ')]] : []),
  ...(S.faq || []),
  [MENU ? 'How do I order or book a table?' : KIND === 'dojo' ? 'How do I sign up or try a class?' : 'How do I get started?', `${S.bookUrl ? 'Book online any time, or c' + callWord.slice(1) : callWord} ${S.phone}${S.email ? `, or email ${S.email}` : ''}.`],
];
const faqBlock = `<section class="sec"><div class="wrap two top"><div class="faq"><h2>Common questions</h2>${faqs.map(([q, a], i) => `<details${i ? '' : ' open'}><summary>${esc(q)}<span class="pm" aria-hidden="true"></span></summary><p>${esc(a)}</p></details>`).join('')}</div>
<figure data-r class="photo tall">${img(pick(2))}</figure></div></section>`;

const visit = `<section class="sec soft"><div class="wrap"><div class="visit"><div class="info"><h2>${esc(S.address ? `Find ${logo}` : `Contact ${logo}`)}</h2>${openPill(true)}
<dl class="facts" style="margin-top:18px"><div><dt>Phone</dt><dd><a class="big" href="${tel(S.phone)}">${esc(S.phone)}</a></dd></div>
${S.email ? `<div><dt>Email</dt><dd><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></dd></div>` : ''}
<div><dt>${S.address ? 'Address' : 'Area'}</dt><dd>${esc(S.address || (S.areas?.length ? listJoin(S.areas) : where))}${S.address ? `<br><a href="${dirUrl}">Get directions</a> · <button class="copy" data-copy="${esc(S.address)}">Copy address</button>` : ''}</dd></div>
${S.hours?.length ? `<div><dt>Hours</dt><dd>${hoursTable()}</dd></div>` : ''}</dl>
<a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a></div>
<iframe class="map" loading="lazy" title="Map of ${esc(S.address ? S.name : where)}" src="https://www.google.com/maps?q=${mapQ}&amp;output=embed"></iframe></div></div></section>`;

const menuItems = (items) => items.map((i) => `<li><div class="it"><span>${esc(i.name)}</span>${i.price ? `<i></i><span>${esc(String(i.price))}</span>` : ''}</div>${i.desc ? `<p>${esc(i.desc)}</p>` : ''}</li>`).join('');
const menuPeek = MENU ? `<section class="sec soft"><div class="wrap"><div class="head-row"><div><h2>From the menu</h2></div><a class="more" href="services.html">See the full menu</a></div>
<div data-tabs><div class="tabs" role="tablist">${MENU.slice(0, 5).map((g, i) => `<button class="tab" role="tab" aria-selected="${i ? 'false' : 'true'}" aria-controls="mt${i}" id="tb${i}">${esc(g.title)}</button>`).join('')}</div>
${MENU.slice(0, 5).map((g, i) => `<div class="tp" role="tabpanel" id="mt${i}" aria-labelledby="tb${i}"${i ? ' hidden' : ''}><ul class="mlist">${menuItems(g.items.slice(0, 6))}</ul></div>`).join('')}</div></div></section>` : '';
// Services on the home page, in one of three layouts: editorial rows, rows that show a photo following the pointer, or a
// bento grid led by a photo. Every row links to the services page.
const svcTitle = esc(S.servicesTitle || (KIND === 'dojo' ? 'Classes' : MENU ? 'What we offer' : 'Services'));
const svcHome = S.services.slice(0, SVC === 'bento' ? 5 : 6);
const rowsHtml = (list, link, photos) => `<ul class="rows">${list.map((s, i) => {
  const inner = `<h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : '<p></p>'}${s.price ? `<span class="price">${esc(s.price)}</span>` : link ? icon.arrow : '<span></span>'}`;
  return `<li>${link ? `<a class="ri" href="${link}"${photos ? ` data-img="${small(photos[i % photos.length])}"` : ''}>${inner}</a>` : `<div class="ri">${inner}</div>`}</li>`;
}).join('')}</ul>`;
const bentoHtml = () => {
  const [f, ...rest] = svcHome;
  const cls = (i) => (rest.length === 2 ? ['', 'accent'][i] : rest.length === 3 ? ['', 'accent', 'wide'][i] : rest.length === 4 ? ['', 'accent', '', 'wide'][i] : ['', 'accent', '', '', 'wide', ''][i]) || '';
  return `<div class="bento"><a class="feat" href="services.html">${img(svcPhotos[0])}<div><h3>${esc(f.title)}</h3>${f.text ? `<p>${esc(f.text)}</p>` : ''}${f.price ? `<span class="price">${esc(f.price)}</span>` : ''}</div></a>
${rest.map((s, i) => `<a class="${cls(i)}" href="services.html"><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}${s.price ? `<span class="price">${esc(s.price)}</span>` : ''}</a>`).join('')}</div>`;
};
const svcCards = `<section class="sec${SVC === 'bento' ? '' : ' soft'}"><div class="wrap"><div class="head-row"><div><h2>${svcTitle}</h2>${S.servicesIntro && SVC !== 'bento' ? `<p class="src">${esc(S.servicesIntro)}</p>` : ''}</div><a class="more" href="services.html">${KIND === 'dojo' ? 'All classes' : 'All services'}</a></div>
${SVC === 'bento' ? bentoHtml() : rowsHtml(svcHome, 'services.html', SVC === 'index' ? svcPhotos : null)}</div></section>
${SVC === 'index' ? `<div class="follow" aria-hidden="true">${[...new Set(svcPhotos)].map((i) => `<img src="${small(i)}" alt="" data-src="${small(i)}">`).join('')}</div>` : ''}`;

// Everything else their old site said lives in `sections` ({title, paragraphs, list, page: home|services|about|contact})
// and `team` ({name, role, bio, photo}), so the new site never carries less than the old one.
const sectionsFor = (page, list) => (list || (S.sections || []).filter((x) => (x.page || 'about') === page)).map((x, k) => `<section class="sec${k % 2 ? ' soft' : ''}"><div class="wrap ed"><h2>${esc(x.title)}</h2><div>
${(x.paragraphs || []).map((p, i) => `<p${i ? '' : ' class="lede"'}>${esc(p)}</p>`).join('')}${x.list?.length ? `<ul class="checks">${x.list.map((l) => `<li>${l && l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.text)}</a>` : esc(l)}</li>`).join('')}</ul>` : ''}${x.link ? `<a class="more" href="${esc(x.link.url)}">${esc(x.link.text)}</a>` : ''}</div></div></section>`).join('');
// Before and after: drag (or use the arrow keys on) the handle to wipe between their two photos.
const baList = (S.beforeAfter || []).map((x, k) => ({ ...x, img: baImg[k] })).filter((x) => x.img);
const baBlock = baList.length ? `<section class="sec"><div class="wrap"><div class="head-row"><div><h2>${esc(S.beforeAfterTitle || 'Before and after')}</h2><p class="src">Drag the handle to compare</p></div></div>
<div class="bas">${baList.map((x) => `<figure class="ba"><div class="bawrap" data-ba style="--p:50%"><img src="${x.img[1]}" alt="${esc(`${x.title || 'Result'}, after`)}" loading="lazy"><div class="bef"><img src="${x.img[0]}" alt="${esc(`${x.title || 'Result'}, before`)}" loading="lazy"></div>
<span class="tag l">Before</span><span class="tag r">After</span><input type="range" min="0" max="100" value="50" aria-label="${esc(`Compare before and after${x.title ? `: ${x.title}` : ''}`)}"><span class="hd" aria-hidden="true"></span></div>${x.title || x.text ? `<figcaption><b>${esc(x.title || '')}</b>${x.text ? ` ${esc(x.text)}` : ''}</figcaption>` : ''}</figure>`).join('')}</div></div></section>` : '';
const teamBlock = S.team?.length ? `<section class="sec soft"><div class="wrap"><div class="head-row"><h2>${esc(S.teamTitle || 'Our team')}</h2></div><ul class="team">${S.team.map((t) => `<li>${teamImg[S.team.indexOf(t)] ? `<img src="${teamImg[S.team.indexOf(t)].replace(/\.jpg$/, 's.jpg')}" alt="${esc(t.name)}" loading="lazy">` : ''}<div><h3>${esc(t.name)}</h3>${t.role ? `<p class="role">${esc(t.role)}</p>` : ''}</div>${t.bio ? `<p>${esc(t.bio)}</p>` : '<p></p>'}</li>`).join('')}</ul></div></section>` : '';

// ---------- wow (site.json "wow": true): price planner, tilt, spotlight, magnetic buttons, progress bar, ribbon ----------
const priceRe = /\$\s?(\d+(?:\.\d\d)?)(?:\s*(?:-|–|to)\s*\$?\s?(\d+(?:\.\d\d)?))?\s*(\+)?/i;
const planGroups = (S.planner || (S.services || []).map((g) => ({ title: g.title, items: (g.items || []).map((t) => {
  const m = String(t).match(priceRe); if (!m) return null;
  const name = String(t).slice(0, m.index).replace(/[:,\s–-]+$/, '').trim(); return name ? [name, m[0].trim()] : null;
}).filter(Boolean) }))).map((g) => ({ title: g.title, items: (g.items || []).map(([n, pr]) => { const m = String(pr).match(priceRe); return m ? { n, pr: String(pr), lo: +m[1], hi: +(m[2] || m[1]), plus: !!m[3] || /\+/.test(pr) } : null; }).filter(Boolean) })).filter((g) => g.items.length);
const planN = planGroups.reduce((a, g) => a + g.items.length, 0);
const plannerBlock = WOW && planN >= 3 ? `<section class="sec soft plan-sec"><div class="wrap"><div class="head-row"><div><h2>${esc(S.plannerTitle || 'Plan your visit')}</h2><p class="src">${esc(S.plannerIntro || 'Tap what you would like and see the price before you call.')}</p></div></div>
<div class="planner" data-plan><div class="plan-groups">${planGroups.map((g) => `<div class="pg"><h3>${esc(g.title)}</h3><div class="pchips">${g.items.map((it) => `<button type="button" class="pchip" aria-pressed="false" data-lo="${it.lo}" data-hi="${it.hi}"${it.plus ? ' data-plus' : ''}><span>${esc(it.n)}</span><b>${esc(it.pr)}</b></button>`).join('')}</div></div>`).join('')}</div>
<aside class="plan-sum" aria-live="polite"><p class="ps-k">Your visit</p><p class="ps-n" data-pn>Nothing picked yet</p><p class="ps-t" data-pt>$0</p><ul class="ps-l" data-pl></ul><a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(S.plannerCta || `Call ${S.phone}`)}</a><button type="button" class="ps-clear" data-pc hidden>Start over</button><p class="ps-note">${esc(S.plannerNote || 'Prices are from our price list. The final price is confirmed when you book.')}</p></div></aside></div></div></section>` : '';
const ribbon = WOW ? (() => { const ws = (S.ribbon || (S.services || []).map((x) => x.title)).slice(0, 10); return ws.length >= 3 ? `<div class="ribbon" aria-hidden="true"><div class="rb-t">${[...ws, ...ws].map((w) => `<span>${esc(w)}</span><i>✦</i>`).join('')}</div></div>` : ''; })() : '';

// HOME
const second = others[0];
// Hero, in the composition picked for this business. A soft photo only ever gets the split layout, at its own size.
const heroBtns = (ghost2) => `<div class="row"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a>${S.bookUrl ? `<a class="btn ghost" href="${esc(S.bookUrl)}">${esc(S.bookLabel || (MENU ? "Order online" : "Book online"))}</a>` : ghost2 && textOk ? `<a class="btn ghost" href="${sms(S.phone)}">Send a text</a>` : `<a class="btn ghost" href="services.html">${MENU ? 'See the menu' : KIND === 'dojo' ? 'Our classes' : 'Our services'}</a>`}</div>`;
const proofHtml = S.proof ? `<p class="proof">${starsHtml(S.stars)}${esc(S.proof)}</p>` : '';
const heroHtml = {
  split: () => `<section class="hero split"><div class="wrap"><div class="hero-in">${openPill()}<h1>${words(h1)}</h1><p class="lead">${esc(S.intro)}</p>${heroBtns(false)}${proofHtml}</div>
${imgs[heroI] ? `<div class="stack">${img(heroI, '', `${logo}, ${where}`, false)}${second !== undefined && dims[second] ? `<img class="b" src="${small(second)}" alt="${esc(logo)}">` : ''}</div>` : ''}</div></section>`,
  full: () => `<section class="hero full"><div class="bg" style="background-image:url('${imgs[heroI]}')" role="img" aria-label="${esc(`${logo}, ${where}`)}"></div><div class="wrap"><div class="hero-in">${openPill()}<h1>${words(h1)}</h1><p class="lead">${esc(S.intro)}</p>${heroBtns(true)}${proofHtml}</div></div></section>`,
  band: () => `<section class="hero band"><div class="wrap top"><div>${openPill(true)}<h1>${words(h1)}</h1></div><div><p class="lead">${esc(S.intro)}</p>${heroBtns(true)}${proofHtml}</div></div>
${imgs[heroI] ? `<div class="shot" data-par>${img(heroI, '', `${logo}, ${where}`, false)}</div>` : ''}</section>`,
  frame: () => `<section class="hero frame"><div class="fr">${img(heroI, '', `${logo}, ${where}`, false)}<div class="card-in">${openPill(true)}<h1>${words(h1)}</h1><p class="lead">${esc(S.intro)}</p>${heroBtns(true)}${proofHtml}</div></div></section>`,
}[HERO]();
const aboutParas = (S.about?.paragraphs || []).slice(0, 2);
const flip = hash('flip') % 2 ? ' flip' : '';

fs.writeFileSync(path.join(OUT, 'index.html'), shell('index.html', `${logo} | ${h1}`, `
${heroHtml}
${band}
<section class="sec"><div class="wrap two${flip}"><div><h2>${esc(S.headline || `About ${logo}`)}</h2>${aboutParas.map((p, i) => `<p${i ? '' : ' class="lede"'}>${esc(p)}</p>`).join('')}${checks}<a class="more" href="about.html">More about us</a></div>
<figure data-r class="photo${hash('tall') % 2 ? ' tall' : ''}">${img(pick(1))}</figure></div></section>
${ribbon}
${menuPeek || svcCards}
${plannerBlock}
${gallery(9)}
${reviewsBlock(true)}
${baList.length && S.beforeAfterHome !== false ? baBlock : ''}
${sectionsFor('home')}
${faqBlock}
${visit}
${strip}`));

// SERVICES / MENU
const svcList = `<div class="svc${S.services.some((s) => s.items?.length) ? '' : ' plain'}">${S.services.map((s, i) => s.items?.length
  ? `<details${i ? '' : ' open'}><summary><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}<span class="pm" aria-hidden="true"></span></summary><div class="body"><ul>${s.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></details>`
  : `<details open><summary onclick="return false"><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}${s.price ? `<span class="price">${esc(s.price)}</span>` : ''}</summary></details>`).join('')}</div>`;
const servicesBody = MENU
  ? `${pageHead('Menu', S.menuH1 || 'Our menu', S.menuIntro)}
<div class="chips"><div class="wrap">${MENU.map((g, i) => `<a class="tab" href="#m${i}">${esc(g.title)}</a>`).join('')}<input type="search" placeholder="Search the menu" aria-label="Search the menu" data-msearch></div></div>
<section class="sec" style="padding-top:44px"><div class="wrap"><p class="nores">Nothing on the menu matches that. Try another word.</p>${MENU.map((g, i) => `<div class="msec" id="m${i}"><h2>${esc(g.title)}</h2>${g.note ? `<p class="note">${esc(g.note)}</p>` : ''}<ul class="mlist">${menuItems(g.items)}</ul></div>`).join('')}</div></section>
<section class="sec soft"><div class="wrap"><div class="head-row"><div><h2>What we offer</h2></div></div>${rowsHtml(S.services, null, null)}</div></section>`
  : `${pageHead(KIND === 'dojo' ? 'Classes' : 'Services', S.servicesH1 || (KIND === 'dojo' ? 'Classes and programs' : `${trade} services`), S.servicesIntro)}
<section class="sec"><div class="wrap two top">${svcList}
<div class="aside"><figure data-r class="photo">${img(pick(2) ?? pick(0))}</figure>
${S.areas?.length ? `<div class="box"><h3>Where we work</h3><p>${esc(listJoin(S.areas))}${S.areaNote ? `. ${esc(S.areaNote)}` : ' and nearby'}.</p></div>` : ''}
<div class="box"><h3>${S.quote ? 'Free quotes' : 'Questions?'}</h3><p>${callWord} <a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? ` or email <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}.</p></div></div></div></section>`;
fs.writeFileSync(path.join(OUT, 'services.html'), shell('services.html', `${MENU ? 'Menu' : 'Services'} | ${logo}`, `${servicesBody}\n${plannerBlock}\n${baBlock}\n${sectionsFor('services')}\n${strip}`));

// ABOUT
fs.writeFileSync(path.join(OUT, 'about.html'), shell('about.html', `About | ${logo}`, `
${pageHead('About', S.about?.title || `About ${logo}`)}
<section class="sec"><div class="wrap two top"><div>${(S.about?.paragraphs || []).map((p, i) => `<p${i ? '' : ' class="lede"'}>${esc(p)}</p>`).join('')}${checks}</div>
${aboutI !== undefined ? `<figure data-r class="photo own">${img(aboutI)}</figure>` : `<figure data-r class="photo tall">${img(pick(3) ?? pick(0))}</figure>`}</div></section>
${band}
${teamBlock}
${sectionsFor('about')}
${S.values?.length ? `<section class="sec soft"><div class="wrap"><div class="head-row"><h2>What we stand for</h2></div>${rowsHtml(S.values, null, null)}</div></section>` : ''}
${gallery(12)}
${reviewsBlock(true)}${strip}`));

// EXTRA PAGES
for (const x of EXTRA) {
  fs.writeFileSync(path.join(OUT, x.file), shell(x.file, `${x.title} | ${logo}`, `
${pageHead(x.label, x.title, x.intro)}
${x.beforeAfter ? baBlock : ''}
${sectionsFor(null, x.sections || [])}
${x.gallery ? gallery(24) : ''}
${x.reviews ? reviewsBlock(true, true) : ''}
${strip}`));
}

// CONTACT
fs.writeFileSync(path.join(OUT, 'contact.html'), shell('contact.html', `Contact | ${logo}`, `
${pageHead('Contact', S.contactTitle || `Contact ${logo}`, S.contactIntro)}
<section class="sec" style="padding-bottom:20px"><div class="wrap"><div class="contact-cards">
<a href="${tel(S.phone)}"><span>${textOk ? 'Call or text' : 'Call'}</span><b>${esc(S.phone)}</b></a>
${S.email ? `<a href="mailto:${esc(S.email)}"><span>Email</span><b>${esc(S.email)}</b></a>` : ''}
${S.address ? `<a href="${dirUrl}"><span>Directions</span><b>${esc(S.address)}</b></a>` : ''}
</div></div></section>
${visit}
${sectionsFor('contact')}`));

// ---------- behaviour ----------
const js = `(function(){
var d=document,b=d.body,rm=matchMedia('(prefers-reduced-motion: reduce)').matches;
var h=d.querySelector('.hdr');function sc(){h.classList.toggle('scrolled',scrollY>8)}sc();addEventListener('scroll',sc,{passive:true});
var bg=d.querySelector('.burger'),nv=d.getElementById('nav');
if(bg){bg.addEventListener('click',function(){var o=nv.classList.toggle('open');bg.setAttribute('aria-expanded',o)});
nv.addEventListener('click',function(e){if(e.target.closest('a')){nv.classList.remove('open');bg.setAttribute('aria-expanded',false)}});
d.addEventListener('keydown',function(e){if(e.key==='Escape'&&nv.classList.contains('open')){nv.classList.remove('open');bg.setAttribute('aria-expanded',false);bg.focus()}})}
var rs=d.querySelectorAll('[data-r]');
if('IntersectionObserver'in window&&!rm){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});rs.forEach(function(r){io.observe(r)})}else rs.forEach(function(r){r.classList.add('in')});
var cs=d.querySelectorAll('[data-count]');
if('IntersectionObserver'in window&&!rm){var co=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;co.unobserve(e.target);var el=e.target,n=+el.dataset.count,suf=el.textContent.replace(/[\\d,]/g,''),t0=null;
function step(t){t0=t0||t;var p=Math.min(1,(t-t0)/1400),v=Math.round(n*(1-Math.pow(1-p,3)));el.textContent=v.toLocaleString('en-US')+suf;if(p<1)requestAnimationFrame(step)}requestAnimationFrame(step)})},{threshold:.6});cs.forEach(function(c){co.observe(c)})}
var hs=b.dataset.hours&&JSON.parse(b.dataset.hours);
function now(){var f=new Intl.DateTimeFormat('en-US',{timeZone:b.dataset.tz,weekday:'short',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date()),o={};f.forEach(function(p){o[p.type]=p.value});
return{day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(o.weekday),min:(+o.hour%24)*60+ +o.minute}}
function fmt(m){m=m%1440;var hh=Math.floor(m/60),mm=m%60,ap=hh<12?'AM':'PM';hh=hh%12||12;return hh+(mm?':'+String(mm).padStart(2,'0'):'')+' '+ap}
var N=now(),DN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
d.querySelectorAll('tr[data-days]').forEach(function(tr){if(tr.dataset.days.split(',').indexOf(String(N.day))>=0)tr.classList.add('today')});
if(hs){var st=null;
[[N.day,N.min],[(N.day+6)%7,N.min+1440]].forEach(function(x){(hs[x[0]]||[]).forEach(function(s){if(!st&&x[1]>=s[0]&&x[1]<s[1])st={open:true,until:s[1]}})});
if(!st){for(var k=0;k<8&&!st;k++){var dd=(N.day+k)%7;(hs[dd]||[]).slice().sort(function(a,b){return a[0]-b[0]}).forEach(function(s){if(!st&&(k>0||s[0]>N.min))st={open:false,day:k,at:s[0]}})}}
d.querySelectorAll('[data-open]').forEach(function(p){if(!st)return;p.hidden=false;if(st.open){p.classList.add('open');p.textContent='Open now · until '+fmt(st.until)}
else{p.classList.add('closed');p.textContent='Closed now · opens '+(st.day===0?'today':st.day===1?'tomorrow':DN[(N.day+st.day)%7])+' at '+fmt(st.at)}})}
d.querySelectorAll('[data-tabs]').forEach(function(w){var ts=w.querySelectorAll('[role=tab]');ts.forEach(function(t,i){t.addEventListener('click',function(){ts.forEach(function(u){u.setAttribute('aria-selected',u===t);d.getElementById(u.getAttribute('aria-controls')).hidden=u!==t})});
t.addEventListener('keydown',function(e){var j=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:-9;if(j>-9){j=(j+ts.length)%ts.length;ts[j].focus();ts[j].click()}})})});
var rv=d.querySelectorAll('.rvs');rv.forEach(function(w){var it=w.querySelectorAll('.rv'),ds=w.querySelectorAll('.dots button'),i=0,tm;if(it.length<2)return;
function go(j){it[i].classList.remove('on');ds[i]&&ds[i].classList.remove('on');i=(j+it.length)%it.length;it[i].classList.add('on');ds[i]&&ds[i].classList.add('on')}
function auto(){clearInterval(tm);if(!rm)tm=setInterval(function(){go(i+1)},7000)}
w.querySelector('.rn').onclick=function(){go(i+1);auto()};w.querySelector('.rp').onclick=function(){go(i-1);auto()};ds.forEach(function(x,j){x.onclick=function(){go(j);auto()}});
w.addEventListener('mouseenter',function(){clearInterval(tm)});w.addEventListener('mouseleave',auto);auto()});
var gl=[].slice.call(d.querySelectorAll('[data-lb]'));if(gl.length){var lb,li,ct,gi=0,last;function mk(){if(lb)return;lb=d.createElement('div');lb.className='lb';lb.setAttribute('role','dialog');lb.setAttribute('aria-modal','true');lb.setAttribute('aria-label','Photo viewer');
lb.innerHTML='<img alt=""><button class="x" aria-label="Close">${icon.close}</button><button class="p" aria-label="Previous photo">${icon.left.replace(/'/g, '"')}</button><button class="nx" aria-label="Next photo">${icon.right}</button><div class="ct"></div>';b.appendChild(lb);
li=lb.querySelector('img');ct=lb.querySelector('.ct');
lb.querySelector('.x').onclick=close;lb.querySelector('.p').onclick=function(){show(gi-1)};lb.querySelector('.nx').onclick=function(){show(gi+1)};
lb.addEventListener('click',function(e){if(e.target===lb)close()});
var sx=null;lb.addEventListener('touchstart',function(e){sx=e.touches[0].clientX},{passive:true});lb.addEventListener('touchend',function(e){if(sx===null)return;var dx=e.changedTouches[0].clientX-sx;if(Math.abs(dx)>45)show(gi+(dx<0?1:-1));sx=null})}
function show(j){gi=(j+gl.length)%gl.length;li.src=gl[gi].href;li.alt=gl[gi].querySelector('img').alt;ct.textContent=(gi+1)+' / '+gl.length}
function open(j){mk();last=d.activeElement;show(j);lb.classList.add('on');b.style.overflow='hidden';lb.querySelector('.x').focus()}function close(){lb.classList.remove('on');b.style.overflow='';last&&last.focus()}
gl.forEach(function(a,j){a.addEventListener('click',function(e){e.preventDefault();open(j)})});
d.addEventListener('keydown',function(e){if(!lb||!lb.classList.contains('on'))return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')show(gi-1);if(e.key==='ArrowRight')show(gi+1)})}
var q=d.querySelector('[data-msearch]');if(q){var secs=d.querySelectorAll('.msec'),nr=d.querySelector('.nores');q.addEventListener('input',function(){var v=q.value.trim().toLowerCase(),any=false;
secs.forEach(function(s){var n=0;s.querySelectorAll('li').forEach(function(l){var m=!v||l.textContent.toLowerCase().indexOf(v)>=0;l.hidden=!m;if(m)n++});s.hidden=!n;if(n)any=true});nr.style.display=any?'none':'block'})}
var ch=d.querySelectorAll('.chips a');if(ch.length&&'IntersectionObserver'in window){var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){ch.forEach(function(c){c.classList.toggle('on',c.getAttribute('href')==='#'+e.target.id)})}})},{rootMargin:'-30% 0px -60% 0px'});
d.querySelectorAll('.msec').forEach(function(s){so.observe(s)})}
var fl=d.querySelector('.follow');if(fl&&matchMedia('(hover:hover) and (pointer:fine)').matches&&!rm){var fx=0,fy=0,tx=0,ty=0,raf=0,fi=fl.querySelectorAll('img');
function loop(){fx+=(tx-fx)*.16;fy+=(ty-fy)*.16;fl.style.transform='translate3d('+(fx-150)+'px,'+(fy-187)+'px,0) scale('+(fl.classList.contains('on')?1:.85)+')';raf=Math.abs(tx-fx)+Math.abs(ty-fy)>.5?requestAnimationFrame(loop):0}
d.querySelectorAll('.rows a[data-img]').forEach(function(a){a.addEventListener('mouseenter',function(e){var src=a.dataset.img;fi.forEach(function(im){im.classList.toggle('on',im.getAttribute('src')===src)});if(!fl.classList.contains('on')){fx=tx=e.clientX+40;fy=ty=e.clientY}fl.classList.add('on');if(!raf)raf=requestAnimationFrame(loop)});
a.addEventListener('mousemove',function(e){tx=e.clientX+40;ty=e.clientY;if(!raf)raf=requestAnimationFrame(loop)});a.addEventListener('mouseleave',function(){fl.classList.remove('on');if(!raf)raf=requestAnimationFrame(loop)})})}
d.querySelectorAll('[data-strip]').forEach(function(st){var sec=st.closest('section'),w=function(){return st.clientWidth*.7};
var sp=sec.querySelector('.sp'),sn=sec.querySelector('.sn');sp&&(sp.onclick=function(){st.scrollBy({left:-w(),behavior:rm?'auto':'smooth'})});sn&&(sn.onclick=function(){st.scrollBy({left:w(),behavior:rm?'auto':'smooth'})});
var down=false,sx0=0,sl0=0,moved=0;st.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse')return;down=true;moved=0;sx0=e.clientX;sl0=st.scrollLeft});
addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-sx0;if(Math.abs(dx)>4){moved=1;st.classList.add('drag')}st.scrollLeft=sl0-dx});
addEventListener('pointerup',function(){if(!down)return;down=false;setTimeout(function(){st.classList.remove('drag')},0)});
st.addEventListener('click',function(e){if(moved){e.preventDefault();e.stopImmediatePropagation();moved=0}},true)});
var par=d.querySelector('[data-par] img');if(par&&!rm){var pt=0;function pf(){pt=0;var r=par.parentNode.getBoundingClientRect(),v=innerHeight;if(r.bottom<0||r.top>v)return;var k=(r.top+r.height/2-v/2)/v;par.style.transform='translate3d(0,'+(k*-6).toFixed(2)+'%,0)'}
addEventListener('scroll',function(){if(!pt)pt=requestAnimationFrame(pf)},{passive:true});pf()}
d.querySelectorAll('[data-ba]').forEach(function(w){var r=w.querySelector('input');function u(){w.style.setProperty('--p',r.value+'%')}r.addEventListener('input',u);u()});
${WOW ? `var fine=matchMedia('(hover:hover) and (pointer:fine)').matches;
var cu=d.querySelector('.cur');if(cu&&fine&&!rm){addEventListener('pointermove',function(e){cu.classList.add('on');cu.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)'},{passive:true})}
var pg=d.querySelector('.prog');if(pg){var pr=0;function pu(){pr=0;var m=d.documentElement.scrollHeight-innerHeight;pg.style.transform='scaleX('+(m>0?Math.min(1,scrollY/m):0)+')'}addEventListener('scroll',function(){if(!pr)pr=requestAnimationFrame(pu)},{passive:true});pu()}
var he=d.querySelector('.hero');if(he&&fine&&!rm){he.addEventListener('pointermove',function(e){var r=he.getBoundingClientRect();he.style.setProperty('--mx',(e.clientX-r.left)+'px');he.style.setProperty('--my',(e.clientY-r.top)+'px');he.classList.add('lit')});he.addEventListener('pointerleave',function(){he.classList.remove('lit')})}
if(fine&&!rm){d.querySelectorAll('.photo img,.hero .stack>img:first-child,.gal a img,.contact-cards a').forEach(function(el){el.classList.add('tilt');el.addEventListener('pointermove',function(e){var r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;el.classList.add('tilting');el.style.setProperty('--ry',(x*10).toFixed(2)+'deg');el.style.setProperty('--rx',(-y*10).toFixed(2)+'deg')});
el.addEventListener('pointerleave',function(){el.classList.remove('tilting');el.style.setProperty('--rx','0deg');el.style.setProperty('--ry','0deg')})});
d.querySelectorAll('main .btn.cta,.hdr .btn.cta').forEach(function(bt){bt.addEventListener('pointermove',function(e){var r=bt.getBoundingClientRect();bt.style.transform='translate('+((e.clientX-r.left-r.width/2)*.18).toFixed(1)+'px,'+((e.clientY-r.top-r.height/2)*.28).toFixed(1)+'px)'});bt.addEventListener('pointerleave',function(){bt.style.transform=''})})}
d.querySelectorAll('[data-plan]').forEach(function(pl){var cs=pl.querySelectorAll('.pchip'),pn=pl.querySelector('[data-pn]'),pt=pl.querySelector('[data-pt]'),ul=pl.querySelector('[data-pl]'),cl=pl.querySelector('[data-pc]');
function m(v){return '$'+(v%1?v.toFixed(2):v)}
function up(){var lo=0,hi=0,plus=false,n=0;ul.innerHTML='';cs.forEach(function(c){if(c.getAttribute('aria-pressed')!=='true')return;n++;lo+=+c.dataset.lo;hi+=+c.dataset.hi;if(c.hasAttribute('data-plus'))plus=true;var li=d.createElement('li');li.innerHTML='<span></span><span></span>';li.firstChild.textContent=c.querySelector('span').textContent;li.lastChild.textContent=c.querySelector('b').textContent;ul.appendChild(li)});
pn.textContent=n?n+(n>1?' services':' service'):'Nothing picked yet';pt.textContent=n?(lo===hi?m(lo):m(lo)+' – '+m(hi))+(plus?'+':''):'$0';cl.hidden=!n;pt.classList.remove('pop');void pt.offsetWidth;pt.classList.add('pop')}
cs.forEach(function(c){c.addEventListener('click',function(){c.setAttribute('aria-pressed',c.getAttribute('aria-pressed')!=='true');up()})});cl.addEventListener('click',function(){cs.forEach(function(c){c.setAttribute('aria-pressed','false')});up()})});` : ''}
d.querySelectorAll('[data-copy]').forEach(function(c){c.addEventListener('click',function(){var t=c.dataset.copy;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){c.textContent='Copied!';setTimeout(function(){c.textContent='Copy address'},1800)},function(){})})});
})();`;
fs.writeFileSync(path.join(OUT, 'site.js'), js);
console.log('built', OUT, JSON.stringify({ kind: KIND, type: TYPE.head.split("'")[1], theme: THEME, r: TYPE.r, hero: HERO, svc: SVC, gal: GAL, rv: RV, colors: [brand, cta] }));
