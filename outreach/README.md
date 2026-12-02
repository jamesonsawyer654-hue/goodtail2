# Website preview outreach

Finds US businesses with an outdated website (or none at all, but a public email),
builds each one a free 4-page preview site from its own public info, and emails the owner
an honest offer: the site is theirs for a one-time $200.

## One business, one command

1. Find a lead. For a business with a website, `node outreach/audit.mjs <url>` scores how dated it is and
   saves its content and screenshots to `leads/<slug>/`. Businesses with no website come from their
   Facebook page, Google listing or directories.
2. Write `leads/<slug>/site.json`: only facts from the business's own pages, listings and real reviews.
   If the business has no usable photos, leave `images` empty and set `stock` to a trade in `lib/stock.json`
   (free Pexels photos, no attribution required); the site footer and the email say the photos are placeholders.
   `steps` optionally replaces the home page's "How it works" steps (`false` hides them).
   `pitch.to` is the business email; `pitch.intro` optionally replaces the email's opening line.
   Set `state` (two letters): the email says "here in Massachusetts" only when it is `MA`.
3. `NODE_USE_ENV_PROXY=1 node outreach/go.mjs <slug>` builds the site, checks it on desktop and phone,
   publishes it to `https://<slug>--sawyer-web-previews.netlify.app`, and prints the email.
   (`node outreach/email.mjs <slug>...` rewrites the email after changing `me.env`, without republishing.)
4. Send that email from Gmail. Before sending, search Gmail `in:sent to:<address>`: each business is
   contacted once, never followed up.

Every preview page says it is a preview by the sender and not the official site, and is hidden from Google.
Previews are draft deploys on one shared Netlify site, so they don't spend the free plan's monthly
credits (production deploys cost 15 of the 300 a month, and running out pauses every site).

## Your details

`outreach/me.env` (git-ignored, since this repo is public):
```
PITCH_NAME=Your Name
PITCH_PHONE=555-555-0100
PITCH_PRICE=200
PITCH_ADDRESS=Mailing address for the email footer (required by law in sales email; a PO box is fine)
PITCH_EMAIL=Only needed for send.mjs (contact forms)
```

`send.mjs` fills a business's own contact form instead of emailing (dry run unless `--send`); it stops at any
visible CAPTCHA. `leads/` and `sites/` are git-ignored working files.
