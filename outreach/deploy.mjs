// Usage: NODE_USE_ENV_PROXY=1 node outreach/deploy.mjs <slug> [link-name]
// Publishes outreach/sites/<slug> as its own preview link on ONE shared Netlify site:
//   https://<link-name>--<SITE>.netlify.app
// These are draft ("branch") deploys: unlike production deploys they don't spend the free plan's
// monthly credits, and every business keeps its own link. Nothing is stored locally, so this keeps
// working after the container is reset. The Netlify token is injected by the network proxy.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const SITE = 'sawyer-web-previews';
const API = 'https://api.netlify.com/api/v1';
const H = { authorization: 'Bearer proxy-injected' };
export async function api(p, opts = {}) {
  const r = await fetch(API + p, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  if (!r.ok) throw new Error(`${opts.method || 'GET'} ${p} -> ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}
export const json = (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export async function previewSite() {
  let site = (await api(`/sites?name=${SITE}&filter=all&per_page=100`)).find((s) => s.name === SITE);
  if (!site) {
    site = await api('/sites', json('POST', { name: SITE }));
    // The team default requires a Netlify login to view anything; previews must be public.
    await api(`/sites/${site.id}`, json('PATCH', { sso_login_context: 'non_production', sso_login: false }));
  }
  return site;
}

// Uploads a folder as a deploy of `siteId` (only files Netlify doesn't already have) and waits until it's ready.
// `params` go into the deploy request, e.g. { draft: true, branch: 'name' } for a preview link.
export async function pushFiles(siteId, dir, params = {}) {
  const files = {};
  const bySha = {};
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) return walk(f);
    const sha = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
    files['/' + path.relative(dir, f).split(path.sep).join('/')] = sha;
    bySha[sha] = f;
  });
  walk(dir);
  const dep = await api(`/sites/${siteId}/deploys`, json('POST', { files, ...params }));
  for (const sha of dep.required || []) {
    const rel = Object.keys(files).find((k) => files[k] === sha);
    await api(`/deploys/${dep.id}/files${rel.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: fs.readFileSync(bySha[sha]),
    });
  }
  for (let i = 0; i < 45; i++) {
    const { state } = await api(`/deploys/${dep.id}`);
    if (state === 'ready') return dep.id;
    if (state === 'error') throw new Error('Netlify deploy failed');
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('Netlify deploy did not finish in time');
}

export async function deploy(slug, alias = slug) {
  alias = alias.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const dir = path.join(new URL('.', import.meta.url).pathname, 'sites', slug);
  const site = await previewSite();
  await pushFiles(site.id, dir, { draft: true, branch: alias });
  const url = `https://${alias}--${site.name}.netlify.app`;
  const live = await fetch(url);
  if (live.status !== 200) throw new Error(`Preview not reachable (${live.status}): ${url}`);
  return url;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log('LIVE:', await deploy(process.argv[2], process.argv[3]));
