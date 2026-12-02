// Writes the outreach email for a lead. Everything personal comes from outreach/me.env.
import { ME } from './me.mjs';

export function pitchEmail(S, url) {
  const P = S.pitch || {};
  const price = ME.price || '200';
  const intro = P.intro || (S.oldUrl
    ? `I put together a free preview of a refreshed website for ${S.name}, built from what's already on your current site${P.details ? ` (${P.details})` : ''}:`
    : `I noticed ${S.name} doesn't have a website yet, so I built you a free preview of one using your ${P.source || 'public listing'}${P.details ? ` (${P.details})` : ''}:`);
  const body = [
    `Hi ${P.greeting || S.name + ' team'},`,
    '',
    `My name is ${ME.name}, and I'm a web designer here in Massachusetts. ${intro}`,
    '',
    url,
    '',
    `It works great on phones, with tap-to-call${S.address ? ', directions' : ''} and ${S.hours?.length ? 'your hours' : 'your services'} right up front. If you like it, it's yours for a one-time $${price}, and I'll take care of getting it live for you. Just reply here or call/text me at ${ME.phone}.`,
    '',
    `No pressure at all. If it's not for you, reply "no thanks" and I won't contact you again.`,
    '',
    'Thanks,',
    ME.name,
    ME.phone,
    '',
    '--',
    `One-time offer from ${ME.name}${ME.address ? `, ${ME.address}` : ''}.`,
  ].join('\n');
  return { to: P.to, subject: S.oldUrl ? `Free website preview for ${S.name}` : `I built ${S.name} a free website preview`, body };
}
