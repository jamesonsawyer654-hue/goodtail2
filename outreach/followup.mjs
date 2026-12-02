// Usage: node outreach/followup.mjs [--days 5] [--max 15] [--dry]   (oldest pitches first, at most --max per run)
// Lists leads due their one follow-up (pitched N+ days ago, not bounced, not opted out, not replied, not yet followed
// up, not in a sale) and writes leads/<slug>/followup.json for each (unless --dry). Before sending, read the Gmail thread
// (threadId, which is the pitch's gmailId) and skip it if they replied at all. Send in that thread (replyThreadId) with
// body + htmlBody, then set followUpAt in email.json. One follow-up per business, never more.
import fs from 'node:fs';
import path from 'node:path';
import { followUpEmail } from './lib/pitch.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const i = process.argv.indexOf('--days');
const days = i > 0 ? Number(process.argv[i + 1]) : 5;
const dry = process.argv.includes('--dry');
const m = process.argv.indexOf('--max');
const max = m > 0 ? Number(process.argv[m + 1]) : 15; // spread out: at most 15 a day, oldest pitches first (Jameson, 2026-12-02)
const cutoff = Date.now() - days * 864e5;
const due = [];
for (const slug of fs.readdirSync(path.join(ROOT, 'leads')).sort()) {
  const dir = path.join(ROOT, 'leads', slug);
  let E, S;
  try {
    E = JSON.parse(fs.readFileSync(path.join(dir, 'email.json'), 'utf8'));
    S = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
  } catch { continue; }
  if (!E.sentAt || E.bounced || E.optOut || E.replied || E.followUpAt || !E.url) continue;
  if (Date.parse(E.sentAt) > cutoff) continue;
  if (fs.existsSync(path.join(dir, 'handoff.json'))) continue;
  due.push({ slug, dir, E, S });
}
due.sort((a, b) => Date.parse(a.E.sentAt) - Date.parse(b.E.sentAt));
console.error(`${due.length} due, showing ${Math.min(max, due.length)}`);
for (const { slug, dir, E, S } of due.slice(0, max)) {
  const F = { ...followUpEmail(S, E.url, E.subject), to: E.to, threadId: E.gmailId || null };
  if (!dry) fs.writeFileSync(path.join(dir, 'followup.json'), JSON.stringify(F, null, 2));
  console.log(JSON.stringify({ slug, to: F.to, threadId: F.threadId, subject: F.subject }));
}
