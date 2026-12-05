// Usage: node outreach/email.mjs <slug> [<slug> ...]
// Rewrites leads/<slug>/email.json from site.json + me.env (e.g. after changing your details or the
// price) without rebuilding or republishing the preview. Prints each email as one JSON line.
// Leads that were already emailed are skipped, so their sent/bounced/opt-out records are never lost.
import fs from 'node:fs';
import path from 'node:path';
import { pitchEmail } from './lib/pitch.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
for (const slug of process.argv.slice(2)) {
  const dir = path.join(ROOT, 'leads', slug);
  const S = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
  const old = JSON.parse(fs.readFileSync(path.join(dir, 'email.json'), 'utf8'));
  if (old.sentAt) { console.log(JSON.stringify({ slug, skipped: 'already emailed', sentAt: old.sentAt })); continue; }
  const email = { ...old, ...pitchEmail(S, old.url), url: old.url };
  fs.writeFileSync(path.join(dir, 'email.json'), JSON.stringify(email, null, 2));
  console.log(JSON.stringify({ slug, ...email }));
}
