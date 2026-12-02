// Your contact details, read from outreach/me.env (git-ignored) or the environment.
// me.env format:  PITCH_NAME=...  PITCH_EMAIL=...  PITCH_PHONE=...  (one per line)
import fs from 'node:fs';
const file = new URL('../me.env', import.meta.url).pathname;
const vars = { ...process.env };
if (fs.existsSync(file)) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
  const m = line.match(/^\s*(PITCH_\w+)\s*=\s*(.*?)\s*$/); if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const name = vars.PITCH_NAME || '';
export const ME = { name, first: name.split(' ')[0], last: name.split(' ').slice(1).join(' '), email: vars.PITCH_EMAIL || '', phone: vars.PITCH_PHONE || '', address: vars.PITCH_ADDRESS || '', price: vars.PITCH_PRICE || '', paypal: vars.PITCH_PAYPAL || '', business: vars.PITCH_BUSINESS || `${name} Web Design` };
export function requireMe() {
  const missing = ['PITCH_NAME', 'PITCH_EMAIL', 'PITCH_PHONE'].filter((k) => !vars[k]);
  if (missing.length) { console.error(`Missing ${missing.join(', ')} in outreach/me.env`); process.exit(3); }
  return ME;
}
// Fills {NAME} {FIRST} {EMAIL} {PHONE} {URL} {BUSINESS} in a pitch template.
export const fillPitch = (tpl, extra = {}) => tpl.replace(/\{(\w+)\}/g, (m, k) => ({ NAME: ME.name, FIRST: ME.first, EMAIL: ME.email, PHONE: ME.phone, ...extra })[k] ?? m);
