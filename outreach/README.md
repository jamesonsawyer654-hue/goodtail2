# Website preview outreach

Finds local businesses with outdated websites, builds each a free 4-page preview site,
publishes it to Netlify and sends the owner an honest note with the link.

1. `node outreach/audit.mjs <url>...`: scores how outdated each site is, saves content + screenshots to `leads/<slug>/`
2. Write `leads/<slug>/site.json` (content from their own site and real reviews only) and `pitch.txt`
3. `node outreach/build.mjs <slug>`: builds `sites/<slug>/` (every page has a "preview concept" banner and `noindex`)
4. `node outreach/check.mjs <slug>`: desktop + phone screenshots; fails on sideways scroll, broken images, dead links
5. `NODE_USE_ENV_PROXY=1 node outreach/deploy.mjs <slug>`: publishes to Netlify, public link in `leads/<slug>/deploy.json`
6. `node outreach/send.mjs <slug> <contact-page-url> [--send]`: fills their contact form (dry run without `--send`).
   Stops on a visible CAPTCHA or required fields it can't fill honestly. Never contacts the same business twice (`leads/ledger.json`).

Your contact details live in `outreach/me.env` (git-ignored):
```
PITCH_NAME=Your Name
PITCH_EMAIL=you@example.com
PITCH_PHONE=555-555-0100
```
`leads/`, `sites/` and `me.env` are git-ignored because this repo is public.
