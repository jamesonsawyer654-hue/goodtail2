// Usage: node outreach/linkmail.mjs <slug>
// When a business answers the short first email (or the follow-up) and wants to see the site, this writes
// leads/<slug>/link-email.json: the preview link plus the $200 offer and the three steps. Send its body and htmlBody
// in their Gmail thread (replyThreadId), then set `linkSentAt` in email.json.
import fs from 'node:fs';
import path from 'node:path';
import { linkEmail } from './lib/pitch.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const slug = process.argv[2];
const dir = path.join(ROOT, 'leads', slug);
const S = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
const E = JSON.parse(fs.readFileSync(path.join(dir, 'email.json'), 'utf8'));
const out = { to: S.pitch?.to || E.to, ...linkEmail(S, E.url) };
fs.writeFileSync(path.join(dir, 'link-email.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ slug, ...out }, null, 2));
