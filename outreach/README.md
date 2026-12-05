# Website preview outreach

Finds US businesses with an outdated website (or none at all, but a public email),
builds each one a free 4-page preview site from its own public info, and emails the owner
an honest offer: the site is theirs for a one-time $200.

**Sending is paused (Jameson, 2026-12-03).** A test pitch from the Gmail account landed in an Outlook Junk folder.
No new pitches or follow-ups go out until a separate sending domain is set up and warmed up (see "Sending without
landing in spam" below). Replies and payments are still handled.

## One business, one command

1. Find a lead. For a business with a website, `node outreach/audit.mjs <url>` scores how dated it is and
   saves its content and screenshots to `leads/<slug>/`. Businesses with no website come from their
   Facebook page, Google listing or directories.
2. Write a short spec for it and run `node outreach/newlead.mjs specs.json` (the fields are listed at the top of
   `newlead.mjs`). Only facts from the business's own pages, listings and real reviews; never invent anything.
   What makes the email land: the owner's first name when it's public (`pitch.first`), one true and specific
   line about them (`pitch.hook`, e.g. "I saw that all 23 of your Facebook reviewers recommend you."), their review
   count (`pitch.reviews`), and a short name (`short`) when the full name is long.
   **Their own photos first (Jameson, 2026-12-03):** when their current website or their Facebook page has photos
   of their work (homepage slides, gallery pages, Facebook photos), put those URLs in `images` (largest versions,
   landscape shots first; 6 to 8 is plenty) instead of `stock`. The build downloads copies, so the links don't need to
   stay live. Text burned into their photos is fine, it's their own. Don't crop them; just skip a wide banner whose
   text would get cut off in a frame, and skip anything tiny (under ~500px wide) or blurry. Check the screenshots
   after building. With their own photos the email leaves out the stock-photo sentence and instead says "It uses the
   photos of your own work from your current site." (or "...from your Facebook page." for a lead with no website;
   set `pitch.photosFrom` if the photos came from somewhere other than `pitch.source`).
   No usable photos of their own: set `stock` to a trade in `lib/stock.json` (free Pexels photos, no attribution
   required); the site footer and the email say the photos are placeholders.
   **Everything the old site had (Jameson, 2026-12-05):** the new site never carries less than the old one. Crawl every
   page of the old site (rendered, frames included; slow down if a page shows a bot check) and carry over every real fact:
   all services, full hours, team members with their roles and bios, credentials, history, insurance accepted, new
   patient or sign-up steps, policies, directions and parking, prices, class schedules. Put staff in `team`
   ([{name, role, bio, photo}]) and anything without its own field in `sections` ([{page: home|services|about|contact,
   title, paragraphs, list}]); common questions their site answers go in `faq`. Skip only web-designer credits, hit
   counters, dead links and copyright lines. Keep their wording close; fix obvious typos.
   **Always check before stock (Jameson, 2026-12-05):** before any lead goes out on stock photos, render the old site
   and its inner pages (about, gallery, team, facility, classes) in a browser and look at every photo it shows, not
   just the HTML. Photos of their own office, shop, staff at work, classes or food count; headshots alone, logos and
   stock photos they bought don't. If they have two or more usable photos, use `fillStock: true` so theirs lead and
   stock fills the rest; with four or more, drop stock entirely.
   Set `state` (two letters): the email says "here in Massachusetts" only when it is `MA`.
3. `NODE_USE_ENV_PROXY=1 node outreach/go.mjs <slug>` builds the site, checks it on desktop and phone,
   publishes it to `https://<slug>--sawyer-web-previews.netlify.app`, and writes the email to `email.json`.
   (`node outreach/email.mjs <slug>...` rewrites an unsent email after changing `me.env`, without republishing.)
4. Send that email from Gmail with both `body` and `htmlBody` from email.json (the HTML version shows the preview link
   cleanly). Before sending, search Gmail `in:sent to:<address>`: each business gets one pitch.
   **Daily cap (Jameson, 2026-12-03): at most 50 new pitch emails per calendar day (America/New_York)**, counting every
   run and any manual batch. Before sending, count today's `sentAt` across `leads/*/email.json`; stop at 50 and leave
   the rest built but unsent for the next day. Follow-ups (max 15 a day) don't count toward the 50. Sending hundreds a
   day from one Gmail account gets it filtered to spam.
5. One follow-up, never more (Jameson approved it on 2026-12-02): `node outreach/followup.mjs` lists up to 15 leads a day (oldest first, so they go out spread over days) pitched 5+
   days ago with no reply, bounce, opt-out or sale, and writes `followup.json` ("just following up in case my last email
   got buried", the link, $200 and pay-once-happy, reply "yes", "no thanks" opt-out). Read the Gmail thread first
   (`threadId`; when it's null, find the pitch with `in:sent to:<address>`) and skip anyone who replied. Send it in
   that thread (`replyThreadId`) with body and htmlBody, then set `followUpAt` in email.json.

Every preview page says it is a preview by the sender and not the official site, and is hidden from Google.
Previews are draft deploys on one shared Netlify site, so they don't spend the free plan's monthly
credits (production deploys cost 15 of the 300 a month, and running out pauses every site).

## Sending without landing in spam

- Send from a separate domain (not a personal Gmail and not a domain you care about), on Google Workspace, with SPF,
  DKIM and DMARC set up. Optionally a second domain and inbox later to spread the volume.
- Warm it up: a couple of weeks of normal mail first (or a warm-up tool), then 10 pitches a day, rising slowly to about
  30 a day per inbox. Never a big batch in one go.
- The first email is short plain text with no link and no price ("I built you a new website using your photos.
  Want me to send the link?"). The link and the $200 offer go in the reply to anyone who answers.
- Keep bounces under 2%: check each address (a real business email from their own site or listing), never guess.
- Before scaling up, send a test to a fresh Outlook and Gmail address and check it reaches the inbox.

## The site design

`build.mjs` (design 2, since 2026-12-02) is meant to look like a site a local designer made for a real business,
not a template: the headline says what and where ("Pressure Washing in McDonough, GA"), the phone number is in the
top bar, header, hero, a call strip and a sticky phone bar; services are a plain list, reviews are quotes with names,
and there are no icon-card grids, small caps labels, gradients or initials badges. Trades get a condensed "work"
style; groomers, cleaners and salons get a friendlier "care" style (`style` overrides).

Leads emailed before the redesign have `"design": 1` in site.json and are built by the frozen `build_v1.mjs` with the
frozen photo list `lib/stock_v1.json`, so a buyer's finished site always matches the preview they saw. Don't change
those two files.

**Design 4 (since 2026-12-04, `build_v4.mjs`).** New leads get `"design": 4` and `build.mjs` hands them to
`build_v4.mjs`. It is interactive and built around their own photos: a full-width hero (Ken Burns zoom) when they have a
sharp wide photo (1400px+), otherwise a split hero with their photo framed beside the headline, so smaller photos
(~600px+) still look good. Colors come from their own photos (`keepAccent: true` keeps `accent`). It adds an
"Open now / Closed now" badge and today's row from `hours` (only when every row parses), counting stats from trust
lines ("33 years"), a photo gallery with a lightbox (4+ own photos), a review carousel, FAQ, a visit card with map and
copy-address, and for restaurants (`menu`) menu tabs on the home page plus a searchable menu with sticky category
chips. Fonts and layout follow the kind of business (food, dojo, office, care, trade). Placeholder emails
(`phone-only@invalid`) never appear on a site. Leads on design 2/3 keep their design unless rebuilt on purpose.

**Design 5 (since 2026-12-04, `build_v5.mjs`).** New leads now get `"design": 5`; design 4 leads keep design 4 unless
rebuilt on purpose. Same features as design 4, reworked along the Impeccable design guidelines so sites stop looking
alike. Each business gets a combination picked from a hash of its slug (so rebuilds are stable): a type pairing (3-4 per
kind), a light / warm / dark surface chosen by where the business is used, a corner style, a color pairing when its
photos give none, and a hero composition (full-bleed, big-type "band" with a parallax photo strip, a framed photo with a
text card, or split for soft photos). Home services show as editorial rows, rows where a photo follows the pointer, or a
bento grid; the gallery is masonry or a draggable film strip; reviews are a carousel or a wall. No eyebrow labels, no
same-size icon cards, drawn SVG icons, themed selection / scrollbars / focus, one hero motion moment (photo opens,
headline rises word by word) and photos that wipe in. A photo is never used twice on one page. Pin any choice with
`look`: `{"type":0-3,"theme":"light|warm|dark","hero":"full|band|frame|split","svc":"rows|index|bento","gal":"masonry|strip","rv":"carousel|wall","r":"6px"}`.

## Two-step email (v3, since 2026-12-03)

A test of the v2 pitch from Gmail landed in Outlook's Junk folder, while a plain email went to the inbox. So now:
1. **First email** (`email.json` body/htmlBody, from `introEmail`): short plain text with no link and no price. Who's
   writing, one true line about them, that the site is built (with their own photos when used), and "Want me to send
   you the link so you can take a look? If you'd rather talk it through, just text me at <phone> and we can set up a
   quick call." Plus the "no thanks" opt-out.
2. **When they reply** wanting to see it: send the link email in their thread (`email.json` `link`, or
   `node outreach/linkmail.mjs <slug>` for leads emailed before v3, which writes `link-email.json`). It is the v2 pitch
   below (link, $200 one-time, pay once happy, the three steps, the photo sentence, the text-me P.S.). Set `linkSentAt`.
   If they text Jameson for a call instead, he handles it by phone.
The follow-up is link-free too ("want me to send you the link?").

## The pitch email (v2, since 2026-12-02; now the second email)

`lib/pitch.mjs`, shaped by reply-rate data from more than a million cold emails (Sales.co, Instantly, Hunter and
lemlist, 2026): a 5 to 7 word subject with their name ("Sarah, I built a website for your salon"); first name in the
greeting when known; who's writing and one specific line about them; the preview link; the problem it fixes (with a
sourced stat from BrightLocal or SOCi 2026); the price with what designers usually charge; "you only pay once you're
happy"; the three steps; then exactly one question ("Want me to finish it for you?") and a P.S. with the optional call.
Every subject contains the word "website", which the reply check searches for. `email.json` records `version`.

Rules from Jameson that never change: $200 one-time, never a discount; "here in Massachusetts" only for MA; no
mailing-address footer; the photo sentence "The photos are stock for now, and once it's yours you can put your own
images in their place if you'd like." (never say we'll swap them); opt-out by replying "no thanks"; no domain step.

## Email-first sales (since 2026-12-02)

Replies are handled over email without Jameson, by the scheduled runs:
- Price is always $200. Discounts are never offered or accepted.
- One free change request per buyer; more changes are politely declined (or quoted only if Jameson agrees).
- A call is optional, only if the buyer wants proof he's real: they text Jameson; tell him by push notification.
- Payment: a PayPal "you've got money" email from @paypal.com for $200 from the buyer, then the claim link goes out.
- Anything unusual (refunds, disputes, angry replies, legal questions, custom work) goes to Jameson.

Find replies with Gmail `in:inbox subject:website -from:me` (plus "Your finished website" / "Your website is yours"
threads). Answer fast, short and friendly, always honest, and end with the one easy next step ("Just reply yes and
I'll finish it today."). Honest answers to what owners usually ask:
- **Is this a scam? / How do I know you're real?** Fair question. You don't pay anything until the finished site is
  online and you've looked it over, and you pay by PayPal Goods and Services, which protects you as the buyer. Happy to
  do a quick call too: just text me (the `PITCH_PHONE` number).
- **What's the catch? Why so cheap?** No catch. The site is built from what's already public about the business, which
  is quick, so it can be $200 once. No monthly fee from us; it lives in their own free account.
- **Monthly fees? Who hosts it?** None from us. Once claimed it's in their own free Netlify account, and Netlify's free
  plan covers a site like this.
- **Can you do it cheaper?** No: the price is $200 flat, and they only pay once they're happy with the finished site.
- **Domain (.com)?** Optional. It works at its free address; if they want their own .com they buy it themselves (about
  $10 to $20 a year) and connect it in their account. We can send the steps.
- **Changes later? Can I edit it?** One round of changes is included before paying. After that it's theirs, so they (or
  anyone they choose) can update it; once it's theirs they can put their own photos in place of the stock ones.
- **What do I get?** A 4-page site (Home, Services, About, Contact) for phones and computers, with tap-to-call, their
  services, hours and reviews where they have them, and a map. Theirs to keep.
- **Will it show on Google?** The preview is hidden from Google; the finished site isn't. Adding the link to their
  Google Business Profile and Facebook page helps people find it. Never promise rankings.
- **Where did you get my email?** From their public Facebook page / Google listing.
- **Not interested / we get work by word of mouth**: thank them, mark `optOut: true`, never email again.
- **Pay another way, extra pages, booking, online store**: don't commit; tell them you'll get back shortly and notify
  Jameson.

Code word **PORTER** from Jameson: go back to the previous call-first system (pitch wording of commit 8c2a119;
finished emails saved as drafts for Jameson to send after his call; claim link only when he says they paid).

## Phone sales (since 2026-12-03)

While email is paused, Jameson calls the best prospects (call sheet with a script, made from the leads with the best
fit). He tells Claude the result in a short line, and Claude does the rest:
- `SOLD <business>, email <address>, change: <...>`: apply the one free change to site.json, run `handoff.mjs publish`,
  send finished-email.json to the address he gave (it may differ from `pitch.to`), set `replied: true` and `phoneSale`,
  and give Jameson a short text to paste with the finished link and the PayPal link (the email may land in spam).
  Payment and the claim link then follow the usual automatic rules.
- `LINK <business>, email <address>`: send the link email (`linkmail.mjs`) to that address, and give him a text to paste.
- `NO <business>`: set `optOut: true`. `CALLBACK <business> <when>`: schedule a reminder. `VM <business>`: note
  `voicemailAt`.

## When someone says yes (we host nothing)

1. `NODE_USE_ENV_PROXY=1 node outreach/handoff.mjs publish <slug>` builds the
   finished site (no preview banner, visible to Google), puts it online as its own Netlify site and writes
   `leads/<slug>/finished-email.json`: "here's your finished site, pay the $200 by PayPal".
2. After the PayPal payment arrives: `node outreach/handoff.mjs claim <slug>` writes `leads/<slug>/claim-email.json`
   with their claim link. Clicking it moves the site into their own free Netlify account; it's theirs, we're done.

Claim links need a Netlify OAuth app made by the same Netlify user as the API token, saved in the cloud
environment's settings as `NETLIFY_OAUTH_CLIENT_ID` and `NETLIFY_OAUTH_CLIENT_SECRET`. The PayPal.me link goes in
`me.env` as `PITCH_PAYPAL`.

## Your details

`outreach/me.env` (git-ignored, since this repo is public):
```
PITCH_NAME=Your Name
PITCH_PHONE=555-555-0100
PITCH_PRICE=200
PITCH_PAYPAL=https://www.paypal.me/YourName
PITCH_ADDRESS=Mailing address for the email footer (expected by law in sales email; a PO box is fine)
PITCH_EMAIL=Only needed for send.mjs (contact forms)
```

`send.mjs` fills a business's own contact form instead of emailing (dry run unless `--send`); it stops at any
visible CAPTCHA. `leads/` and `sites/` are git-ignored working files.
