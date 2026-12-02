// Writes the outreach emails for a lead. Everything personal comes from outreach/me.env.
// The deal is set up so neither side can get burned: a call first, the $200 is paid by PayPal only once the
// finished site is online, and then the owner claims it into their own free account (we host nothing).
import { ME } from './me.mjs';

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
    `It works great on phones, with tap-to-call${S.address ? ', directions' : ''} and ${S.hours?.length ? 'your hours' : 'your services'} right up front.${!S.images?.length && S.stock ? ' The photos are stock for now, and we can swap in your own.' : ''}`,
    '',
    `If you like it, it's yours for a one-time $${price}. Here's how I keep it safe and simple for both of us:`,
    '',
    `1. Reply to this email or text me first, then we hop on a quick call, so you know you're dealing with a real person and can ask me anything.`,
    `2. I finish your site and put it online. You pay the $${price} by PayPal only once you've seen it and you're happy.`,
    `3. I send you a link to claim it into your own free account, so it's 100% yours. No monthly fees from me.`,
    '',
    `Just reply to this email or text me at ${ME.phone} to get started.`,
    '',
    `No pressure at all. If it's not for you, reply "no thanks" and I won't contact you again.`,
    '',
    ...signature(),
    // Mailing-address footer only when PITCH_ADDRESS is set (Jameson chose to leave it out on 2026-12-02).
    ...(ME.address ? ['', '--', `One-time offer from ${ME.name}, ${ME.address}.`] : []),
  ].join('\n');
  return { to: S.pitch?.to, subject: S.oldUrl ? `Free website preview for ${S.name}` : `I built ${S.name} a free website preview`, body };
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
    `Take a look on your phone and computer. If you're happy with it, send the $${price} by PayPal here:`,
    '',
    ME.paypal || '[PAYPAL.ME LINK]',
    '',
    `(Please choose "Goods and Services" so we're both protected.)`,
    '',
    `As soon as it comes through, I'll send you the link to claim the site into your own free account.`,
    '',
    ...signature(),
  ].join('\n');
  return { to: S.pitch?.to, subject: `Your finished website is ready, ${S.name}`, body };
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
  return { to: S.pitch?.to, subject: `Your website is yours, ${S.name}`, body };
}
