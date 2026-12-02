// Writes the outreach email for a lead. Everything personal comes from outreach/me.env.
// The offer is set up so neither side can get burned: a call first, the business owns its domain,
// and the price is paid only after the site is live, by an invoice that gives both sides a receipt.
import { ME } from './me.mjs';

export function pitchEmail(S, url) {
  const P = S.pitch || {};
  const price = ME.price || '200';
  const intro = P.intro || (S.oldUrl
    ? `I put together a free preview of a refreshed website for ${S.name}, built from what's already on your current site${P.details ? ` (${P.details})` : ''}:`
    : `I noticed ${S.name} doesn't have a website yet, so I built you a free preview of one using your ${P.source || 'public listing'}${P.details ? ` (${P.details})` : ''}:`);
  // A business that still has a working domain keeps it; everyone else buys one in their own name.
  const domainStep = S.oldUrl
    ? `2. You keep your current web address. I just point it to the new site, and your yearly domain renewal (usually $10–20) stays the same. No monthly fees from me.`
    : `2. You buy your domain name (your web address) in your own name, so you own it. I'll walk you through it on our call. It's the only ongoing cost: about $10–20 a year, so a dollar or two a month. No monthly fees from me.`;
  const body = [
    `Hi ${P.greeting || S.name + ' team'},`,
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
    `1. We hop on a quick call first, so you know you're dealing with a real person and can ask me anything.`,
    domainStep,
    `3. I put your new site live.`,
    `4. You pay the $${price} only after it's live and you're happy with it.`,
    '',
    `Just reply here or call/text me at ${ME.phone}.`,
    '',
    `No pressure at all. If it's not for you, reply "no thanks" and I won't contact you again.`,
    '',
    'Thanks,',
    ME.name,
    ME.phone,
    // Mailing-address footer only when PITCH_ADDRESS is set (Jameson chose to leave it out on 2026-12-02).
    ...(ME.address ? ['', '--', `One-time offer from ${ME.name}, ${ME.address}.`] : []),
  ].join('\n');
  return { to: P.to, subject: S.oldUrl ? `Free website preview for ${S.name}` : `I built ${S.name} a free website preview`, body };
}
