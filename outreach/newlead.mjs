// Usage: node outreach/newlead.mjs <specs.json>
// Turns short lead specs (a JSON array) into leads/<slug>/site.json in the current design. Skips any lead that already
// has an email.json (already pitched), so it never changes the preview of a business that has been emailed.
//
// Spec fields (facts from the business's own pages and real reviews only; never invent anything):
//   slug, name, trade ("pressure washing"), city, state (two letters), phone, email, intro (one or two specific sentences),
//   services [[title, text], ...] or [{title, text, items}], about [paragraph, ...], stock (lib/stock.json trade) or images,
//   accent (dark brand color), accent2 (button color).
// Optional: short ("Patriot Pressure Washing"), logoName, where ("Henry County, GA"), style ("work" | "care"),
//   text (true when they say "call or text"), quote (true when they offer free quotes/estimates), address, areas [...],
//   areaNote, hours [[days, hours], ...], hoursShort, h1, headline (their own slogan), proof ("All 23 Facebook reviewers
//   recommend us"), stars (only a real Google/Yelp average, rounded), trust [fact, ...], highlights [[title, text], ...],
//   menu [{title, note, items: [{name, desc, price}]}] for restaurants (their own menu, their prices), menuIntro,
//   servicesIntro, aboutTitle, reviews [[text, author], ...], reviewSource ("Google"), reviewsUrl, contactTitle,
//   contactIntro, footerBlurb, oldUrl.
//   pitch: { first (owner's first name, only if public), source ("Facebook page"), hook (one true, specific sentence about
//   them), why, dead (their dead business.site address), reviews (number of reviews), short, subject }.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('.', import.meta.url).pathname;
const specs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const pairs = (a, k1, k2) => (a || []).map((x) => (Array.isArray(x) ? { [k1]: x[0], [k2]: x[1] } : x));
const need = ['slug', 'name', 'trade', 'city', 'state', 'phone', 'email', 'intro', 'services', 'about'];

for (const L of specs) {
  const missing = need.filter((k) => !L[k] || (Array.isArray(L[k]) && !L[k].length));
  if (!L.stock && !L.images?.length) missing.push('stock or images');
  if (missing.length) { console.error('SKIP', L.slug, 'missing', missing.join(', ')); continue; }
  const dir = path.join(ROOT, 'leads', L.slug);
  if (fs.existsSync(path.join(dir, 'email.json'))) { console.log('SKIP', L.slug, '(already has email.json)'); continue; }
  const where = L.where || `${L.city}, ${L.state}`;
  const trade = L.trade.charAt(0).toUpperCase() + L.trade.slice(1);
  const S = {
    design: 5, name: L.name, alias: L.slug, trade: L.trade, subtitle: where, city: L.city, state: L.state.toUpperCase(),
    phone: L.phone, email: L.email, intro: L.intro,
    tagline: `${trade} in ${where}`, metaDescription: `${L.name}, ${where}. ${L.intro}`.slice(0, 300),
    services: pairs(L.services, 'title', 'text'), highlights: pairs(L.highlights, 'title', 'text'),
    about: { title: L.aboutTitle || `About ${L.short || L.name}`, paragraphs: L.about },
    reviews: pairs(L.reviews, 'text', 'author'), hours: L.hours || [],
    stock: L.stock, images: L.images || [], accent: L.accent, accent2: L.accent2,
    pitch: { to: L.email, ...(L.pitch || {}) },
  };
  for (const k of ['short', 'logoName', 'style', 'text', 'quote', 'address', 'areas', 'areaNote', 'hoursShort', 'h1', 'headline', 'proof',
    'stars', 'trust', 'servicesIntro', 'reviewSource', 'reviewsUrl', 'contactTitle', 'contactIntro', 'footerBlurb', 'oldUrl', 'values', 'menu', 'menuH1', 'menuIntro', 'photosFrom', 'bookUrl', 'servicesTitle', 'galleryTitle', 'reviewsTitle', 'kind4', 'keepAccent', 'fillStock', 'heroIndex', 'look', 'sections', 'team', 'teamTitle', 'faq', 'beforeAfter', 'beforeAfterTitle', 'beforeAfterHome', 'siteEmail', 'pages', 'bookLabel', 'wow', 'future', 'accent3', 'planner', 'plannerTitle', 'plannerIntro', 'plannerNote', 'plannerCta', 'ribbon', 'aboutIndex']) {
    if (L[k] !== undefined) S[k] = L[k];
  }
  if (L.short && !S.pitch.short) S.pitch.short = L.short;
  const copy = JSON.stringify(S);
  if (/[–—]\s|\s[–—]/.test(copy)) console.warn('NOTE', L.slug, 'uses a dash as punctuation; plain commas read less like AI copy');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'site.json'), JSON.stringify(S, null, 2));
  console.log('wrote', L.slug, S.state);
}
