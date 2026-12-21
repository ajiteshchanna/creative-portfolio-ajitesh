# Ajitesh Channa — Creative Portfolio V2

A static portfolio site in `dist/`, with one serverless function in `api/` that emails the contact form through [Resend](https://resend.com). No credentials are stored in the repository.

**Version 1.1.1 — Frosted Glass Update** is live at https://creative-portfolio-ajitesh.vercel.app (tag `v1.1.1`). It adds a frosted glass contact dialog to **Version 1.1.0 — Creative Identity Update** (tag `v1.1.0`); Version 1.0 is tag `v1.0.0`. It adds twelve upgrades, listed in [CHANGELOG.md](CHANGELOG.md): Piano Scroll, circular AC identity and icons, cinematic footer, availability pulse, cinematic intro, pen-nib cursor, pure white/black themes, Creative Archive, hero social links, animated selection borders, institution logos and the portrait ink reveal.

Known limitations of this release:

- The browser suite `tests/browser/selected-work-focus.js` crashes on the development machine and is unverified (see "Browser tests"). Browser checks were run in Microsoft Edge only; Safari, Firefox and real phones are untested, in particular for the ink reveal and orbiting borders.

- The contact form sends through Resend's testing sender, `onboarding@resend.dev`, which only delivers to the Resend account's own address and is not meant for production. See "Sending in production".
- Stronger spam protection is deferred. See "Spam and rate limits".

## Run locally

Needs [Node.js](https://nodejs.org) 20.12 or newer. There is nothing to install and no build step.

```powershell
node scripts/dev-server.js
```

Open http://localhost:8000 and stop the server with Ctrl+C. Set `$env:PORT` to use another port.

A plain static server (`py -m http.server 8000 --directory dist`) still shows the site, but the contact form will report that it could not send and the music player cannot seek (no byte-range support).

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `RESEND_API_KEY` | Yes | Resend API key. Server only. |
| `RESEND_FROM_EMAIL` | In production | Sender. Elsewhere it defaults to `onboarding@resend.dev`. |

The recipient is fixed in `api/contact.js`.

### Set up the key locally

1. Create a Resend account using **ac.ajiteshchanna@gmail.com**. The test sender `onboarding@resend.dev` only delivers to the account's own address.
2. At https://resend.com/api-keys create a key with **Sending access**.
3. If there is no `.env` yet, run `Copy-Item .env.example .env` in the project folder. Do not run this over an existing `.env`, because it would erase your key.
4. Open `.env` in the editor, paste the key after `RESEND_API_KEY=` and save. Keep this as the only local credentials file.
5. Run `git status`. `.env` must not be listed.
6. Start the server. It reports whether it found the key. Restart it after changing the file.

Never put the key in `.env.example`, in anything under `dist/`, in a commit or in a chat. If it leaks, delete it in Resend and create a new one.

## Test

```powershell
node --test tests/*.test.js
```

`contact.test.js` replaces Resend with a stand-in, so it sends nothing. To check real delivery, set up the key, submit the form on the local server, then confirm the email arrives (check spam too), that Reply goes to the address you typed, and that the message appears in the Resend dashboard.

`assets.test.js` checks that every file the page asks for exists, that the originals match their recorded fingerprints and that `dist/` holds only what the site serves. ### Browser tests

These drive a real browser (Microsoft Edge by default) against `dist/`. They start their own servers, send no email and write screenshots to `tests/browser/output/`. They need Git, `tar` and, once, their tools:

```powershell
npm install --prefix tests/browser
node tests/browser/run.js
node tests/browser/compare.js checkpoint-10-cleanup
```

- `run.js` runs the behaviour suites: Selected Work, cover rails and archives, the contact form and the Piano Scroll bar. Each can also be run on its own.
- Version 1.1.0 suites are not part of `run.js`; run each on its own: `cursor.js`, `footer.js`, `intro.js`, `light-theme.js`, `archive.js`, `hero-social.js`, `tab-border.js`, `institution-logos.js`, `portrait-ink.js`. The last three also need `sharp` and `axe-core` (installed by `npm install --prefix tests/browser`; set `NODE_PATH` or `SHARP` if they live elsewhere).
- `compare.js <ref> [sizes]` compares the working site with the one in a commit or tag (default `HEAD`), state by state, at 1440, 768, 390 and 320px in both themes. After an intended visual change, expect differences and review the saved screenshots.

Both take a few minutes. Run one at a time, since a heavily loaded machine can time out the browser.

Known limitation: `selected-work-focus.js` (the hover-blur and focus checks for the Selected Work rail) currently crashes the browser tab ("Target crashed") on the development machine, on `main` as well as on later branches, so it has not been usable there since checkpoint-17. It passed at checkpoint-15 and its assertions were updated for the Creative Archive without being re-run. The rest of the browser suites, including `archive.js`, run normally. Treat it as unverified until it runs cleanly again, for example on another machine or after restarting the browser.

Set `BROWSER_CHANNEL=chrome` to use Google Chrome. The suites check Selected Work titles and order and the cover counts, so update them when that content changes.

## Deploy to Vercel

1. Import the repository in Vercel. Keep **Framework Preset: Other**, the root directory as the repository root, and no build command. `vercel.json` already publishes `dist/`.
2. Under **Settings → Environment Variables** add `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for Production and Preview. Redeploy after changing them.
3. Deploy a preview first. Check that the site loads, that opening `/api/contact` shows "Method not allowed", and that a test message arrives.

The limitations of the contact form are described below.

## Sending in production

- **A sender must be set.** In production (`VERCEL_ENV=production`) a missing, malformed or free-mailbox `RESEND_FROM_EMAIL` disables sending: the form answers "not set up", offers the direct email link, and the reason is in the function log. Local runs and previews still fall back to the test sender.
- **The test sender is for testing only.** Production accepts `onboarding@resend.dev` only when `RESEND_FROM_EMAIL` is set to it; it is never substituted there. It delivers only to the email address of the Resend account itself, so the form works only if that account is `ac.ajiteshchanna@gmail.com`. Resend does not intend it for production: deliverability is not assured and Resend can restrict it. If a send is refused, the visitor sees the email link.
- **For dependable delivery, verify a domain** you own at https://resend.com/domains by adding the DNS records it shows (SPF and DKIM; DMARC is recommended), then set `RESEND_FROM_EMAIL` to an address on it, such as `Portfolio <hello@yourdomain.com>`. A `vercel.app` address cannot be verified because you do not control its DNS.
- The code checks the sender's form, not whether the domain is verified. Resend rejects an unverified one, and the visitor sees the email link.

## Spam and rate limits

In place: a hidden trap field, a same-site check, size and field limits, at most 5 links per message, 5 messages per 10 minutes per address, and no duplicate of an identical message within 24 hours.

Limitations:

- The rate limit is kept in memory by each server instance. It resets when an instance restarts, is not shared between instances and is cleared if more than 1,000 addresses accumulate.
- Someone using many addresses, or a script that leaves the trap field empty, can get through. That could use up the Resend sending quota and fill the inbox.
- There is no CAPTCHA. Stronger protection, such as Vercel Firewall rate limiting or Cloudflare Turnstile, is deferred until after deployment.

## Before relying on the contact form long term

- [ ] Verify a domain you own in Resend and set `RESEND_FROM_EMAIL` to an address on it.
- [ ] Add stronger spam protection.

## Search and link previews

The page title, description, Open Graph and X card tags and the Person and WebSite structured data are in the head of `dist/index.html`. `node scripts/build-social-card.js` redraws the preview image, `dist/assets/social-card.jpg`.

### Production address

The canonical link, sharing metadata, structured data, `sitemap.xml` and `robots.txt` use https://creative-portfolio-ajitesh.vercel.app. If the address changes, run this and redeploy:

```powershell
node scripts/set-site-url.js https://NEW-ADDRESS
node --test tests/assets.test.js tests/seo.test.js
```

Still worth doing: check the link preview in the Facebook Sharing Debugger or LinkedIn Post Inspector, and submit the sitemap in Google Search Console.

Vercel sends `X-Robots-Tag: noindex` on preview deployments by default, so they stay out of search results. That does not apply to a custom domain assigned to a non-production branch. Check a preview with `curl -I`.

## What is where

- `dist/` - everything that gets deployed.
  - `index.html` - page markup, embedded CSS and JavaScript. The primary editing file.
  - `assets/writings/poetry/poems.js` - the poems.
  - `assets/optimized/` - generated WebP images and WOFF2 fonts that the page loads. Do not edit by hand.
  - `assets/*.ttf` - fallbacks for the WOFF2 fonts, with the licences of the third-party ones. `icons/` and `favicon.ico` (in `dist/`) are the site icons, made from the original logo by `node scripts/build-icons.js`.
- `source-assets/` - original artwork and unused files. Never deployed. See `source-assets/README.md`.
- `api/contact.js` - the contact form endpoint (`POST /api/contact`).
- `scripts/dev-server.js` - local server for the site and the endpoint.
- `scripts/optimize-images.js`, `scripts/build-web-fonts.py` - regenerate `dist/assets/optimized/`.
- `scripts/optimize-logos.js` - builds `dist/assets/institutions/` (sanitized FTII SVG, optimized GSV and NSD PNGs) from `source-assets/artwork/education/`.
- `scripts/build-icons.js` - builds the site icons from the original logo.
- `scripts/build-heading-font.py` - source of the custom heading font (`dist/assets/channa-geometry.ttf`). Needs fontTools; only for regenerating that font.
- `scripts/set-site-url.js`, `scripts/build-social-card.js` - see "Search and link previews".
- `tests/` - endpoint, asset and metadata tests, and the browser suites in `tests/browser/`.
- `vercel.json`, `.vercelignore`, `.env.example` - deployment settings and the list of environment variables.
- `ASSET_AUDIT.md` - size of every image and font, before and after optimization.
- `CLAUDE_CODE_HANDOFF.txt` - notes for continuing work with Claude Code.

## Images and fonts

Each cover in `dist/index.html` and `poems.js` is named by its path under `source-assets/artwork/`, without the extension. The page loads the 640px and 1280px copies made from it.

To add or change a cover:

1. Put the original in the matching folder under `source-assets/artwork/` (PNG or JPEG).
2. Add or update its entry in `dist/index.html` or `poems.js`.
3. Run the commands below.
4. Add or update its line in `source-assets/SHA256SUMS` (`Get-FileHash -Algorithm SHA256` gives the value; write it in lower case).

```powershell
npm install --prefix $env:TEMP\sharp-tool sharp@0.35.6
$env:SHARP="$env:TEMP\sharp-tool\node_modules\sharp"
node scripts/optimize-images.js
node --test tests/assets.test.js
```

With that version the script reproduces the committed files byte for byte. A new toolkit icon also needs a line in the script. After changing a font, run `python scripts/build-web-fonts.py` (tested with `fontTools` 4.51.0 and `brotli` 1.0.9). The test reports generated files that no original produces; delete those by hand.

## What must stay intact

Pure white (#ffffff) light and pure black (#000000) dark mode; custom geometric heading font including the subtitle; Arvo body and secondary typography; selected work rail; category tabs and cover rails with four visible on desktop where space permits; drag/touch, arrows, view-all archives, previews, focus blur, reveal transitions, interactions and synthesized Web Audio sounds. Theme and sound preferences are localStorage-backed.

## Piano Scroll

The keyboard-shaped bar on the right edge mirrors the page's scroll position and also lets you click, drag or use the keyboard (arrow keys, Page Up/Down, Home, End) to scroll. Native scrolling is untouched. It is built in `dist/index.html` (the `.piano` styles, the `#piano` element and the script at the end) and covered by `tests/browser/piano-scroll.js`.

## Version 1.1.0 and 1.1.1 features

All are in `dist/index.html` (markup, CSS and script) and each has a browser suite in `tests/browser/`.

- **Piano Scroll** — see above.
- **Cinematic intro** — plays once per browser session (`sessionStorage` key `ac-intro`), 2.4 s; skipped with reduced motion.
- **Pen-nib cursor** — follows the pointer over links and buttons on devices with a fine pointer.
- **Creative Archive** — the "Explore my work" dialog, built from the same data as the rails.
- **Animated selection borders** — the `addOrbit` helper adds one SVG dash to the selected tab; the rule lives next to `.category-tab`.
- **Portrait ink reveal** — the profile photo (`.avatar`) reveals `assets/optimized/branding/profile-creative.webp` through an SVG mask on hover, touch hold (about 120 ms) or held Enter/Space. Progress is one value moving toward 0 or 1, which keeps quick changes smooth.
- **Institution logos** — regenerate with `node scripts/optimize-logos.js`.
- **Frosted glass contact dialog** (1.1.1, `checkpoint-25-contact-glass`) — CSS only, at the end of the `<style>` block, inside an `@supports (backdrop-filter)` rule so other browsers keep the opaque panel. Known contrast limitation: text measures 7.17:1 or better over the page as it is, but the dark dialog's grey subtitle would fall to about 2.4:1 if bright content sat directly behind it. Check contrast again if the page behind the dialog changes (`tests/browser/contact-glass.js`).

## Video viewer

Films and reels open in an embedded viewer (`videoSource`, `asVideo` and `openVideo` in `dist/index.html`; suite `tests/browser/video-viewer.js`). To add a project, give it an Instagram, Google Drive or YouTube address (videos and Shorts) as its `url` and the platform name as `platform`; `format: "vertical"` or `"landscape"` overrides the guessed shape.

Instagram decides whether a reel plays in an embed: at the last live check only Kuch Kehna Tha did among the five; the others open Instagram or show only a "Watch on Instagram" preview. Once focus is inside a player, Escape goes to the player, so use the close button. See CHANGELOG.md for the full list.

**Pending roadmap**
- [ ] Migrate the five Instagram videos to Google Drive for embedded playback, keeping their original "Watch on Instagram" links. (The viewer builds the player and the external link from the same `url`, so this needs a second field for the playback source.)

## Ink cursor trail

The last part of the cursor code in `dist/index.html` draws a short ink stroke behind the pen nib on a `#ink-trail` canvas (suite `tests/browser/ink-trail.js`). Tested in Edge only. It is deliberately off over text, fields, dialogs and players, on touch devices and with reduced motion. The nib can lead the trail slightly on fast movements, and frame cost (about 0.3 ms at 2x density) has not been measured on low-powered devices. Details in CHANGELOG.md.

## Original Music player

The `tracks` list in `dist/index.html` drives the Music tab, the playlist and the Creative Archive. To add a track, copy the MP3 to `source-assets/music/` and, unchanged, to `dist/assets/audio/`, add its line to `source-assets/SHA256SUMS`, add an entry with `audio: true` and its `duration` in seconds, and update the file list in `tests/assets.test.js`.

The header speaker button is the master mute for click sounds and music; the player's volume slider never overrides it. Embedded videos are separate. Music stops on leaving the Music tab, closing the player dialog or opening a video.

Tested in Edge only. On iPhone the volume slider is likely to do nothing, and the silent switch may mute playback (both expected, not tested). Repeated MP3s have a short gap, and seeking needs byte-range support. See CHANGELOG.md.

## Known limits

- Contact form messages are emailed to ac.ajiteshchanna@gmail.com and are not stored by the site.
- Deferred security work: a verified Resend sending domain and stronger spam protection (see above).
- Spam protection is a hidden field, input limits and a limit of 5 messages per 10 minutes per address. That last limit is kept in memory by each server instance, so it is not strict.

## Working on the site

Make small changes, test the affected flows and commit only when approved.
