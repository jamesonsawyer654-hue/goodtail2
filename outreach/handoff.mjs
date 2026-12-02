// Hand a sold site to its owner. Nothing stays hosted by us: the site ends up in the owner's own free Netlify account.
//
//   NODE_USE_ENV_PROXY=1 node outreach/handoff.mjs publish <slug>
//     Builds the finished version (no preview banner, visible to Google), checks it on desktop and phone,
//     puts it online as its own Netlify site, and writes the "your site is ready, pay by PayPal" email
//     to leads/<slug>/finished-email.json.
//
//   node outreach/handoff.mjs claim <slug>
//     After they've paid: writes the email with their claim link to leads/<slug>/claim-email.json.
//     Clicking the link moves the site into their own free Netlify account.
//
// Claim links are signed with a Netlify OAuth app created by the same Netlify user as the API token:
// NETLIFY_OAUTH_CLIENT_ID and NETLIFY_OAUTH_CLIENT_SECRET must be set as environment variables.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { finishedEmail, claimEmail } from './lib/pitch.mjs';
import { ME } from './lib/me.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const [cmd, slug] = process.argv.slice(2);
if (!['publish', 'claim'].includes(cmd) || !slug) { console.error('Usage: handoff.mjs publish|claim <slug>'); process.exit(1); }
const dir = path.join(ROOT, 'leads', slug);
const S = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
const stateFile = path.join(dir, 'handoff.json');
const TOOL = 'sawyer-web';
const b64u = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

if (cmd === 'publish') {
  const { api, json, pushFiles } = await import('./deploy.mjs');
  const node = (script, ...args) => execFileSync('node', [path.join(ROOT, script), ...args], { stdio: ['ignore', 'pipe', 'inherit'] }).toString();
  node('build.mjs', slug, '--live');
  const check = node('check.mjs', `${slug}-live`);
  if (!check.startsWith('OK')) { console.error(check); process.exit(1); }

  const prev = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null;
  let site;
  let sessionId = prev?.sessionId;
  if (prev?.siteId) site = await api(`/sites/${prev.siteId}`);
  else {
    // session_id ties the site to the claim link made later.
    sessionId = crypto.randomUUID();
    const base = (S.alias || slug).slice(0, 40);
    for (const name of [base, `${base}-${crypto.randomBytes(2).toString('hex')}`]) {
      try { site = await api('/sites', json('POST', { name, created_via: TOOL, session_id: sessionId })); break; }
      catch (e) { if (!/422/.test(e.message)) throw e; }
    }
    if (!site) throw new Error('Could not create the Netlify site');
    // The team default requires a Netlify login to view sites; the owner's site must be public.
    await api(`/sites/${site.id}`, json('PATCH', { sso_login_context: 'non_production', sso_login: false }));
  }
  await pushFiles(site.id, path.join(ROOT, 'sites', `${slug}-live`));
  const url = site.ssl_url || `https://${site.name}.netlify.app`;
  const live = await fetch(url);
  if (live.status !== 200) throw new Error(`Finished site not reachable (${live.status}): ${url}`);
  fs.writeFileSync(stateFile, JSON.stringify({ siteId: site.id, name: site.name, url, sessionId, publishedAt: new Date().toISOString() }, null, 2));
  const email = finishedEmail(S, url);
  fs.writeFileSync(path.join(dir, 'finished-email.json'), JSON.stringify(email, null, 2));
  console.log(JSON.stringify({ url, paypalSet: !!ME.paypal, ...email }, null, 2));
}

if (cmd === 'claim') {
  const st = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const { NETLIFY_OAUTH_CLIENT_ID: id, NETLIFY_OAUTH_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) { console.error('Set NETLIFY_OAUTH_CLIENT_ID and NETLIFY_OAUTH_CLIENT_SECRET in the environment settings first.'); process.exit(3); }
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ client_id: id, session_id: st.sessionId, iat: Math.floor(Date.now() / 1000) }));
  const token = `${head}.${body}.${b64u(crypto.createHmac('sha256', secret).update(`${head}.${body}`).digest())}`;
  const claimUrl = `https://app.netlify.com/claim?utm_source=${TOOL}#${token}`;
  const email = claimEmail(S, st.url, claimUrl);
  fs.writeFileSync(path.join(dir, 'claim-email.json'), JSON.stringify(email, null, 2));
  console.log(JSON.stringify({ claimUrl, ...email }, null, 2));
}
