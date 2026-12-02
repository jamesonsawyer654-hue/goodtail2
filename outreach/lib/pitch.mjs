// Writes the outreach emails for a lead. Everything personal comes from outreach/me.env.
// The deal is set up so neither side can get burned: a call first, the $200 is paid by PayPal only once the
// finished site is online, and then the owner claims it into their own free account (we host nothing).
import { ME } from './me.mjs';

// HTML version of a plain-text email. Links show as their clean address (Gmail may still route the click
// through its own redirect, but the reader sees the real link). Send both body and htmlBody.
export function toHtml(text) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<div>' + esc(text).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u.replace(/^https?:\/\//, '')}</a>`).replace(/\n/g, '<br>') + '</div>';
}

const greet = (S) => `Hi ${S.pitch?.greeting || S.name + ' team'},`;
const signature = () => ['Thanks,', ME.name, ME.phone];

export function pitchEmail(S, url) {
  const P = S.pitch || {};
  const price = ME.price || '200';
  const intro = P.intro || (S.oldUrl
    ? `I put together a free preview of a refreshed website for ${S.name}, built from what's already on your current site${P.details ? ` (${P.details})` : ''}:`
    : `I noticed ${S.name} doesn't have a website yet, so I built you a free preview of one using your ${P.source || 'public listing'}${P.details ? ` (${P.details})` : ''}:`);
  const body = [
    greet(S),
    '',
    // "here in Massachusetts" only for businesses in Massachusetts; everywhere else it's just "a web designer".
    `My name is ${ME.name}, and I'm a web designer${(S.state || 'MA') === 'MA' ? ' here in Massachusetts' : ''}. ${intro}`,
    '',
    url,
    '',
    `It works great on phones, with tap-to-call${S.address ? ', directions' : ''} and ${S.hours?.length ? 'your hours' : 'your services'} right up front.${!S.images?.length && S.stock ? ' The photos are stock for now, and once it\'s yours you can put your own images in their place if you\'d like.' : ''}`,
    '',
    // Why it matters to them (only when they have no working site).
    ...(S.oldUrl ? [] : [`Most customers look a business up online before they call. This gives them a real site to find, with your services and phone number in one place.`, '']),
    `If you like it, it's yours for a one-time $${price}. No monthly fees from me, and you don't pay anything until you've seen the finished site and you're happy with it.`,
    '',
    `How it works:`,
    `1. Reply to this email with "yes" (and any changes you'd like).`,
    `2. I finish your site and put it online, usually within a day. You take a look, then pay the $${price} by PayPal.`,
    `3. I send you a link that moves the site into your own free account, so it's 100% yours.`,
    '',
    `Everything happens over email, so there's nothing to schedule. If you'd like a quick call first to make sure I'm a real person, just text me at ${ME.phone} and we'll set one up.`,
    '',
    `No pressure at all. If it's not for you, reply "no thanks" and I won't contact you again.`,
    '',
    ...signature(),
    // Mailing-address footer only when PITCH_ADDRESS is set (Jameson chose to leave it out on 2026-12-02).
    ...(ME.address ? ['', '--', `One-time offer from ${ME.name}, ${ME.address}.`] : []),
  ].join('\n');
  return { to: S.pitch?.to, subject: S.oldUrl ? `Free website preview for ${S.name}` : `I built ${S.name} a free website preview`, body, htmlBody: toHtml(body) };
}

// After they say yes: the finished site is online; they pay by PayPal, then get the claim link.
export function finishedEmail(S, liveUrl) {
  const price = ME.price || '200';
  const body = [
    greet(S),
    '',
    `Your finished website is online here:`,
    '',
    liveUrl,
    '',
    `Take a look on your phone and computer. If you'd like one change first, just reply with it (one round of changes is included). When you're happy, send the $${price} by PayPal here:`,
    '',
    ME.paypal || '[PAYPAL.ME LINK]',
    '',
    `(Please choose "Goods and Services" so we're both protected.)`,
    '',
    `As soon as it comes through, I'll send you the link to claim the site into your own free account.`,
    '',
    ...signature(),
  ].join('\n');
  return { to: S.pitch?.to, subject: `Your finished website is ready, ${S.name}`, body, htmlBody: toHtml(body) };
}

// After payment: the link that moves the site into their own free Netlify account.
export function claimEmail(S, liveUrl, claimUrl) {
  const body = [
    greet(S),
    '',
    `Thank you, your payment came through! Here's the link to claim your website:`,
    '',
    claimUrl,
    '',
    `1. Click the link.`,
    `2. Sign up for a free Netlify account (you can just use your Google account).`,
    `3. That's it. The site moves into your account and it's 100% yours.`,
    '',
    `Your site: ${liveUrl}`,
    '',
    `Thanks again for your business!`,
    '',
    ME.name,
    ME.phone,
  ].join('\n');
  return { to: S.pitch?.to, subject: `Your website is yours, ${S.name}`, body, htmlBody: toHtml(body) };
}
