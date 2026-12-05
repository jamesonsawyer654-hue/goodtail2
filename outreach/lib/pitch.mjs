// Writes the outreach emails for a lead. Everything personal comes from outreach/me.env.
// The deal is set up so neither side can get burned: the $200 is paid by PayPal only once the finished site is online
// and the owner is happy, then they claim it into their own free account (we host nothing).
//
// Pitch v2 (2026-12-02), shaped by reply-rate data from 1.2M+ cold emails (Sales.co, Instantly, Hunter, lemlist, 2026):
// - Subject of about 5 to 7 words with their name in it, no hype words; it always contains "website" (the hourly reply
//   check searches for that).
// - Greet the owner by first name when it's public; open with one true, specific line about their business.
// - Say who's writing and what he does, show the thing (the preview link), and name the problem it fixes.
// - One clear price, why it's safe (pay only after seeing the finished site), the three steps, and ONE question at the
//   end that can be answered with a single word ("yes"). A P.S. carries the optional call.
// Rules from Jameson that must stay: $200 one-time and never a discount; "here in Massachusetts" only for MA businesses;
// no mailing-address footer; the 3-step email-first flow; the optional call "just text me"; the stock-photo sentence
// exactly as below (never say we'll swap photos); opt-out by replying "no thanks"; HTML copy with full-link anchors.
import { ME } from './me.mjs';

// v3 (2026-12-03): two steps. A test of the v2 pitch from Gmail landed in Outlook's Junk folder while a plain email
// went to the inbox, so the first email is now short plain text with no link and no price (introEmail). When they
// reply, the v2 pitch with the link, the $200 and the three steps goes in their thread (linkEmail, saved in
// email.json as `link`).
export const PITCH_VERSION = 3;

// HTML version of a plain-text email. Links show as their clean address (Gmail may still route the click
// through its own redirect, but the reader sees the real link). Send both body and htmlBody.
export function toHtml(text) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<div>' + esc(text).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>') + '</div>';
}

const shortName = (S) => S.pitch?.short || S.short || S.name.replace(/,?\s+(LLC|L\.L\.C\.|Inc\.?|Co\.?)$/i, '');
const greet = (S) => `Hi ${S.pitch?.greeting || S.pitch?.first || `${shortName(S)} team`},`;
const signature = () => ['Thanks,', ME.name, ME.phone];
const listJoin = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);

function fullPitch(S, url) {
  const P = S.pitch || {};
  const price = ME.price || '200';
  const short = shortName(S);
  const src = P.source || 'Google listing';
  const stockPhotos = !S.images?.length && S.stock;
  const hasReviews = !!(S.reviews?.length || P.reviews || S.proof);

  // 1. Who's writing + one specific, true line about them + what was built.
  const built = P.dead
    ? (/business\.site/.test(P.dead)
      ? `The website link on your ${src} (${P.dead}) stopped working when Google shut down those free business.site pages, so I built you a new site:`
      : `The website link on your ${src} (${P.dead}) doesn't bring up your business anymore, so I built you a new site:`)
    : S.oldUrl
      ? `I put together a fresh version of your website, built from what's already on it:`
      : `I couldn't find a website for ${P.hook ? 'you' : short}, so I built ${P.hook ? 'one' : 'you one'} from your ${src}:`;
  const opener = `I'm ${ME.name}, a web designer${(S.state || 'MA') === 'MA' ? ' here in Massachusetts' : ''}. ${P.hook ? `${P.hook} ` : ''}${built}`;

  // 2. The problem it fixes, what's on it, and the stock-photo sentence (exact wording, Jameson 2026-12-02).
  const has = listJoin(['services', ...(S.reviews?.length ? ['reviews'] : []), ...(S.hours?.length ? ['hours'] : []), 'phone number']);
  const why = P.why ?? (P.dead
    ? (/business\.site/.test(P.dead) ? `Right now, anyone who taps that link gets an error page.` : `Right now, anyone who taps that link won't find you there.`)
    : S.oldUrl
      ? ''
      : hasReviews
        ? `After reading good reviews, more than half of people go to the business's website (BrightLocal, 2026), and right now there isn't one to find.`
        : `More than 8 in 10 people check a business out online before contacting it (SOCi, 2026), and right now there isn't a website to find.`);
  const what = `${why ? `${why} ` : ''}This one has your ${has}, with tap-to-call${S.address ? ' and directions' : ''} on phones.${stockPhotos ? " The photos are stock for now, and once it's yours you can put your own images in their place if you'd like." : S.images?.length ? ` It uses the photos of your own work from your ${S.oldUrl ? 'current site' : (P.photosFrom || src)}.${S.fillStock && S.stock ? " The other photos are stock for now, and once it's yours you can put your own images in their place if you'd like." : ''}` : ''}`;

  // 3. Price, value and safety, then the three steps (unchanged since 2026-12-02).
  const offer = `If you want it, it's yours for a one-time $${price}, with no monthly fees (designers usually charge $1,000 or more). You only pay once the finished site is online and you're happy with it.`;

  const body = [
    greet(S),
    '',
    opener,
    '',
    url,
    '',
    what,
    '',
    offer,
    '',
    `How it works:`,
    `1. Reply "yes" (and any changes you'd like).`,
    `2. I finish your site and put it online, usually within a day. You take a look, then pay the $${price} by PayPal.`,
    `3. I send you a link that moves the site into your own free account, so it's 100% yours.`,
    '',
    `Want me to finish it for you?`,
    '',
    ...signature(),
    '',
    `P.S. If you'd like a quick call first to make sure I'm a real person, just text me at ${ME.phone}.`,
    '',
    `If it's not for you, just reply "no thanks" and I won't contact you again.`,
    // Mailing-address footer only when PITCH_ADDRESS is set (Jameson chose to leave it out on 2026-12-02).
    ...(ME.address ? ['', '--', `One-time offer from ${ME.name}, ${ME.address}.`] : []),
  ].join('\n');

  const first = P.first ? `${P.first}, ` : '';
  const subject = P.subject || (S.oldUrl
    ? `${first}${first ? 'a' : 'A'} new website for ${short}`
    : `${first}I built ${P.dead ? 'a new' : 'a'} website for ${short}`);
  return { to: P.to, subject, body, htmlBody: toHtml(body), version: PITCH_VERSION };
}

// The first email (v3): who's writing, one true line about them, that the site is built, and one easy question.
// No link and no price, so it reaches the inbox; the optional call is offered by text (Jameson, 2026-12-03).
export function introEmail(S) {
  const P = S.pitch || {};
  const short = shortName(S);
  const src = P.source || 'Google listing';
  const own = S.images?.length ? (S.oldUrl ? 'current site' : (P.photosFrom || src)) : '';
  const built = P.dead
    ? `The website link on your ${src} doesn't bring up your business anymore, so I built you a new website${own ? ` using the photos of your work from your ${own}` : ''}.`
    : S.oldUrl
      ? `I built you a new version of your website${own ? ' using the photos of your work from your current site' : ', from what\'s already on it'}.`
      : `I couldn't find a website for ${P.hook ? 'you' : short}, so I built you one from your ${src}${own ? ', using the photos of your work from it' : ''}.`;
  const body = [
    greet(S),
    '',
    `I'm ${ME.name}, a web designer${(S.state || 'MA') === 'MA' ? ' here in Massachusetts' : ''}. ${P.hook ? `${P.hook} ` : ''}${built}`,
    '',
    `Want me to send you the link so you can take a look? If you'd rather talk it through, just text me at ${ME.phone} and we can set up a quick call.`,
    '',
    'Thanks,',
    ME.name,
    '',
    `If it's not for you, just reply "no thanks" and I won't contact you again.`,
  ].join('\n');
  const first = P.first ? `${P.first}, ` : '';
  const subject = P.subject || (S.oldUrl
    ? `${first}${first ? 'a' : 'A'} new website for ${short}`
    : `${first}I built ${P.dead ? 'a new' : 'a'} website for ${short}`);
  return { to: P.to, subject, body, htmlBody: toHtml(body) };
}

// The second email (v3), sent in their thread once they reply: the link plus the full offer from v2.
export function linkEmail(S, url) {
  const full = fullPitch(S, url);
  const lines = full.body.split('\n');
  const at = lines.indexOf(url);
  const body = [greet(S), '', `Thanks for getting back to me! Here's the website I built for ${shortName(S)}:`, ...lines.slice(at - 1)].join('\n');
  return { body, htmlBody: toHtml(body) };
}

// What go.mjs saves to email.json: the short first email to send now, and the link email for when they reply.
export function pitchEmail(S, url) {
  return { ...introEmail(S), version: PITCH_VERSION, link: linkEmail(S, url) };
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
  return { to: S.pitch?.to, subject: `Your finished website is ready, ${shortName(S)}`, body, htmlBody: toHtml(body) };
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
    `Tip: add that link to your Google Business Profile and your Facebook page, so people who find you there can see it.`,
    '',
    `Thanks again for your business!`,
    '',
    ME.name,
    ME.phone,
  ].join('\n');
  return { to: S.pitch?.to, subject: `Your website is yours, ${shortName(S)}`, body, htmlBody: toHtml(body) };
}

// One short follow-up, sent in the same Gmail thread about 5 days after the pitch when there's been no reply
// (Jameson approved one follow-up on 2026-12-02). Since v3 (2026-12-03) it has no link and no price either: it asks
// whether to send the link, like the first email.
export function followUpEmail(S, url, originalSubject) {
  const body = [
    greet(S),
    '',
    `Just following up in case my last email got buried. I built a new website for ${shortName(S)}, and it's ready for you to see. Want me to send you the link? If you'd rather talk it through, just text me at ${ME.phone} and we can set up a quick call.`,
    '',
    'Thanks,',
    ME.name,
    '',
    `If it's not for you, just reply "no thanks" and I won't contact you again.`,
  ].join('\n');
  const subject = /^re:/i.test(originalSubject || '') ? originalSubject : `Re: ${originalSubject}`;
  return { to: S.pitch?.to, subject, body, htmlBody: toHtml(body) };
}
