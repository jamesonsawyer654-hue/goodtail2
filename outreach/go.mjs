// Usage: NODE_USE_ENV_PROXY=1 node outreach/go.mjs <slug>
// One command per business: build the site, check it on desktop + phone, publish the preview link,
// then print the email (to / subject / body) as JSON, ready to send from Gmail.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { deploy } from './deploy.mjs';
import { pitchEmail } from './lib/pitch.mjs';
import { ME } from './lib/me.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const run = (script) => execFileSync('node', [path.join(ROOT, script), slug], { stdio: ['ignore', 'pipe', 'inherit'] }).toString();
run('build.mjs');
const check = run('check.mjs');
if (!check.startsWith('OK')) { console.error(check); process.exit(1); }
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'leads', slug, 'site.json'), 'utf8'));
const url = await deploy(slug, S.alias || slug);
const email = pitchEmail(S, url);
const missing = ['name', 'phone', 'address'].filter((k) => !ME[k]);
const emailFile = path.join(ROOT, 'leads', slug, 'email.json');
const sentAt = fs.existsSync(emailFile) ? JSON.parse(fs.readFileSync(emailFile, 'utf8')).sentAt : undefined;
fs.writeFileSync(emailFile, JSON.stringify({ ...email, url, ...(sentAt ? { sentAt } : {}) }, null, 2));
console.log(JSON.stringify({ slug, url, ready: !!email.to && !missing.length, missing, ...email }, null, 2));
