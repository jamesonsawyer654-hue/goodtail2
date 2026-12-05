// Usage: node outreach/send.mjs <slug> <contact-page-url> [--send]
// Fills the business's own contact form with the pitch from leads/<slug>/pitch.txt
// (placeholders {NAME} {EMAIL} {PHONE} {URL} are filled from outreach/me.env + deploy.json).
// Without --send it only fills the form and screenshots it (dry run).
// It stops, never forces, when the form has a CAPTCHA or required fields it can't fill honestly.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, UA } from './lib/pw.mjs';
import { requireMe, fillPitch } from './lib/me.mjs';

const ME = requireMe();
const ROOT = new URL('.', import.meta.url).pathname;
const [slug, url, flag] = process.argv.slice(2);
const SEND = flag === '--send';
const dir = path.join(ROOT, 'leads', slug);
const deploy = JSON.parse(fs.readFileSync(path.join(dir, 'deploy.json'), 'utf8'));
const message = fillPitch(fs.readFileSync(path.join(dir, 'pitch.txt'), 'utf8').trim(), { URL: deploy.url });
const ledgerFile = path.join(ROOT, 'leads', 'ledger.json');
const ledger = fs.existsSync(ledgerFile) ? JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) : [];
if (SEND && ledger.some((l) => l.slug === slug && l.result === 'sent')) { console.log('Already contacted, skipping:', slug); process.exit(0); }

const browser = await chromium.launch();
const page = await (await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 } })).newPage();
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(3000);

// A visible "I'm not a robot" challenge means a person must send it. Invisible reCAPTCHA asks nothing of the sender.
const visibleCaptcha = () => page.evaluate(() => [...document.querySelectorAll('iframe[src*="recaptcha/api2/anchor"], iframe[src*="recaptcha/api2/bframe"], iframe[src*="hcaptcha"], .h-captcha, .cf-turnstile, input[name*="captcha" i], img[src*="captcha" i]')]
  .some((el) => el.offsetParent !== null && el.offsetWidth > 60 && el.offsetHeight > 30 && !/size=invisible/.test(el.src || '') && getComputedStyle(el).visibility !== 'hidden'));
const captcha = await visibleCaptcha();
// Describe every visible field of the contact form so each can be matched by its label.
const fields = await page.evaluate(() => {
  const form = [...document.querySelectorAll('form')].find((f) => f.querySelector('textarea'));
  if (!form) return null;
  form.setAttribute('data-pitch-form', '1');
  return [...form.querySelectorAll('input, textarea, select')]
    .filter((el) => el.type !== 'hidden' && el.type !== 'submit' && el.offsetParent !== null)
    .map((el, i) => {
      el.setAttribute('data-pitch-i', i);
      const lab = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText) || el.closest('label')?.innerText || el.parentElement?.closest('div,li,p')?.innerText?.slice(0, 80) || '';
      return { i, tag: el.tagName.toLowerCase(), type: el.type, key: `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute('aria-label') || ''} ${lab}`.toLowerCase().replace(/\s+/g, ' '), required: el.required || el.getAttribute('aria-required') === 'true' || /\*/.test(lab) };
    });
});
const report = { slug, url, preview: deploy.url, captcha, filled: [], unfilled: [] };
async function finish(result) {
  await page.screenshot({ path: path.join(dir, `send-${result}.png`), fullPage: true }).catch(() => {});
  await browser.close();
  report.result = result;
  if (SEND) { ledger.push({ ...report, channel: 'contact-form', at: new Date().toISOString() }); fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2)); }
  console.log(JSON.stringify(report, null, 2));
  process.exit(['sent', 'dry-run-ok'].includes(result) ? 0 : 2);
}
if (!fields) await finish('no-form');
if (captcha) await finish('captcha');

const pick = (k) => {
  if (/message|comment|question|inquiry|details|tell us|how can we/.test(k)) return message;
  if (/e-?mail/.test(k)) return ME.email;
  if (/phone|tel\b/.test(k)) return ME.phone;
  if (/first/.test(k)) return ME.first;
  if (/last|surname/.test(k)) return ME.last;
  if (/company|business|organization/.test(k)) return ME.business;
  if (/subject|topic|regarding/.test(k)) return 'Free website preview for your business';
  if (/name/.test(k)) return ME.name;
  return null;
};
for (const f of fields) {
  const v = f.tag === 'textarea' ? message : (f.tag === 'select' || ['checkbox', 'radio'].includes(f.type)) ? null : pick(f.key);
  if (v == null) { report.unfilled.push(f); continue; }
  await page.locator(`[data-pitch-i="${f.i}"]`).fill(v);
  report.filled.push(f.key.trim().slice(0, 50));
}
if (report.unfilled.some((f) => f.required)) await finish('needs-manual');
if (!SEND) await finish('dry-run-ok');

const before = page.url();
await page.locator('[data-pitch-form] button[type=submit], [data-pitch-form] input[type=submit], [data-pitch-form] button:not([type=button]), [data-pitch-form] a.wsite-button, [data-pitch-form] [role=button]').first().click();
await page.waitForTimeout(6000);
if (await visibleCaptcha()) await finish('captcha');
const after = await page.evaluate(() => document.body.innerText.slice(0, 5000));
report.confirmation = (after.match(/.{0,60}(thank|received|been sent|success|submitted).{0,80}/i) || [''])[0];
await finish(page.url() !== before || report.confirmation ? 'sent' : 'unconfirmed');
