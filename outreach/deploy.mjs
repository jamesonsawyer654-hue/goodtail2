// Usage: NODE_USE_ENV_PROXY=1 node outreach/deploy.mjs <slug>   (proxy env var is required so the token gets injected)
// Publishes outreach/sites/<slug> to Netlify (creates the site once, re-deploys after).
// The Netlify token is injected by the environment's network proxy; no key is read here.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const dir = path.join(ROOT, 'sites', slug);
const metaFile = path.join(ROOT, 'leads', slug, 'deploy.json');
const API = 'https://api.netlify.com/api/v1';
const H = { authorization: 'Bearer proxy-injected' };

let meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : null;
if (!meta) {
  const base = slug.replace(/-(is|a|family|owned|retail|services)\b.*$/, '').slice(0, 30).replace(/-$/, '');
  const name = `${base}-preview-${Math.random().toString(36).slice(2, 6)}`;
  const r = await fetch(`${API}/sites`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
  if (!r.ok) throw new Error(`create site ${r.status} ${await r.text()}`);
  const s = await r.json();
  meta = { siteId: s.id, name: s.name, url: s.ssl_url || s.url };
  // The Netlify team requires a login to view sites by default; previews must be public.
  await fetch(`${API}/sites/${s.id}`, { method: 'PATCH', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ sso_login_context: 'non_production', sso_login: false }) });
}
const zip = path.join(ROOT, 'leads', slug, 'site.zip');
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.'], { cwd: dir });
const d = await fetch(`${API}/sites/${meta.siteId}/deploys`, { method: 'POST', headers: { ...H, 'content-type': 'application/zip' }, body: fs.readFileSync(zip) });
if (!d.ok) throw new Error(`deploy ${d.status} ${await d.text()}`);
const dep = await d.json();
for (let i = 0; i < 30; i++) {
  const s = await (await fetch(`${API}/deploys/${dep.id}`, { headers: H })).json();
  if (s.state === 'ready') break;
  if (s.state === 'error') throw new Error('deploy error ' + s.error_message);
  await new Promise((r) => setTimeout(r, 2000));
}
meta.deployedAt = new Date().toISOString();
fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
const live = await fetch(meta.url);
console.log(`${live.status === 200 ? 'LIVE' : 'NOT LIVE (' + live.status + ')'}: ${meta.url}`);
