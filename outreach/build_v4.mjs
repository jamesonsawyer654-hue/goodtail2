// Usage: node outreach/build_v4.mjs <lead-slug> [--live]   (build.mjs calls this for site.json "design": 4)
// Design 4 (since 2026-12-04): a site that feels made for this one business, and that does things.
// - Their own photos lead: the hero uses their sharpest wide photo full-bleed, or a split layout that shows smaller photos
//   at their own size instead of stretching them blurry. A gallery with a lightbox (arrows, swipe, Escape).
// - Colors picked from their photos; type chosen by kind of business (restaurant, dojo, office, care, trade).
// - Live "Open now / Closed, opens ..." from their hours, today's row highlighted; animated counters for their numbers;
//   a review carousel; menu tabs on the home page and a searchable menu with category chips for restaurants.
// - Content appears with a gentle fade as you scroll (off when the visitor prefers reduced motion), a header that tightens
//   on scroll, a slide-down phone menu and a sticky call bar on phones.
// Every word comes from site.json (the business's own facts); nothing is invented here.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ME } from './lib/me.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'leads', slug, 'site.json'), 'utf8'));
if (/@invalid$/i.test(S.email || '')) delete S.email;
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
const small = (i) => imgs[i].replace(/\.jpg$/, 's.jpg');
const sharpWide = (i) => dims[i] && dims[i].w >= 1400 && dims[i].w >= dims[i].h * 1.2;
// Hero: the first sharp wide photo; otherwise the largest one, shown in a split layout at its own size.
const heroPool = ownN && ok.some((i) => i < ownN) ? ok.filter((i) => i < ownN) : ok;
const heroI = (Number.isInteger(S.heroIndex) && ok.includes(S.heroIndex) ? S.heroIndex : undefined) ?? heroPool.find(sharpWide) ?? [...heroPool].sort((a, b) => dims[b].w - dims[a].w)[0];
const SPLIT = heroI !== undefined && !sharpWide(heroI);
const others = ok.filter((i) => i !== heroI);
const pick = (n) => (others.length ? others[n % others.length] : heroI);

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
const pages = [['index.html', 'Home'], ['services.html', MENU ? 'Menu' : 'Services'], ['about.html', 'About'], ['contact.html', 'Contact']];
const blob = `${S.trade} ${S.stock || ''} ${S.name}`;
const KIND = S.kind4 || (MENU || /restaurant|pizz|cafe|café|bakery|deli|grill|diner|bistro|kitchen|tavern|pub\b|bar\b|sushi|taqueria|bbq|ice cream/i.test(blob) ? 'food'
  : /karate|martial|dojo|kung fu|taekwondo|tae kwon|jiu|mma|tang soo|kajukenbo|kenpo|kempo|boxing|krav/i.test(blob) ? 'dojo'
  : /law|attorney|legal|dental|dentist|dmd|orthodont|insurance|tax|account|cpa|chiro|medical|clinic|therap|financ/i.test(blob) ? 'office'
  : /barber/i.test(blob) ? 'barber'
  : /groom|salon|spa|nail|beauty|clean|maid|pet|florist|yoga|pilates|dance/i.test(blob) ? 'care' : 'trade');

// ---------- look ----------
const TYPE = {
  food: { head: "'Fraunces',Georgia,serif", body: "'Inter',system-ui,sans-serif", css: 'family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700', r: '14px', bg: '#fbf8f3', up: false },
  dojo: { head: "'Oswald','Arial Narrow',sans-serif", body: "'Inter',system-ui,sans-serif", css: 'family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600;700', r: '6px', bg: '#ffffff', up: true },
  office: { head: "'Newsreader',Georgia,serif", body: "'Inter',system-ui,sans-serif", css: 'family=Newsreader:opsz,wght@6..72,500;6..72,600&family=Inter:wght@400;500;600;700', r: '8px', bg: '#ffffff', up: false },
  care: { head: "'Outfit',system-ui,sans-serif", body: "'Inter',system-ui,sans-serif", css: 'family=Outfit:wght@600;700&family=Inter:wght@400;500;600;700', r: '18px', bg: '#fdfbfa', up: false },
  barber: { head: "'Oswald','Arial Narrow',sans-serif", body: "'Inter',system-ui,sans-serif", css: 'family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600;700', r: '4px', bg: '#ffffff', up: true },
  trade: { head: "'Archivo','Arial Narrow',sans-serif", body: "'Inter',system-ui,sans-serif", css: 'family=Archivo:wght@700;800&family=Inter:wght@400;500;600;700', r: '6px', bg: '#ffffff', up: true },
}[KIND];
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
const brand = palette ? palette[0] : hex(S.accent, '#1f3a5f');
const cta = palette ? palette[1] : hex(S.accent2, '#d9822b');

const css = `
:root{--brand:${brand};--brand-ink:${ink(brand)};--cta:${cta};--cta-ink:${ink(cta)};--ink:#17191c;--muted:#5b636c;--line:#e6e2dc;--bg:${TYPE.bg};
--soft:color-mix(in srgb,var(--brand) 7%,#fff);--r:${TYPE.r};--head:${TYPE.head};--body:${TYPE.body};--shadow:0 1px 2px rgba(20,20,20,.06),0 10px 30px rgba(20,20,20,.08)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:90px}
body{margin:0;font:400 17px/1.65 var(--body);color:var(--ink);background:var(--bg)}
img{max-width:100%;display:block;height:auto}a{color:var(--brand)}
:focus-visible{outline:3px solid var(--cta);outline-offset:3px}
.wrap{max-width:1180px;margin:0 auto;padding:0 22px}
h1,h2,h3{font-family:var(--head);line-height:1.08;margin:0 0 .45em;letter-spacing:-.01em}
h1{font-size:clamp(40px,5.6vw,70px);font-weight:700}h2{font-size:clamp(31px,3.6vw,46px);font-weight:700}h3{font-size:21px;font-weight:700;line-height:1.25}
${TYPE.up ? '.up h1,.up h2,.up .logo b{text-transform:uppercase;letter-spacing:.01em}' : ''}
p{margin:0 0 1em}
.pv{background:#111;color:#ddd;font:14px/1.45 system-ui,sans-serif;text-align:center;padding:8px 16px}.pv a{color:#ffd27a}
.hdr{position:sticky;top:0;z-index:40;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:saturate(1.4) blur(10px);border-bottom:1px solid transparent;transition:border-color .25s,box-shadow .25s}
.hdr.scrolled{border-color:var(--line);box-shadow:0 6px 24px rgba(0,0,0,.06)}
.nav{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:84px;transition:min-height .25s}.hdr.scrolled .nav{min-height:68px}
.logo{text-decoration:none;color:var(--ink);min-width:0}.logo b{display:block;font:700 26px/1.02 var(--head);color:var(--brand)}
.logo span{display:block;font-size:13.5px;color:var(--muted);margin-top:4px}
.links{display:flex;align-items:center;gap:28px}
.links a:not(.btn){color:var(--ink);text-decoration:none;font-weight:600;font-size:16px;position:relative;padding:4px 0}
.links a:not(.btn):after{content:"";position:absolute;left:0;right:0;bottom:-3px;height:3px;border-radius:3px;background:var(--cta);transform:scaleX(0);transform-origin:left;transition:transform .25s}
.links a:not(.btn):hover:after,.links a.on:after{transform:scaleX(1)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:14px 24px;border-radius:var(--r);font:700 16px/1.2 var(--body);text-decoration:none!important;border:2px solid transparent;white-space:nowrap;cursor:pointer;transition:transform .15s,box-shadow .2s,background .2s,color .2s}
.btn:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(0,0,0,.16)}.btn:active{transform:translateY(0)}
.btn.cta{background:var(--cta);color:var(--cta-ink)!important;border-color:var(--cta)}
.btn.ghost{border-color:rgba(255,255,255,.85);color:#fff}.btn.ghost:hover{background:#fff;color:var(--ink)!important}
.btn.line{border-color:var(--brand);color:var(--brand)}.btn.line:hover{background:var(--brand);color:var(--brand-ink)!important}
.btn svg{width:18px;height:18px;flex:none}
.burger{display:none;width:46px;height:46px;border:1px solid var(--line);border-radius:var(--r);background:#fff;cursor:pointer;position:relative}
.burger i,.burger i:before,.burger i:after{position:absolute;left:12px;width:20px;height:2px;background:var(--ink);border-radius:2px;transition:transform .25s,top .25s,opacity .2s;content:""}
.burger i{top:22px}.burger i:before{top:-7px;left:0}.burger i:after{top:7px;left:0}
.burger[aria-expanded=true] i{background:transparent}.burger[aria-expanded=true] i:before{top:0;transform:rotate(45deg)}.burger[aria-expanded=true] i:after{top:0;transform:rotate(-45deg)}
.pill{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;font-size:14.5px;font-weight:600;background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.28)}
.pill:before{content:"";width:9px;height:9px;border-radius:50%;background:#9aa3ad}.pill.open:before{background:#2ecc71;box-shadow:0 0 0 0 rgba(46,204,113,.6);animation:pulse 2s infinite}.pill.closed:before{background:#e0533d}
.pill.dark{background:#fff;color:var(--ink);border-color:var(--line)}
@keyframes pulse{70%{box-shadow:0 0 0 10px rgba(46,204,113,0)}100%{box-shadow:0 0 0 0 rgba(46,204,113,0)}}
.hero{position:relative;color:#fff;overflow:hidden;background:var(--brand)}
.hero .bg{position:absolute;inset:0;background:center/cover no-repeat;transform:scale(1.06);animation:kb 18s ease-out forwards}
@keyframes kb{to{transform:scale(1)}}
.hero.full:before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(8,9,11,.86),rgba(8,9,11,.55) 55%,rgba(8,9,11,.15))}
.hero .wrap{position:relative;z-index:2;padding-top:clamp(70px,10vw,130px);padding-bottom:clamp(70px,10vw,130px)}
.hero-in{max-width:690px}.hero h1{margin:16px 0 .3em}.hero .lead{font-size:clamp(18px,2vw,21px);margin:0 0 30px;color:rgba(255,255,255,.9);max-width:58ch}
.hero .row{display:flex;flex-wrap:wrap;gap:12px}.hero .proof{margin:26px 0 0;font-size:16px;color:rgba(255,255,255,.9)}
.hero.split{background:linear-gradient(135deg,var(--brand),color-mix(in srgb,var(--brand) 70%,#000))}
.hero.split .wrap{display:grid;grid-template-columns:1.02fr .98fr;gap:clamp(30px,5vw,70px);align-items:center;padding-top:clamp(50px,7vw,90px);padding-bottom:clamp(60px,8vw,100px)}
.stack{position:relative;padding:0 0 46px 46px}.stack img{border-radius:var(--r);box-shadow:0 24px 50px rgba(0,0,0,.35);width:100%;max-height:540px;object-fit:cover}
.stack .b{position:absolute;left:0;bottom:0;width:44%;border:6px solid #fff;border-radius:var(--r);box-shadow:0 18px 40px rgba(0,0,0,.35)}
.stars{color:#f5b400;letter-spacing:1px;margin-right:8px}
.band{background:#fff;border-bottom:1px solid var(--line)}
.band .wrap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px 40px;padding-top:26px;padding-bottom:26px}
.stat b{display:block;font:700 clamp(30px,3.4vw,40px)/1 var(--head);color:var(--brand)}.stat span{color:var(--muted);font-size:15px}
.ticks{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:10px 30px}
.ticks li,.checks li{position:relative;padding-left:28px;font-weight:500}
.ticks li:before,.checks li:before{content:"";position:absolute;left:3px;top:.4em;width:12px;height:7px;border-left:3px solid var(--cta);border-bottom:3px solid var(--cta);transform:rotate(-45deg)}
.sec{padding:clamp(64px,8vw,110px) 0}.sec.soft{background:var(--soft)}.sec.dark{background:#141619;color:#e9ebee}.sec.dark h2{color:#fff}
.kick{display:inline-block;font-weight:700;font-size:15px;color:var(--cta);margin-bottom:10px}
.two{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(30px,5vw,72px);align-items:center}.two.top{align-items:start}
.photo{margin:0;position:relative}.photo img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r);box-shadow:var(--shadow)}
.photo.tall img{aspect-ratio:4/5}
.checks{list-style:none;padding:0;margin:22px 0 26px}.checks li{margin:0 0 10px}
.head-row{display:flex;justify-content:space-between;align-items:end;gap:10px 24px;flex-wrap:wrap;margin-bottom:30px}.head-row h2{margin:0}
.more{font-weight:700;text-decoration:none;color:var(--ink);border-bottom:2px solid var(--cta);padding-bottom:2px;transition:color .2s}.more:hover{color:var(--brand)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
.card{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:26px;transition:transform .2s,box-shadow .2s,border-color .2s}
.card:hover{transform:translateY(-4px);box-shadow:var(--shadow);border-color:color-mix(in srgb,var(--brand) 30%,var(--line))}
.card h3{margin-bottom:8px}.price{font:700 20px var(--head);color:var(--cta);white-space:nowrap}.card .price{display:block;margin-top:12px}.svc summary .price{position:absolute;right:24px;top:22px}.svc.plain summary{padding-right:110px}.card p{margin:0;color:var(--muted)}.card .n{font:700 15px var(--head);color:var(--cta);margin-bottom:12px;display:block}
.svc details{background:#fff;border:1px solid var(--line);border-radius:var(--r);margin-bottom:12px;transition:box-shadow .2s}
.svc details[open]{box-shadow:var(--shadow)}
.svc summary{list-style:none;cursor:pointer;padding:22px 56px 22px 24px;position:relative}.svc summary::-webkit-details-marker{display:none}
.svc summary h3{margin:0}.svc summary p{margin:6px 0 0;color:var(--muted)}
.svc summary:after{content:"+";position:absolute;right:22px;top:18px;font:600 28px/1 var(--body);color:var(--brand);transition:transform .25s}
.svc details[open] summary:after{transform:rotate(45deg)}
.svc .body{padding:0 24px 22px;color:var(--muted)}.svc .body ul{margin:0;padding-left:20px}
.svc.plain summary{cursor:default}.svc.plain summary:after{display:none}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}
.tab{border:1px solid var(--line);background:#fff;border-radius:99px;padding:9px 18px;font:600 15px var(--body);cursor:pointer;color:var(--ink);transition:background .2s,color .2s,border-color .2s}
.tab[aria-selected=true],.tab.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.mlist{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;column-gap:48px}
.mlist li{padding:16px 0;border-bottom:1px dashed color-mix(in srgb,var(--ink) 18%,transparent)}
.mlist .it{display:flex;align-items:baseline;gap:12px;font-weight:700;font-size:17.5px}.mlist .it i{flex:1;border-bottom:2px dotted color-mix(in srgb,var(--ink) 22%,transparent);transform:translateY(-4px)}
.mlist .it span:last-child{white-space:nowrap;color:var(--brand)}.mlist p{margin:3px 0 0;color:var(--muted);font-size:15.5px}
.msec{margin-bottom:54px}.msec h2{margin-bottom:4px}.msec .note{color:var(--muted);margin:0 0 10px}
.chips{position:sticky;top:68px;z-index:20;background:color-mix(in srgb,var(--bg) 94%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);padding:12px 0}
.chips .wrap{display:flex;gap:8px;align-items:center;overflow-x:auto;scrollbar-width:none}.chips .wrap::-webkit-scrollbar{display:none}
.chips a{flex:none;text-decoration:none}.chips input{flex:1 0 180px;min-width:180px;margin-left:auto;border:1px solid var(--line);border-radius:99px;padding:9px 16px;font:500 15px var(--body);background:#fff}
.nores{display:none;color:var(--muted);font-size:18px;padding:20px 0}
.gal{columns:3 250px;column-gap:14px}
.gal a{display:block;margin:0 0 14px;border-radius:var(--r);overflow:hidden;break-inside:avoid;position:relative;cursor:zoom-in}
.gal img{width:100%;transition:transform .5s}.gal a:hover img{transform:scale(1.045)}
.lb{position:fixed;inset:0;z-index:100;background:rgba(8,9,11,.94);display:none;align-items:center;justify-content:center;touch-action:pan-y}
.lb.on{display:flex}.lb img{max-width:92vw;max-height:84vh;border-radius:6px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.lb button{position:absolute;background:rgba(255,255,255,.12);color:#fff;border:0;width:52px;height:52px;border-radius:50%;font:400 28px/1 system-ui;cursor:pointer;transition:background .2s}
.lb button:hover{background:rgba(255,255,255,.25)}.lb .x{top:18px;right:18px}.lb .p{left:18px}.lb .nx{right:18px}
.lb .ct{position:absolute;bottom:18px;left:0;right:0;text-align:center;color:#cfd3d8;font-size:14px}
.rvs{position:relative;max-width:860px}
.rv{display:none;margin:0}.rv.on{display:block;animation:fade .5s}
.rv p{font:600 clamp(22px,2.6vw,30px)/1.4 var(--head);margin:0 0 18px}.rv footer{color:var(--muted);font-weight:600}
.sec.dark .rv footer{color:#aab1b9}
.rvnav{display:flex;align-items:center;gap:10px;margin-top:28px}
.rvnav button{width:44px;height:44px;border-radius:50%;border:1px solid currentColor;background:none;color:inherit;font-size:20px;cursor:pointer;opacity:.85}
.dots{display:flex;gap:8px;margin-left:8px}.dots button{width:9px;height:9px;padding:0;border:0;border-radius:50%;background:currentColor;opacity:.3}.dots button.on{opacity:1;width:24px;border-radius:9px}
html:not(.js) .rv{display:block;margin-bottom:30px}html:not(.js) .rvnav{display:none}
@keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.faq details{border-bottom:1px solid var(--line);padding:18px 0}.faq details:first-of-type{border-top:1px solid var(--line)}
.faq summary{font-weight:700;font-size:18px;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:16px}.faq summary::-webkit-details-marker{display:none}
.faq summary:after{content:"+";font-size:24px;line-height:1;color:var(--brand);transition:transform .25s}.faq details[open] summary:after{transform:rotate(45deg)}
.faq details p{margin:10px 0 0;color:var(--muted)}
.visit{display:grid;grid-template-columns:.9fr 1.1fr;gap:0;background:#fff;border:1px solid var(--line);border-radius:var(--r);overflow:hidden;box-shadow:var(--shadow)}
.visit .info{padding:clamp(26px,4vw,44px)}.visit .info h2{margin-bottom:14px}
.facts{margin:0 0 22px}.facts div{display:grid;grid-template-columns:96px 1fr;gap:14px;padding:12px 0;border-top:1px solid var(--line)}
.facts dt{font-weight:700}.facts dd{margin:0;overflow-wrap:anywhere}.facts .big{font-size:21px;font-weight:700;text-decoration:none}
.hours{border-collapse:collapse;width:100%;max-width:380px}.hours td{padding:4px 8px 4px 0}.hours td+td{text-align:right;padding-right:0;white-space:nowrap}
.hours tr.today td{font-weight:700;color:var(--brand)}.hours tr.today td:first-child:after{content:" (today)";font-weight:500;color:var(--muted);font-size:14px}
.map{border:0;width:100%;height:100%;min-height:420px;display:block}
.copy{background:none;border:0;padding:0;font:600 14px var(--body);color:var(--brand);cursor:pointer;text-decoration:underline}
.cta-strip{background:var(--brand);color:var(--brand-ink);position:relative;overflow:hidden}
.cta-strip .wrap{display:flex;justify-content:space-between;align-items:center;gap:20px 32px;flex-wrap:wrap;padding-top:54px;padding-bottom:54px}
.cta-strip h2{margin:0}.cta-strip p{margin:8px 0 0;opacity:.9}
.phead{background:linear-gradient(135deg,var(--brand),color-mix(in srgb,var(--brand) 72%,#000));color:var(--brand-ink)}
.phead .wrap{padding-top:54px;padding-bottom:50px}.crumb{font-size:14px;opacity:.8;margin:0 0 10px}.crumb a{color:inherit}
.phead h1{font-size:clamp(36px,4.6vw,56px);margin:0}.phead .sub{margin:14px 0 0;max-width:64ch;opacity:.9;font-size:18px}
.box{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:24px}.box h3{margin-bottom:8px}.box p:last-child{margin:0}
.aside>*+*{margin-top:20px}
.contact-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-bottom:36px}
.contact-cards a{display:block;text-decoration:none;color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px;transition:transform .2s,box-shadow .2s}
.contact-cards a:hover{transform:translateY(-3px);box-shadow:var(--shadow)}.contact-cards b{display:block;font-size:19px;color:var(--brand);margin-top:4px;overflow-wrap:anywhere}.contact-cards span{color:var(--muted);font-size:15px}
.ftr{background:#121417;color:#b9bfc6;font-size:15px}.ftr a{color:#fff;text-decoration:none}.ftr a:hover{text-decoration:underline}
.ftr-grid{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:34px;padding-top:58px;padding-bottom:36px}
.ftr-name{font:700 24px/1.1 var(--head);color:#fff;margin-bottom:10px}.ftr h4{margin:0 0 10px;color:#fff;font-size:15px}.ftr p{margin:0}
.ftr .hours td{padding:2px 8px 2px 0}.ftr .hours tr.today td{color:#fff}.ftr .hours tr.today td:first-child:after{color:#8b929a}
.fine{border-top:1px solid #262a30;padding-top:18px;padding-bottom:26px;font-size:13px;color:#858c94}
.callbar{display:none}
.js [data-r]{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s ease}
.js [data-r].in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important;scroll-behavior:auto!important}.js [data-r]{opacity:1;transform:none}}
@media (max-width:960px){
 .burger{display:block}
 .links{position:absolute;left:0;right:0;top:100%;flex-direction:column;align-items:stretch;gap:0;background:var(--bg);border-bottom:1px solid var(--line);padding:6px 22px 20px;box-shadow:0 20px 30px rgba(0,0,0,.08);
  transform:translateY(-8px);opacity:0;visibility:hidden;transition:opacity .2s,transform .2s,visibility .2s}
 .links.open{transform:none;opacity:1;visibility:visible}.links a:not(.btn){padding:14px 0;border-bottom:1px solid var(--line)}.links a:not(.btn):after{display:none}.links .btn{margin-top:16px}
 .two,.hero.split .wrap,.visit{grid-template-columns:1fr}.mlist{grid-template-columns:1fr}.ftr-grid{grid-template-columns:1fr 1fr}
 .stack{padding:0 0 30px 30px}.map{min-height:300px}
}
@media (max-width:640px){
 body{font-size:16.5px;padding-bottom:74px}.wrap{padding:0 18px}
 .nav,.hdr.scrolled .nav{min-height:66px}.logo b{font-size:21px}.logo span{font-size:12.5px}
 .hero.full:before{background:linear-gradient(180deg,rgba(8,9,11,.55),rgba(8,9,11,.82))}.hero .row .btn{flex:1 1 100%}
 .facts div{grid-template-columns:1fr;gap:2px}.ftr-grid{grid-template-columns:1fr}.chips{top:66px}
 .callbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;gap:8px;padding:10px;background:#fff;border-top:1px solid var(--line);box-shadow:0 -6px 20px rgba(0,0,0,.08)}.callbar .btn{flex:1;padding:13px 10px}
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
  pin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z"/></svg>',
};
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
${banner}
<header class="hdr"><div class="wrap nav"><a class="logo" href="index.html"><b>${esc(logo)}</b><span>${esc(trade)} · ${esc(where)}</span></a>
<nav class="links" id="nav" aria-label="Main">${nav}<a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a></nav>
<button class="burger" aria-label="Menu" aria-expanded="false" aria-controls="nav"><i></i></button></div></header>
<main>${body}</main>
<footer class="ftr"><div class="wrap ftr-grid">
<div><div class="ftr-name">${esc(logo)}</div><p>${esc(S.footerBlurb || S.intro)}</p></div>
<div><h4>Contact</h4><p><a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? `<br><a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}<br>${esc(S.address || where)}${S.address ? `<br><a href="${dirUrl}">Get directions</a>` : ''}</p></div>
<div><h4>${S.hours?.length ? 'Hours' : 'Pages'}</h4>${S.hours?.length ? hoursTable() : `<p>${pages.map(([f, l]) => `<a href="${f}">${l}</a>`).join('<br>')}</p>`}</div>
</div><div class="wrap fine">© ${new Date().getFullYear()} ${esc(S.name)}${LIVE ? '' : ` · Website preview${usingStock ? (ownN ? ', with some stock photos as placeholders' : ', with stock photos as placeholders') : ''}`}</div></footer>
<div class="callbar"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}Call</a>${textOk ? `<a class="btn line" href="${sms(S.phone)}">Text</a>` : S.address ? `<a class="btn line" href="${dirUrl}">${icon.pin}Directions</a>` : `<a class="btn line" href="contact.html">Contact</a>`}</div>
<script src="site.js" defer></script>
</body></html>`;
}

const img = (i, cls = '', alt = `${logo}, ${where}`, lazy = true) => (i === undefined || !imgs[i] ? '' : `<img src="${imgs[i]}"${dims[i] ? ` width="${Math.min(1600, dims[i].w)}" height="${Math.round(Math.min(1600, dims[i].w) * dims[i].h / dims[i].w)}"` : ''} alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ''}${cls ? ` class="${cls}"` : ''}>`);
const pageHead = (crumb, title, sub) => `<section class="phead"><div class="wrap"><p class="crumb"><a href="index.html">Home</a> / ${esc(crumb)}</p><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div></section>`;
const strip = `<section class="cta-strip"><div class="wrap" data-r><div><h2>${esc(S.stripTitle || (MENU ? 'Hungry? Give us a call.' : `${callWord} ${S.phone}`))}</h2><p>${esc(S.stripText || S.hoursShort || (S.address ? S.address : where))}</p></div>
<div class="hero-row" style="display:flex;gap:12px;flex-wrap:wrap"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(MENU ? `Call ${S.phone}` : 'Call now')}</a>${S.bookUrl ? `<a class="btn ghost" href="${esc(S.bookUrl)}">Book online</a>` : textOk ? `<a class="btn ghost" href="${sms(S.phone)}">Send a text</a>` : S.address ? `<a class="btn ghost" href="${dirUrl}">Get directions</a>` : S.email ? `<a class="btn ghost" href="mailto:${esc(S.email)}">Email us</a>` : ''}</div></div></section>`;

// Numbers from their own trust facts ("33 years", "289 reviews") count up as they scroll into view.
const stats = []; const ticks = [];
for (const t of S.trust || []) {
  const s = Array.isArray(t) ? t.join(' ') : t;
  const m = s.match(/^(\d{1,3}(?:,\d{3})*)(\+?)\s+(.+)$/);
  if (m && !/^\d+(st|nd|rd|th)\b/.test(s)) stats.push({ n: +m[1].replace(/,/g, ''), plus: m[2], label: m[3] }); else ticks.push(s);
}
const band = stats.length || ticks.length ? `<div class="band"><div class="wrap" data-r>${stats.map((x) => `<div class="stat"><b data-count="${x.n}">${x.n.toLocaleString('en-US')}${x.plus}</b><span>${esc(x.label)}</span></div>`).join('')}${ticks.length ? `<ul class="ticks">${ticks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div></div>` : '';
const checks = (S.highlights || []).length ? `<ul class="checks">${S.highlights.map((h) => `<li><b>${esc(h.title)}.</b> ${esc(h.text)}</li>`).join('')}</ul>` : '';

const galImgs = usingStock ? [] : ok;
const galleryTitle = S.galleryTitle || (KIND === 'food' ? 'From our kitchen' : KIND === 'dojo' ? 'On the mat' : KIND === 'barber' ? 'Fresh cuts' : KIND === 'office' ? 'Our office' : 'Our work');
const gallery = (n) => galImgs.length >= 4 ? `<section class="sec"><div class="wrap"><div class="head-row" data-r><div><span class="kick">Photos</span><h2>${esc(galleryTitle)}</h2></div><span class="muted">Tap a photo to see it bigger</span></div>
<div class="gal" data-r>${galImgs.slice(0, n).map((i) => `<a href="${imgs[i]}" data-lb>${`<img src="${small(i)}" alt="${esc(`${logo}, ${where}`)}" loading="lazy"${dims[i] ? ` width="800" height="${Math.round(800 * dims[i].h / dims[i].w)}"` : ''}>`}</a>`).join('')}</div></div></section>` : '';

const reviewsBlock = (dark) => reviews.length ? `<section class="sec${dark ? ' dark' : ' soft'}"><div class="wrap"><div class="head-row" data-r><div><span class="kick">${esc(S.reviewSource ? `${S.reviewSource} reviews` : 'Reviews')}</span><h2>${esc(S.reviewsTitle || (KIND === 'food' ? 'What our guests say' : KIND === 'dojo' ? 'What families say' : KIND === 'barber' ? 'What clients say' : 'What customers say'))}</h2></div>${S.reviewsUrl ? `<a class="more" href="${esc(S.reviewsUrl)}">Read all reviews</a>` : ''}</div>
<div class="rvs" data-r>${reviews.map((r, i) => `<blockquote class="rv${i ? '' : ' on'}"><p>“${esc(r.text)}”</p><footer>${S.stars ? `<span class="stars" aria-label="${S.stars} out of 5 stars">${'★'.repeat(S.stars)}</span>` : ''}${esc(r.author)}</footer></blockquote>`).join('')}
${reviews.length > 1 ? `<div class="rvnav"><button class="rp" aria-label="Previous review">‹</button><button class="rn" aria-label="Next review">›</button><div class="dots">${reviews.map((_, i) => `<button aria-label="Review ${i + 1}"${i ? '' : ' class="on"'}></button>`).join('')}</div></div>` : ''}</div></div></section>` : '';

const svcNames = S.services.map((x) => x.title);
const faqs = [
  MENU ? ["What's on the menu?", `${(t => t.charAt(0).toUpperCase() + t.slice(1))(listJoin(MENU.map((g) => g.title.toLowerCase())))}. The menu page has everything, with prices.`]
    : [KIND === 'dojo' ? 'What classes do you offer?' : 'What services do you offer?', `${listJoin(svcNames.slice(0, 8))}${svcNames.length > 8 ? ', and more' : ''}.`],
  ...(S.address ? [['Where are you?', `${S.address}.`]] : S.areas?.length ? [['What areas do you serve?', `${listJoin(S.areas)}${S.areaNote ? `. ${S.areaNote}` : ' and nearby'}.`]] : []),
  ...(S.quote ? [['Do you offer free quotes?', `Yes. ${callWord} ${S.phone} for a free quote.`]] : []),
  ...(S.hoursShort || S.hours?.length ? [['What are your hours?', S.hoursShort || S.hours.map(([d, h]) => `${d}: ${h}`).join(', ')]] : []),
  ...(S.faq || []),
  [MENU ? 'How do I order or book a table?' : KIND === 'dojo' ? 'How do I sign up or try a class?' : 'How do I get started?', `${S.bookUrl ? 'Book online any time, or c' + callWord.slice(1) : callWord} ${S.phone}${S.email ? `, or email ${S.email}` : ''}.`],
];
const faqBlock = `<section class="sec"><div class="wrap two top"><div class="faq" data-r><span class="kick">Good to know</span><h2>Common questions</h2>${faqs.map(([q, a], i) => `<details${i ? '' : ' open'}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
<figure class="photo tall" data-r>${img(pick(3))}</figure></div></section>`;

const visit = `<section class="sec soft"><div class="wrap"><div class="visit" data-r><div class="info"><span class="kick">${S.address ? 'Visit us' : 'Get in touch'}</span><h2>${esc(S.address ? `Find ${logo}` : `Contact ${logo}`)}</h2>${openPill(true)}
<dl class="facts" style="margin-top:18px"><div><dt>Phone</dt><dd><a class="big" href="${tel(S.phone)}">${esc(S.phone)}</a></dd></div>
${S.email ? `<div><dt>Email</dt><dd><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></dd></div>` : ''}
<div><dt>${S.address ? 'Address' : 'Area'}</dt><dd>${esc(S.address || (S.areas?.length ? listJoin(S.areas) : where))}${S.address ? `<br><a href="${dirUrl}">Get directions</a> · <button class="copy" data-copy="${esc(S.address)}">Copy address</button>` : ''}</dd></div>
${S.hours?.length ? `<div><dt>Hours</dt><dd>${hoursTable()}</dd></div>` : ''}</dl>
<a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a></div>
<iframe class="map" loading="lazy" title="Map of ${esc(S.address ? S.name : where)}" src="https://www.google.com/maps?q=${mapQ}&amp;output=embed"></iframe></div></div></section>`;

const menuItems = (items) => items.map((i) => `<li><div class="it"><span>${esc(i.name)}</span>${i.price ? `<i></i><span>${esc(String(i.price))}</span>` : ''}</div>${i.desc ? `<p>${esc(i.desc)}</p>` : ''}</li>`).join('');
const menuPeek = MENU ? `<section class="sec soft"><div class="wrap"><div class="head-row" data-r><div><span class="kick">Our menu</span><h2>From the menu</h2></div><a class="more" href="services.html">See the full menu</a></div>
<div data-tabs data-r><div class="tabs" role="tablist">${MENU.map((g, i) => `<button class="tab" role="tab" aria-selected="${i ? 'false' : 'true'}" aria-controls="mt${i}" id="tb${i}">${esc(g.title)}</button>`).join('')}</div>
${MENU.map((g, i) => `<div class="tp" role="tabpanel" id="mt${i}" aria-labelledby="tb${i}"${i ? ' hidden' : ''}><ul class="mlist">${menuItems(g.items.slice(0, 6))}</ul></div>`).join('')}</div></div></section>` : '';
const svcCards = `<section class="sec soft"><div class="wrap"><div class="head-row" data-r><div><span class="kick">${KIND === 'dojo' ? 'Programs' : 'What we do'}</span><h2>${esc(S.servicesTitle || (KIND === 'dojo' ? 'Classes' : MENU ? 'What we offer' : 'Services'))}</h2></div><a class="more" href="services.html">${KIND === 'dojo' ? 'All classes' : 'All services'}</a></div>
<div class="cards" data-r>${S.services.slice(0, 6).map((s, i) => `<div class="card"><span class="n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}${s.price ? `<span class="price">${esc(s.price)}</span>` : ''}</div>`).join('')}</div></div></section>`;

// HOME
const second = others[0];
const heroHtml = SPLIT
  ? `<section class="hero split"><div class="wrap"><div class="hero-in">${openPill()}<h1>${esc(h1)}</h1><p class="lead">${esc(S.intro)}</p>
<div class="row"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a>${S.bookUrl ? `<a class="btn ghost" href="${esc(S.bookUrl)}">Book online</a>` : ''}<a class="btn ghost" href="services.html">${MENU ? 'See the menu' : KIND === 'dojo' ? 'Our classes' : 'Our services'}</a></div>
${S.proof ? `<p class="proof">${S.stars ? `<span class="stars">${'★'.repeat(S.stars)}</span>` : ''}${esc(S.proof)}</p>` : ''}</div>
${imgs[heroI] ? `<div class="stack">${img(heroI, '', `${logo}, ${where}`, false)}${second !== undefined && dims[second] ? `<img class="b" src="${small(second)}" alt="${esc(logo)}">` : ''}</div>` : ''}</div></section>`
  : `<section class="hero full">${imgs[heroI] ? `<div class="bg" style="background-image:url('${imgs[heroI]}')"></div>` : ''}<div class="wrap"><div class="hero-in">${openPill()}<h1>${esc(h1)}</h1><p class="lead">${esc(S.intro)}</p>
<div class="row"><a class="btn cta" href="${tel(S.phone)}">${icon.phone}${esc(callBtn)}</a>${S.bookUrl ? `<a class="btn ghost" href="${esc(S.bookUrl)}">Book online</a>` : textOk ? `<a class="btn ghost" href="${sms(S.phone)}">Send a text</a>` : `<a class="btn ghost" href="services.html">${MENU ? 'See the menu' : KIND === 'dojo' ? 'Our classes' : 'Our services'}</a>`}</div>
${S.proof ? `<p class="proof">${S.stars ? `<span class="stars">${'★'.repeat(S.stars)}</span>` : ''}${esc(S.proof)}</p>` : ''}</div></div></section>`;

fs.writeFileSync(path.join(OUT, 'index.html'), shell('index.html', `${logo} | ${h1}`, `
${heroHtml}
${band}
<section class="sec"><div class="wrap two"><div data-r><span class="kick">${KIND === 'food' ? 'Our story' : 'About us'}</span><h2>${esc(S.headline || `About ${logo}`)}</h2>${(S.about?.paragraphs || []).slice(0, 2).map((p) => `<p>${esc(p)}</p>`).join('')}${checks}<a class="more" href="about.html">More about us</a></div>
<figure class="photo" data-r>${img(pick(1))}</figure></div></section>
${menuPeek || svcCards}
${gallery(9)}
${reviewsBlock(KIND !== 'food')}
${faqBlock}
${visit}
${strip}`));

// SERVICES / MENU
const svcList = `<div class="svc${S.services.some((s) => s.items?.length) ? '' : ' plain'}">${S.services.map((s, i) => s.items?.length
  ? `<details${i ? '' : ' open'} data-r><summary><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}</summary><div class="body"><ul>${s.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></details>`
  : `<details open data-r><summary onclick="return false"><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}${s.price ? `<span class="price">${esc(s.price)}</span>` : ''}</summary></details>`).join('')}</div>`;
const servicesBody = MENU
  ? `${pageHead('Menu', S.menuH1 || 'Our menu', S.menuIntro)}
<div class="chips"><div class="wrap">${MENU.map((g, i) => `<a class="tab" href="#m${i}">${esc(g.title)}</a>`).join('')}<input type="search" placeholder="Search the menu" aria-label="Search the menu" data-msearch></div></div>
<section class="sec" style="padding-top:44px"><div class="wrap"><p class="nores">Nothing on the menu matches that. Try another word.</p>${MENU.map((g, i) => `<div class="msec" id="m${i}" data-r><h2>${esc(g.title)}</h2>${g.note ? `<p class="note">${esc(g.note)}</p>` : ''}<ul class="mlist">${menuItems(g.items)}</ul></div>`).join('')}</div></section>
<section class="sec soft"><div class="wrap"><div class="head-row" data-r><div><span class="kick">More than dinner</span><h2>What we offer</h2></div></div><div class="cards" data-r>${S.services.map((s) => `<div class="card"><h3>${esc(s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}</div>`).join('')}</div></div></section>`
  : `${pageHead(KIND === 'dojo' ? 'Classes' : 'Services', S.servicesH1 || (KIND === 'dojo' ? 'Classes and programs' : `${trade} services`), S.servicesIntro)}
<section class="sec"><div class="wrap two top">${svcList}
<div class="aside" data-r><figure class="photo">${img(pick(2))}</figure>
${S.areas?.length ? `<div class="box"><h3>Where we work</h3><p>${esc(listJoin(S.areas))}${S.areaNote ? `. ${esc(S.areaNote)}` : ' and nearby'}.</p></div>` : ''}
<div class="box"><h3>${S.quote ? 'Free quotes' : 'Questions?'}</h3><p>${callWord} <a href="${tel(S.phone)}">${esc(S.phone)}</a>${S.email ? ` or email <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}.</p></div></div></div></section>`;
fs.writeFileSync(path.join(OUT, 'services.html'), shell('services.html', `${MENU ? 'Menu' : 'Services'} | ${logo}`, `${servicesBody}\n${strip}`));

// ABOUT
fs.writeFileSync(path.join(OUT, 'about.html'), shell('about.html', `About | ${logo}`, `
${pageHead('About', S.about?.title || `About ${logo}`)}
<section class="sec"><div class="wrap two top"><div data-r>${(S.about?.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('')}${checks}</div>
<figure class="photo tall" data-r>${img(pick(4))}</figure></div></section>
${band}
${S.values?.length ? `<section class="sec soft"><div class="wrap"><h2 data-r>What we stand for</h2><div class="cards" data-r>${S.values.map((v) => `<div class="card"><h3>${esc(v.title)}</h3>${v.text ? `<p>${esc(v.text)}</p>` : ''}</div>`).join('')}</div></div></section>` : ''}
${gallery(12)}
${reviewsBlock(true)}${strip}`));

// CONTACT
fs.writeFileSync(path.join(OUT, 'contact.html'), shell('contact.html', `Contact | ${logo}`, `
${pageHead('Contact', S.contactTitle || `Contact ${logo}`, S.contactIntro)}
<section class="sec" style="padding-bottom:20px"><div class="wrap"><div class="contact-cards" data-r>
<a href="${tel(S.phone)}"><span>${textOk ? 'Call or text' : 'Call'}</span><b>${esc(S.phone)}</b></a>
${S.email ? `<a href="mailto:${esc(S.email)}"><span>Email</span><b>${esc(S.email)}</b></a>` : ''}
${S.address ? `<a href="${dirUrl}"><span>Directions</span><b>${esc(S.address)}</b></a>` : ''}
</div></div></section>
${visit}`));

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
lb.innerHTML='<img alt=""><button class="x" aria-label="Close">×</button><button class="p" aria-label="Previous photo">‹</button><button class="nx" aria-label="Next photo">›</button><div class="ct"></div>';b.appendChild(lb);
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
d.querySelectorAll('[data-copy]').forEach(function(c){c.addEventListener('click',function(){var t=c.dataset.copy;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){c.textContent='Copied!';setTimeout(function(){c.textContent='Copy address'},1800)},function(){})})});
})();`;
fs.writeFileSync(path.join(OUT, 'site.js'), js);
console.log('built', OUT, fs.readdirSync(OUT));
